// The game itself: maps, camera, entities, story flow, saving and drawing.
import { T, TILES, ANIM, OBJ, SPR, mk, text, textW } from './gfx.js';
import { buildMap, SOLID } from './world.js';
import { hash2 } from './rng.js';
import { Player, Enemy, NPC, Prop, Pickup, makeBoss, overlap } from './entities.js';
import { Dialog, Menu, drawHUD, drawBossBar, drawToasts, drawBanner, panel, wrap } from './ui.js';
import { talk, INTRO, SHOPS, SHARD_TEXT, objective, shardCount, NPC_NAMES } from './data.js';
import { sfx, playMusic, audioState, setMusic, setSound } from './audio.js';

const SAVE_KEY = 'reforge-save-1';
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function readSave() {
  try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}

export class Game {
  constructor(view, input) {
    this.view = view; this.input = input; this.t = 0; this.taps = [];
    this.scene = 'title';
    this.flags = { chests: {} };
    this.player = new Player();
    this.stats = { time: 0, deaths: 0 };
    this.cam = { x: 0, y: 0 };
    this.toasts = []; this.floats = []; this.parts = []; this.amb = [];
    this.enemies = []; this.projs = []; this.pickups = []; this.npcs = []; this.props = [];
    this.dialog = null; this.menu = null; this.trans = null; this.banner = null; this.boss = null;
    this.shakeT = 0; this.shakeM = 0; this.hs = 0; this.dying = 0; this.victory = null;
    this.darkC = mk(8, 8);
    this.touch = false;
    this.loadMap('village', [25, 20], true);
    this.makeTitleMenu();
  }

  // ---------- helpers used by entities ----------
  sfx(n) { sfx(n); }
  toast(text, dur = 2.6) { this.toasts.push({ text, t: dur, max: dur }); if (this.toasts.length > 4) this.toasts.shift(); }
  float(x, y, text, c) { this.floats.push({ x, y, text: String(text), c, t: 0.9 }); }
  shake(m, t) { this.shakeM = Math.max(this.shakeM, m); this.shakeT = Math.max(this.shakeT, t); }
  hitstop(t) { this.hs = Math.max(this.hs, t); }
  busy() { return !!(this.dialog || this.menu || this.trans || this.dying > 0 || this.victory); }
  burst(x, y, n, cols, o = {}) {
    const spd = o.spd ?? 40, life = o.life ?? 0.5;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up ? spd * 0.6 : 0), life: life * (0.5 + Math.random() * 0.5), c: cols[Math.floor(Math.random() * cols.length)], size: o.size || 1 });
    }
    if (this.parts.length > 400) this.parts.splice(0, this.parts.length - 400);
  }
  addProj(p) { this.projs.push(p); }
  spawnEnemy(kind, x, y) {
    const e = new Enemy(kind, x, y);
    if (this.blocked(e, x, y)) { e.x = this.player.x; e.y = this.player.y - 30; if (this.blocked(e, e.x, e.y)) return; }
    e.cd = 1.2;
    this.enemies.push(e);
    this.burst(x, y - 6, 10, ['#ffffff', '#c8c8d8'], { spd: 40, life: 0.4 });
  }
  drop(kind, x, y) {
    const a = Math.random() * Math.PI * 2, s = 20 + Math.random() * 40;
    this.pickups.push(new Pickup(kind, x, y, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 90 + Math.random() * 50, z: 1, life: 15 }));
  }
  objectiveText() { return objective(this.flags); }
  objectiveChanged() { this.toast('Goal: ' + objective(this.flags), 4); }

  // ---------- map ----------
  loadMap(id, pos, quiet) {
    const def = buildMap(id, this.flags);
    const game = this;
    def.tile = (tx, ty) => (tx < 0 || ty < 0 || tx >= def.w || ty >= def.h ? -1 : def.tiles[ty * def.w + tx]);
    def.solid = (tx, ty, fly) => {
      const t = def.tile(tx, ty);
      if (t < 0) return true;
      if (t === T.WATER || t === T.LAVA) return !fly;
      if (t === T.GATE) return !game.flags.gateOpen;
      return SOLID.has(t);
    };
    this.map = def; this.mapId = id;
    this.renderMap();
    const c = (v) => v * 16 + 8;
    this.enemies = def.enemies.map((e) => new Enemy(e.kind, c(e.x), c(e.y)));
    this.boss = null;
    this.projs = []; this.pickups = []; this.parts = []; this.floats = []; this.amb = [];
    if (def.boss) {
      const b = def.boss;
      if (!this.flags['boss' + b.n]) this.enemies.push(makeBoss(b.kind, c(b.x), c(b.y), b.n));
      else if (!this.flags['shard' + b.n]) this.pickups.push(new Pickup('shard', c(b.x), c(b.y), { n: b.n }));
    }
    for (const it of def.items) if (!this.flags[it.flag]) this.pickups.push(new Pickup(it.kind, c(it.x), c(it.y), { flag: it.flag }));
    this.npcs = def.npcs.map((n) => new NPC(n.id, c(n.x), c(n.y), n.wander));
    this.props = def.chests.map((ch) => { const p = new Prop('chest', c(ch.x), c(ch.y), ch); p.open = !!this.flags.chests[ch.id]; return p; })
      .concat(def.signs.map((s) => new Prop('sign', c(s.x), c(s.y), s)));
    const sp = Array.isArray(pos) ? pos : def.spawns[pos] || Object.values(def.spawns)[0];
    this.player.x = c(sp[0]); this.player.y = c(sp[1]);
    this.snapCam();
    if (!quiet) {
      playMusic(def.music);
      this.banner = { text: def.name, t: 0 };
    }
  }
  refreshMap() { this.renderMap(); }
  renderMap() {
    const m = this.map;
    m.canvas = mk(m.w * 16, m.h * 16);
    m.canopyC = mk(m.w * 16, m.h * 16);
    m.g = m.canvas.getContext('2d');
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) this.drawCell(x, y);
    const cg = m.canopyC.getContext('2d');
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      if (m.tile(x, y) === T.TREE) cg.drawImage(SPR.canopy[m.canopy], x * 16 - 2, y * 16 - 11);
    }
    m.anim = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const t = m.tile(x, y);
      if (t === T.WATER || t === T.LAVA || t === T.TORCH) m.anim.push([x, y, t]);
    }
  }
  tileImg(t, x, y) { const arr = TILES[t]; return arr[Math.floor(hash2(x, y, 7) * arr.length)]; }
  drawCell(x, y) {
    const m = this.map, g = m.g;
    let t = m.tile(x, y);
    const px = x * 16, py = y * 16;
    if (t === T.GATE && this.flags.gateOpen) t = T.PATH;
    if (OBJ.has(t)) g.drawImage(this.tileImg(m.ground, x, y), px, py);
    g.drawImage(this.tileImg(t, x, y), px, py);
    const nb = (dx, dy) => m.tile(x + dx, y + dy);
    if (t === T.WATER) {
      g.fillStyle = '#9ccaf4';
      if (nb(0, -1) !== T.WATER && nb(0, -1) >= 0) { g.fillStyle = '#1e4a88'; g.fillRect(px, py, 16, 2); g.fillStyle = '#9ccaf4'; g.fillRect(px, py + 2, 16, 1); }
      g.fillStyle = '#9ccaf4';
      if (nb(0, 1) !== T.WATER && nb(0, 1) >= 0 && nb(0, 1) !== T.BRIDGEH) g.fillRect(px, py + 15, 16, 1);
      if (nb(-1, 0) !== T.WATER && nb(-1, 0) >= 0 && nb(-1, 0) !== T.BRIDGEH) g.fillRect(px, py, 1, 16);
      if (nb(1, 0) !== T.WATER && nb(1, 0) >= 0 && nb(1, 0) !== T.BRIDGEH) g.fillRect(px + 15, py, 1, 16);
    }
    if ((t === T.ROOF || t === T.ROOF2) && nb(0, 1) !== t) {
      g.fillStyle = t === T.ROOF ? '#5a1e1a' : '#1e2a50';
      g.fillRect(px, py + 14, 16, 2);
    }
    if (!SOLID.has(t) && t !== T.WATER && t !== T.LAVA) {
      const up = nb(0, -1);
      if (up === T.CWALLF || up === T.RWALLF || up === T.TORCH || up === T.WALL || up === T.WINDOW || up === T.DOOR || up === T.LOCK || up === T.CWALL || up === T.RWALL) {
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(px, py, 16, 3);
      }
      if (t !== T.BRIDGEH && t !== T.BRIDGEV) {
        g.fillStyle = 'rgba(255,110,30,0.35)';
        if (nb(0, -1) === T.LAVA) g.fillRect(px, py, 16, 2);
        if (nb(0, 1) === T.LAVA) g.fillRect(px, py + 14, 16, 2);
        if (nb(-1, 0) === T.LAVA) g.fillRect(px, py, 2, 16);
        if (nb(1, 0) === T.LAVA) g.fillRect(px + 14, py, 2, 16);
      }
    }
  }
  setTile(x, y, t) {
    const m = this.map;
    m.tiles[y * m.w + x] = t;
    this.drawCell(x, y);
    if (y + 1 < m.h) this.drawCell(x, y + 1);
  }

  // ---------- collision ----------
  blocked(e, x, y) {
    const m = this.map;
    const l = x - e.w / 2, r = x + e.w / 2 - 0.01, t = y - e.h / 2, b = y + e.h / 2 - 0.01;
    for (let ty = Math.floor(t / 16); ty <= Math.floor(b / 16); ty++)
      for (let tx = Math.floor(l / 16); tx <= Math.floor(r / 16); tx++)
        if (m.solid(tx, ty, e.fly)) return true;
    if (e === this.player || e.npc) {
      const box = { x: l, y: t, w: e.w, h: e.h };
      for (const n of this.npcs) if (n !== e && overlap(box, n.body())) return true;
      for (const p of this.props) if (overlap(box, p.body())) return true;
    } else if (!e.boss && e instanceof Enemy) {
      const box = { x: l, y: t, w: e.w, h: e.h };
      for (const p of this.props) if (overlap(box, p.body())) return true;
    }
    return false;
  }
  move(e, dx, dy) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4));
    const sx = dx / steps, sy = dy / steps;
    let bx = false, by = false;
    const nudge = e === this.player;
    for (let i = 0; i < steps; i++) {
      if (sx) {
        if (!this.blocked(e, e.x + sx, e.y)) e.x += sx;
        else {
          bx = true;
          if (nudge && !sy) for (const o of [2, -2, 4, -4, 6, -6]) if (!this.blocked(e, e.x + sx, e.y + o)) { e.y += Math.sign(o) * Math.min(1, Math.abs(sx) * 0.8 + 0.3); break; }
        }
      }
      if (sy) {
        if (!this.blocked(e, e.x, e.y + sy)) e.y += sy;
        else {
          by = true;
          if (nudge && !sx) for (const o of [2, -2, 4, -4, 6, -6]) if (!this.blocked(e, e.x + o, e.y + sy)) { e.x += Math.sign(o) * Math.min(1, Math.abs(sy) * 0.8 + 0.3); break; }
        }
      }
    }
    return { bx, by };
  }
  cutBushes(box) {
    const m = this.map;
    for (let ty = Math.floor(box.y / 16); ty <= Math.floor((box.y + box.h) / 16); ty++)
      for (let tx = Math.floor(box.x / 16); tx <= Math.floor((box.x + box.w) / 16); tx++) {
        if (m.tile(tx, ty) !== T.BUSH) continue;
        this.setTile(tx, ty, m.ground);
        const cx = tx * 16 + 8, cy = ty * 16 + 8;
        this.burst(cx, cy, 14, ['#3d9a45', '#6cc052', '#2e7a36'], { spd: 55, life: 0.5 });
        this.sfx('bush');
        const r = Math.random();
        if (r < 0.2) this.drop('coin', cx, cy + 2);
        else if (r < 0.3 && this.player.hp < this.player.maxHp) this.drop('heart', cx, cy + 2);
      }
  }

  // ---------- interaction ----------
  findInteract() {
    const p = this.player, [dx, dy] = DIRV[p.dir];
    const fx = p.x + dx * 12, fy = p.y - 3 + dy * 12;
    for (const n of this.npcs) if (Math.hypot(n.x - fx, n.y - 3 - fy) < 14) return { type: 'npc', o: n };
    for (const pr of this.props) if (!(pr.type === 'chest' && pr.open) && Math.hypot(pr.x - fx, pr.y - fy) < 13) return { type: pr.type, o: pr };
    const tx = Math.floor(fx / 16), ty = Math.floor((fy + 3) / 16), t = this.map.tile(tx, ty);
    if (t === T.LOCK) return { type: 'lock', tx, ty };
    if (t === T.GATE && !this.flags.gateOpen) return { type: 'gate' };
    return null;
  }
  tryInteract() {
    const it = this.findInteract();
    if (!it) return false;
    const p = this.player;
    if (it.type === 'npc') {
      const n = it.o;
      n.dir = Math.abs(p.x - n.x) > Math.abs(p.y - n.y) ? (p.x > n.x ? 'right' : 'left') : p.y > n.y ? 'down' : 'up';
      n.vx = n.vy = 0; this.talking = n;
      const { lines, then } = talk(n.id, this);
      this.dialog = new Dialog(lines, then);
    } else if (it.type === 'sign') {
      this.dialog = new Dialog([{ n: '', t: it.o.data.text }]);
    } else if (it.type === 'chest') this.openChest(it.o);
    else if (it.type === 'lock') {
      if (p.keys > 0) {
        p.keys--; this.flags.caveDoor = true;
        for (let x = 0; x < this.map.w; x++) if (this.map.tile(x, it.ty) === T.LOCK) this.setTile(x, it.ty, T.CFLOOR);
        this.sfx('door'); this.shake(3, 0.3); this.toast('The iron door creaks open...');
      } else this.dialog = new Dialog(['A heavy iron door. It is locked tight.', 'There must be a key somewhere in these caves.']);
    } else if (it.type === 'gate') {
      this.dialog = new Dialog(['The east gate is barred shut. Guard Hale holds the key.']);
    }
    return true;
  }
  openChest(pr) {
    pr.open = true; this.flags.chests[pr.data.id] = true;
    const p = this.player, d = pr.data, lines = [];
    if (d.gold) { p.gold += d.gold; lines.push(`Found ${d.gold} gold!`); }
    if (d.potion) { p.potions = Math.min(9, p.potions + d.potion); lines.push(d.potion > 1 ? `Found ${d.potion} Potions!` : 'Found a Potion!'); }
    if (d.ether) { p.ethers = Math.min(9, p.ethers + d.ether); lines.push(d.ether > 1 ? `Found ${d.ether} Ethers!` : 'Found an Ether!'); }
    if (d.key) { p.keys += d.key; lines.push('Found the Crypt Key! It must open a door in these caves.'); }
    if (d.crystal) { p.maxHp += 5; p.hp = p.maxHp; lines.push('Found a Heart Crystal! Max HP +5.'); }
    this.sfx('chest');
    this.burst(pr.x, pr.y - 8, 20, ['#ffe060', '#ffffff', '#ffb030'], { spd: 50, life: 0.7, up: true });
    this.dialog = new Dialog(lines);
  }
  collect(pk) {
    const p = this.player;
    switch (pk.kind) {
      case 'coin': p.gold++; this.sfx('coin'); break;
      case 'heart': { const a = Math.min(5, p.maxHp - p.hp); p.hp += a; if (a) this.float(p.x, p.y - 20, '+' + a, '#7aff8a'); this.sfx('heal'); break; }
      case 'mana': { const a = Math.min(4, p.maxMp - p.mp); p.mp += a; this.sfx('coin'); break; }
      case 'locket':
        this.flags.locket = true; this.sfx('chest');
        this.dialog = new Dialog([this.flags.miraAsked ? 'You found a silver locket! Mira will be so happy.' : 'You found a silver locket. Someone in Emberwick must have lost it.']);
        break;
      case 'shard': {
        const n = pk.n;
        this.flags['shard' + n] = true;
        if (n === 1) this.flags.hasMagic = true;
        if (n === 2) { p.maxHp += 6; p.hp = p.maxHp; p.maxMp += 4; p.mp = p.maxMp; }
        this.sfx('shard'); this.shake(4, 0.5);
        this.burst(p.x, p.y - 8, 40, ['#ffd36b', '#ff6a1a', '#ffffff'], { spd: 90, life: 0.9, up: true });
        const [a, b] = SHARD_TEXT[n];
        this.dialog = new Dialog(['You got the ' + a, b], (g) => { g.objectiveChanged(); g.save(true); });
        break;
      }
    }
  }
  bossAwake(b) { this.boss = b; playMusic('boss'); }
  bossDefeated(b) {
    this.flags['boss' + b.n] = true;
    this.boss = null;
    this.pickups.push(new Pickup('shard', b.x, b.y, { n: b.n, vz: 140, z: 1 }));
    for (const e of this.enemies) if (!e.boss && !e.dead && Math.hypot(e.x - b.x, e.y - b.y) < 200 && (e.kind === 'imp' || e.kind === 'slime')) e.die(this);
    this.projs = this.projs.filter((pr) => pr.team === 'player');
    setTimeout(() => { if (this.map && !this.boss) playMusic(this.map.music); }, 1500);
    this.toast(b.name + ' was defeated!');
  }
  playerDied() {
    this.dying = 1.4; this.boss = null;
    this.sfx('kill'); this.shake(6, 0.5);
  }
  respawn() {
    const p = this.player;
    this.stats.deaths++;
    const lost = Math.floor(p.gold * 0.25);
    p.gold -= lost; p.hp = p.maxHp; p.mp = p.maxMp; p.inv = 1.5; p.kbT = 0; p.dashT = 0; p.atkT = 0;
    this.loadMap('village', 'inn');
    this.toast(lost ? `Bram carried you home. You dropped ${lost} gold.` : 'Bram carried you home. Be careful!', 4);
    this.save(true);
  }
  ending() {
    this.flags.ending = true;
    playMusic('victory');
    this.victory = { t: 0 };
    this.sfx('shard');
    this.save(true);
  }

  // ---------- menus ----------
  openPause() {
    const p = this.player;
    const self = this;
    this.menu = new Menu('Paused', [
      { label: 'Resume', act: (g, m) => m.close(g) },
      { label: 'Items', act: (g) => g.openItems() },
      { label: 'Status', act: (g) => g.openStatus() },
      { label: 'Save game', act: (g) => { g.save(); g.menu.done = true; } },
      { label: () => 'Music: ' + (audioState.music ? 'On' : 'Off'), act: () => { setMusic(!audioState.music); self.saveSettings(); } },
      { label: () => 'Sound: ' + (audioState.sound ? 'On' : 'Off'), act: () => { setSound(!audioState.sound); self.saveSettings(); } },
      { label: 'Controls', act: (g) => g.openControls() },
      { label: 'Quit to title', act: (g) => { g.save(true); g.toTitle(); } },
    ], { minW: 210, footer: () => 'Goal: ' + objective(this.flags) });
    void p;
  }
  openItems() {
    const p = this.player;
    this.menu = new Menu('Items', [
      { label: () => `Potion  x${p.potions}`, act: (g) => p.usePotion(g), disabled: () => p.potions <= 0 },
      { label: () => `Ether   x${p.ethers}`, act: (g) => p.useEther(g), disabled: () => p.ethers <= 0 },
      { label: 'Back', act: (g) => g.openPause() },
    ], { onClose: (g) => g.openPause(), footer: (g, it) => (it && it.label === 'Back' ? '' : `HP ${p.hp}/${p.maxHp}   MP ${p.mp}/${p.maxMp}`) });
  }
  openStatus() {
    const p = this.player, f = this.flags;
    const tm = Math.floor(this.stats.time / 60);
    this.menu = new Menu('Status', [{ label: 'Back', act: (g) => g.openPause() }], {
      minW: 200,
      onClose: (g) => g.openPause(),
      info: () => {
        const lines = [
          `Level ${p.level}   XP ${p.xp}/${p.xpNext}`,
          `HP ${p.hp}/${p.maxHp}   MP ${p.mp}/${p.maxMp}`,
          `ATK ${p.atk}   DEF ${p.def}`,
          `Sword: ${['Rusty Sword', 'Iron Sword', 'Ember Blade'][p.swordLvl]}`,
          `Armor: ${['Tunic', 'Leather', 'Chain Mail'][p.armorLvl]}`,
          `Gold ${p.gold}   Shards ${shardCount(f)}/3`,
          `Time ${Math.floor(tm / 60)}h ${String(tm % 60).padStart(2, '0')}m   Falls ${this.stats.deaths}`,
          { t: 'Goal: ' + objective(f), c: '#ffd070' },
        ];
        if (f.miraAsked && !f.locketBack) lines.push({ t: f.locket ? "Side: Return the locket to Mira." : "Side: Find Mira's locket by the forest pond.", c: '#b0d8ff' });
        return lines;
      },
    });
  }
  openControls() {
    const touch = this.touch;
    const lines = touch
      ? ['Left side: drag to move', 'ATK: swing / talk / open', 'DASH: quick roll, dodges hits', 'MAGIC: Ember Bolt (after shard 1)', 'POTION: heal 25 HP', '= : pause menu']
      : ['Move: WASD / arrow keys', 'Attack, talk: J / Z / Space', 'Dash: K / X / Shift', 'Magic: L / C', 'Potion: H / Q', 'Menu: Esc / P'];
    this.menu = new Menu('Controls', [{ label: 'Back', act: (g) => g.openPause() }], { minW: 200, info: () => lines, onClose: (g) => g.openPause() });
  }
  openShop(id) {
    const shop = SHOPS[id], p = this.player, f = this.flags;
    const items = shop.items.map((it) => ({
      label: it.name,
      right: () => (it.sold && it.sold(p) ? 'SOLD' : it.price + 'g'),
      disabled: () => !it.can(p, f),
      desc: it,
      act: (g) => {
        if (p.gold < it.price) { g.toast('Not enough gold.'); g.sfx('denied'); return; }
        p.gold -= it.price; it.buy(p, f); g.sfx('coin'); g.toast('Bought ' + it.name + '!');
      },
    }));
    items.push({ label: 'Leave', act: (g, m) => m.close(g) });
    this.menu = new Menu(shop.title, items, {
      minW: 190,
      info: () => [{ t: `Your gold: ${p.gold}`, c: '#ffe890' }],
      footer: (g, cur) => {
        if (!cur || !cur.desc) return 'Come back anytime!';
        const it = cur.desc;
        if (it.sold && it.sold(p)) return 'Already yours.';
        const lk = it.lock && it.lock(p, f);
        if (lk) return lk + '.';
        if (!it.can(p, f)) return 'You can\'t carry more.';
        return it.desc;
      },
    });
  }
  openInn() {
    const p = this.player;
    this.menu = new Menu('Rest for 10 gold?', [
      {
        label: 'Yes, rest', act: (g, m) => {
          if (p.gold < 10) { g.toast('Not enough gold.'); g.sfx('denied'); return; }
          p.gold -= 10; p.hp = p.maxHp; p.mp = p.maxMp;
          g.sfx('heal'); m.done = true; g.save(true);
          g.toast('You feel rested. Game saved.');
          g.fade = 1;
        },
      },
      { label: 'No thanks', act: (g, m) => m.close(g) },
    ], { info: () => [{ t: `Your gold: ${p.gold}`, c: '#ffe890' }] });
  }

  // ---------- title / new game / save ----------
  makeTitleMenu() {
    const has = !!readSave();
    const items = [];
    if (has) items.push({ label: 'Continue', act: (g) => g.continueGame() });
    items.push({ label: 'New Game', act: (g) => (has ? g.confirmNew() : g.newGame()) });
    items.push({ label: () => 'Music: ' + (audioState.music ? 'On' : 'Off'), act: (g) => { setMusic(!audioState.music); g.saveSettings(); } });
    this.titleMenu = new Menu('', items, { style: 'title', closable: false });
  }
  confirmNew() {
    this.titleMenu = new Menu('', [
      { label: 'Yes, start over', act: (g) => g.newGame() },
      { label: 'No, go back', act: (g) => g.makeTitleMenu() },
    ], { style: 'title', closable: false });
    this.titleConfirm = true;
  }
  toTitle() {
    this.menu = null; this.dialog = null; this.victory = null; this.titleConfirm = false;
    this.scene = 'title';
    this.loadMap('village', [25, 20], true);
    playMusic('title');
    this.makeTitleMenu();
  }
  newGame() {
    this.flags = { chests: {} };
    this.player = new Player();
    this.stats = { time: 0, deaths: 0 };
    this.scene = 'play'; this.titleConfirm = false;
    this.loadMap('village', 'start');
    this.dialog = new Dialog(INTRO, (g) => { g.objectiveChanged(); g.save(true); });
  }
  continueGame() {
    const s = readSave();
    if (!s) return this.newGame();
    this.restore(s);
  }
  snapshot() {
    if (this.scene !== 'play') return null;
    const p = this.player, data = { v: 1, map: this.mapId, x: p.x, y: p.y, p: {}, flags: this.flags, stats: this.stats };
    for (const k of Player.SAVE) data.p[k] = p[k];
    return data;
  }
  restore(s) {
    this.flags = Object.assign({ chests: {} }, s.flags || {});
    this.player = new Player();
    Object.assign(this.player, s.p || {});
    this.stats = Object.assign({ time: 0, deaths: 0 }, s.stats || {});
    this.scene = 'play';
    this.loadMap(s.map || 'village', 'start');
    const p = this.player;
    if (typeof s.x === 'number') {
      p.x = s.x; p.y = s.y;
      if (this.blocked(p, p.x, p.y)) { const sp = Object.values(this.map.spawns)[0]; p.x = sp[0] * 16 + 8; p.y = sp[1] * 16 + 8; }
    }
    if (p.hp <= 0) p.hp = p.maxHp;
    this.snapCam();
  }
  save(quiet) {
    const d = this.snapshot();
    if (!d) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); if (!quiet) this.toast('Game saved.'); }
    catch (e) { if (!quiet) this.toast('Could not save in this browser.'); }
  }
  saveSettings() {
    try { localStorage.setItem('reforge-settings', JSON.stringify({ music: audioState.music, sound: audioState.sound })); } catch (e) {}
  }

  // ---------- update ----------
  uiOpen() { return this.scene === 'title' || !!(this.dialog || this.menu || this.victory || this.dying > 0); }
  update(dt) {
    this.t += dt;
    for (const t of this.toasts) t.t -= dt;
    this.toasts = this.toasts.filter((t) => t.t > 0);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 2.6) this.banner = null; }
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * 1.5);
    if (this.scene === 'title') return this.updateTitle(dt);
    this.stats.time += dt;
    this.updateFx(dt);
    if (this.trans) return this.updateTrans(dt);
    if (this.victory) {
      this.victory.t += dt;
      if (this.victory.t > 1.5 && (this.input.hit('a') || this.taps.length)) {
        this.victory = null; playMusic(this.map.music); this.objectiveChanged();
      }
      return;
    }
    if (this.dying > 0) {
      this.dying -= dt;
      if (this.dying <= 0) {
        this.menu = new Menu('You have fallen...', [{ label: 'Get back up', act: (g, m) => { m.done = true; g.respawn(); } }, { label: 'Quit to title', act: (g) => g.toTitle() }], { closable: false, info: () => ['You will wake at the inn and lose some gold.'] });
      }
      return;
    }
    if (this.dialog) {
      const d = this.dialog;
      d.update(this, dt);
      if (d.done && this.dialog === d) { this.dialog = null; this.talking = null; if (d.onEnd) d.onEnd(this); }
      return;
    }
    if (this.menu) {
      const m = this.menu;
      m.update(this);
      if (m.done && this.menu === m) this.menu = null;
      return;
    }
    if (this.hs > 0) { this.hs -= dt; return; }
    if (this.input.hit('start')) { this.openPause(); this.sfx('select'); return; }

    const p = this.player;
    p.update(this, dt);
    if (this.dying > 0 || this.trans) return;
    for (const n of this.npcs) n.update(this, dt);
    const near = (e) => Math.abs(e.x - p.x) < this.view.w && Math.abs(e.y - p.y) < this.view.h + 40;
    for (const e of this.enemies) if (!e.dead && (e.boss || near(e))) e.update(this, dt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    for (const pr of this.projs) pr.update(this, dt);
    this.projs = this.projs.filter((pr) => !pr.dead);
    for (const pk of this.pickups) pk.update(this, dt);
    this.pickups = this.pickups.filter((pk) => !pk.dead);
    if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - p.x, this.boss.y - p.y) > 360) {
      // you ran away: the boss settles down again
      const b = this.boss; b.state = 'sleep'; b.hp = b.maxHp; b.x = b.hx; b.y = b.hy; b.z = 0; b.alpha = 1; b.hidden = false;
      this.boss = null; playMusic(this.map.music);
    }
    this.checkWarps();
    this.interact = this.findInteract();
    this.updateCam(dt);
  }
  checkWarps() {
    const p = this.player, tx = Math.floor(p.x / 16), ty = Math.floor(p.y / 16);
    for (const w of this.map.warps) {
      if (tx >= w.x && tx < w.x + w.w && ty >= w.y && ty < w.y + w.h) {
        if (w.need && !this.flags[w.need]) {
          p.y += 10;
          this.dialog = new Dialog([{ n: 'Bram', t: '(a shout from the forge) Oi! Don\'t you dare go out there unarmed! Come see me first!' }]);
          return;
        }
        this.trans = { t: 0, phase: 'out', to: w.to, from: w.from };
        this.sfx('door');
        return;
      }
    }
  }
  updateTrans(dt) {
    const tr = this.trans;
    tr.t += dt;
    if (tr.phase === 'out' && tr.t >= 0.3) {
      this.loadMap(tr.to, tr.from);
      this.save(true);
      tr.phase = 'in'; tr.t = 0;
    } else if (tr.phase === 'in' && tr.t >= 0.3) this.trans = null;
  }
  updateFx(dt) {
    for (const q of this.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; q.life -= dt; }
    this.parts = this.parts.filter((q) => q.life > 0);
    for (const f of this.floats) { f.y -= 22 * dt; f.t -= dt; }
    this.floats = this.floats.filter((f) => f.t > 0);
    if (this.shakeT > 0) this.shakeT -= dt; else this.shakeM = 0;
    this.updateAmbient(dt);
  }
  updateAmbient(dt) {
    const m = this.map, v = this.view, kind = m.ambient;
    const want = kind === 'fireflies' ? 18 : kind === 'embers' ? 30 : kind === 'dust' ? 20 : 10;
    while (this.amb.length < want) {
      const a = { x: this.cam.x + Math.random() * v.w, y: this.cam.y + Math.random() * v.h, t: Math.random() * 10, life: 3 + Math.random() * 5 };
      if (kind === 'embers') { a.vx = (Math.random() - 0.5) * 8; a.vy = -10 - Math.random() * 15; a.c = Math.random() < 0.5 ? '#ffb040' : '#ff6a1a'; }
      else if (kind === 'petals') { a.vx = 8 + Math.random() * 8; a.vy = 4 + Math.random() * 6; a.c = Math.random() < 0.5 ? '#ffc0d8' : '#ffffff'; }
      else if (kind === 'dust') { a.vx = (Math.random() - 0.5) * 4; a.vy = (Math.random() - 0.5) * 4; a.c = '#8a82a0'; }
      else { a.vx = 0; a.vy = 0; a.c = '#d8ff70'; }
      this.amb.push(a);
    }
    for (const a of this.amb) {
      a.t += dt; a.life -= dt;
      if (kind === 'fireflies') { a.x += Math.cos(a.t * 0.9) * 10 * dt; a.y += Math.sin(a.t * 1.3) * 8 * dt; }
      else { a.x += (a.vx + (kind === 'petals' ? Math.sin(a.t * 2) * 6 : 0)) * dt; a.y += a.vy * dt; }
    }
    this.amb = this.amb.filter((a) => a.life > 0 && a.x > this.cam.x - 20 && a.x < this.cam.x + v.w + 20 && a.y > this.cam.y - 20 && a.y < this.cam.y + v.h + 20);
  }
  camTarget() {
    const m = this.map, v = this.view, p = this.player;
    const W = m.w * 16, H = m.h * 16;
    let x = p.x - v.w / 2, y = p.y - 8 - v.h / 2;
    x = W <= v.w ? (W - v.w) / 2 : Math.max(0, Math.min(W - v.w, x));
    y = H <= v.h ? (H - v.h) / 2 : Math.max(0, Math.min(H - v.h, y));
    return { x, y };
  }
  snapCam() { const t = this.camTarget(); this.cam.x = t.x; this.cam.y = t.y; }
  updateCam(dt) {
    const t = this.camTarget(), k = Math.min(1, dt * 9);
    this.cam.x += (t.x - this.cam.x) * k; this.cam.y += (t.y - this.cam.y) * k;
  }
  updateTitle(dt) {
    const m = this.map, v = this.view;
    const W = m.w * 16 - v.w, H = m.h * 16 - v.h;
    this.cam.x = Math.max(0, W / 2 + Math.sin(this.t * 0.05) * W * 0.45);
    this.cam.y = Math.max(0, H / 2 + Math.cos(this.t * 0.04) * H * 0.35);
    this.updateFx(dt);
    if (this.t % 0.12 < dt) {
      this.parts.push({ x: this.cam.x + Math.random() * v.w, y: this.cam.y + v.h + 4, vx: (Math.random() - 0.5) * 10, vy: -25 - Math.random() * 25, life: 4, c: Math.random() < 0.5 ? '#ffb040' : '#ff6a1a', size: 1 });
    }
    this.titleMenu.update(this);
  }

  // ---------- drawing ----------
  render(g) {
    const v = this.view;
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#0a0710'; g.fillRect(0, 0, v.w, v.h);
    let sx = 0, sy = 0;
    if (this.shakeM > 0) { sx = (Math.random() - 0.5) * 2 * this.shakeM; sy = (Math.random() - 0.5) * 2 * this.shakeM; }
    const cam = { x: Math.round(this.cam.x + sx), y: Math.round(this.cam.y + sy) };
    this.drawWorld(g, cam);
    if (this.scene === 'title') return this.drawTitle(g);
    drawHUD(g, this);
    drawBossBar(g, this);
    drawBanner(g, this);
    if (this.dialog) this.dialog.draw(g, this);
    if (this.menu) this.menu.draw(g, this);
    if (this.victory) this.drawVictory(g);
    drawToasts(g, this);
    if (this.dying > 0) { g.fillStyle = `rgba(80,0,0,${0.5 * (1 - this.dying / 1.4)})`; g.fillRect(0, 0, v.w, v.h); }
    const tr = this.trans;
    let fade = this.fade;
    if (tr) fade = tr.phase === 'out' ? tr.t / 0.3 : 1 - tr.t / 0.3;
    if (fade > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`; g.fillRect(0, 0, v.w, v.h); }
  }
  blit(g, img, cam) {
    const v = this.view;
    const sx = Math.max(0, cam.x), sy = Math.max(0, cam.y);
    const w = Math.min(v.w, img.width - sx), h = Math.min(v.h, img.height - sy);
    if (w > 0 && h > 0) g.drawImage(img, sx, sy, w, h, sx - cam.x, sy - cam.y, w, h);
  }
  drawWorld(g, cam) {
    const m = this.map, v = this.view, t = this.t;
    this.blit(g, m.canvas, cam);
    const fr = Math.floor(t * 3);
    for (const [x, y, tt] of m.anim) {
      const px = x * 16 - cam.x, py = y * 16 - cam.y;
      if (px < -16 || py < -16 || px > v.w || py > v.h) continue;
      const k = (fr + Math.floor(hash2(x, y, 3) * 4)) % 4;
      if (tt === T.WATER) g.drawImage(ANIM.water[k], px, py);
      else if (tt === T.LAVA) g.drawImage(ANIM.lava[k], px, py);
      else g.drawImage(ANIM.flame[(Math.floor(t * 8) + x) % 4], px + 5, py - 1);
    }
    // sort everything by feet position so things overlap correctly
    const list = [...this.props, ...this.pickups, ...this.npcs, ...this.enemies, this.player];
    list.sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (e.x < cam.x - 40 || e.x > cam.x + v.w + 40 || e.y < cam.y - 40 || e.y > cam.y + v.h + 60) continue;
      if (e === this.player && (this.scene === 'title' || this.dying > 0 && Math.floor(t * 10) % 2)) continue;
      e.draw(g, cam, this);
    }
    for (const pr of this.projs) pr.draw(g, cam);
    for (const q of this.parts) { g.fillStyle = q.c; g.fillRect(Math.round(q.x - cam.x), Math.round(q.y - cam.y), q.size, q.size); }
    this.blit(g, m.canopyC, cam);
    for (const a of this.amb) {
      const alpha = m.ambient === 'fireflies' ? 0.5 + 0.5 * Math.sin(a.t * 3) : Math.min(1, a.life);
      g.globalAlpha = Math.max(0, alpha);
      g.fillStyle = a.c; g.fillRect(Math.round(a.x - cam.x), Math.round(a.y - cam.y), 1, 1);
      if (m.ambient === 'fireflies') { g.globalAlpha *= 0.3; g.fillRect(Math.round(a.x - cam.x) - 1, Math.round(a.y - cam.y) - 1, 3, 3); }
    }
    g.globalAlpha = 1;
    if (m.dark) this.drawDark(g, cam);
    if (m.ambient === 'embers') { g.fillStyle = 'rgba(255,90,20,0.07)'; g.fillRect(0, 0, v.w, v.h); }
    for (const f of this.floats) {
      g.globalAlpha = Math.min(1, f.t * 3);
      text(g, f.text, f.x - cam.x, f.y - cam.y, f.c, 'center');
    }
    g.globalAlpha = 1;
    // interaction hint
    if (this.scene === 'play' && this.interact && !this.busy()) {
      const o = this.interact.o;
      let hx, hy;
      if (o) { hx = o.x; hy = o.y - (this.interact.type === 'npc' ? 26 : 20); }
      else { const p = this.player; hx = p.x; hy = p.y - 28; }
      const bob = Math.round(Math.sin(t * 6));
      const x = Math.round(hx - cam.x) - 4, y = Math.round(hy - cam.y) + bob - 4;
      g.fillStyle = '#1b1424'; g.fillRect(x - 1, y - 1, 10, 11);
      g.fillStyle = '#ffffff'; g.fillRect(x, y, 8, 9);
      g.fillStyle = '#1b1424'; g.fillRect(x + 3, y + 1, 2, 4); g.fillRect(x + 3, y + 6, 2, 2);
    }
  }
  drawDark(g, cam) {
    const v = this.view;
    const c = this.darkC;
    if (c.width !== v.w || c.height !== v.h) { c.width = v.w; c.height = v.h; }
    const d = c.getContext('2d');
    d.globalCompositeOperation = 'source-over';
    d.fillStyle = 'rgba(6,4,14,0.93)'; d.fillRect(0, 0, v.w, v.h);
    d.globalCompositeOperation = 'destination-out';
    const light = (x, y, r) => {
      const gx = x - cam.x, gy = y - cam.y;
      if (gx < -r || gy < -r || gx > v.w + r || gy > v.h + r) return;
      const gr = d.createRadialGradient(gx, gy, 0, gx, gy, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = gr; d.fillRect(gx - r, gy - r, r * 2, r * 2);
    };
    const p = this.player;
    light(p.x, p.y - 8, 78 + Math.sin(this.t * 7) * 2);
    for (const [x, y] of this.map.lights) light(x * 16 + 8, y * 16 + 6, 52 + Math.sin(this.t * 9 + x) * 3);
    for (const pr of this.projs) light(pr.x, pr.y, pr.team === 'player' ? 30 : 18);
    for (const pk of this.pickups) if (pk.kind === 'shard') light(pk.x, pk.y - 6, 34);
    for (const e of this.enemies) if (e.boss && e.state !== 'sleep') light(e.x, e.y - 14, 40);
    g.drawImage(c, 0, 0);
    d.globalCompositeOperation = 'source-over';
  }
  drawTitle(g) {
    const v = this.view;
    g.fillStyle = 'rgba(10,6,20,0.55)'; g.fillRect(0, 0, v.w, v.h);
    const grd = g.createLinearGradient(0, 0, 0, v.h);
    grd.addColorStop(0, 'rgba(10,6,20,0.7)'); grd.addColorStop(0.5, 'rgba(10,6,20,0)'); grd.addColorStop(1, 'rgba(40,10,10,0.6)');
    g.fillStyle = grd; g.fillRect(0, 0, v.w, v.h);
    const cy = Math.round(v.h * 0.16);
    const cw = SPR.crownBig.width;
    g.drawImage(SPR.crownBig, Math.round(v.w / 2 - cw / 2), cy + Math.round(Math.sin(this.t * 2) * 2));
    const big = Math.min(24, Math.floor((v.w - 16) / 7 / 8) * 8) || 16;
    g.font = `${big}px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'top';
    const ly = cy + 34;
    g.fillStyle = '#2a0a04';
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 3], [2, 3], [-2, 3]]) g.fillText('REFORGE', Math.round(v.w / 2) + dx, ly + dy);
    g.fillStyle = '#ff7a1a'; g.fillText('REFORGE', Math.round(v.w / 2), ly);
    g.save(); g.beginPath(); g.rect(0, ly, v.w, Math.round(big * 0.45)); g.clip();
    g.fillStyle = '#ffd070'; g.fillText('REFORGE', Math.round(v.w / 2), ly);
    g.restore();
    text(g, 'Shards of the Ember Crown', v.w / 2, ly + big + 8, '#f2e6d0', 'center');
    if (this.titleConfirm) text(g, 'Erase your old save?', v.w / 2, Math.round(v.h * 0.62) - 18, '#ff9a8a', 'center');
    this.titleMenu.draw(g, this);
    const hint = this.touch ? (v.h > v.w ? 'Tip: turn your phone sideways' : 'Tap an option to begin') : 'Arrows to choose, Enter to start';
    text(g, hint, v.w / 2, v.h - 14, '#9a8ab8', 'center');
  }
  drawVictory(g) {
    const v = this.view, t = this.victory.t;
    g.fillStyle = `rgba(10,6,20,${Math.min(0.85, t * 0.6)})`; g.fillRect(0, 0, v.w, v.h);
    if (t < 0.6) return;
    const cw = SPR.crownBig.width;
    const y0 = Math.round(v.h * 0.12);
    g.drawImage(SPR.crownBig, Math.round(v.w / 2 - cw / 2), y0 + Math.round(Math.sin(t * 2) * 2));
    g.font = '16px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillStyle = '#2a0a04'; g.fillText('THE END', Math.round(v.w / 2) + 2, y0 + 42 + 2);
    g.fillStyle = '#ffd070'; g.fillText('THE END', Math.round(v.w / 2), y0 + 42);
    const p = this.player, tm = Math.floor(this.stats.time / 60);
    const lines = ['The Ember Crown is whole again.', `Level ${p.level}   Time ${Math.floor(tm / 60)}h ${String(tm % 60).padStart(2, '0')}m   Falls ${this.stats.deaths}`, 'Thanks for playing!'];
    lines.forEach((l, k) => text(g, l, v.w / 2, y0 + 66 + k * 13, k === 2 ? '#ffd070' : '#f2e6d0', 'center'));
    if (t > 1.5 && Math.floor(t * 2) % 2) text(g, this.touch ? 'Tap to keep exploring' : 'Press Enter to keep exploring', v.w / 2, v.h - 18, '#9a8ab8', 'center');
  }
}

export { NPC_NAMES, wrap, panel, textW };
