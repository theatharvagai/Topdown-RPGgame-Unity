// Player, monsters, bosses, NPCs, projectiles and pickups.
import { SPR, T } from './gfx.js';
import { BOSS_NAMES } from './data.js';

export const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const dirOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function drawShadow(g, x, y, cam, big) {
  const s = big ? SPR.shadowBig : SPR.shadow;
  g.drawImage(s, Math.round(x - s.width / 2 - cam.x), Math.round(y - s.height / 2 - cam.y));
}

// ======================= PLAYER =======================
export class Player {
  constructor() {
    this.x = 0; this.y = 0; this.w = 10; this.h = 6; this.dir = 'down'; this.frame = 0; this.animT = 0;
    this.level = 1; this.xp = 0; this.maxHp = 20; this.hp = 20; this.maxMp = 10; this.mp = 10; this.baseAtk = 3;
    this.gold = 0; this.potions = 1; this.ethers = 0; this.keys = 0; this.swordLvl = 0; this.armorLvl = 0;
    this.atkT = 0; this.atkCd = 0; this.dashT = 0; this.dashCd = 0; this.inv = 0; this.kbT = 0;
    this.kvx = 0; this.kvy = 0; this.dvx = 0; this.dvy = 0; this.mpT = 0; this.hitIds = new Set(); this.msgCd = 0;
  }
  static SAVE = ['level', 'xp', 'maxHp', 'hp', 'maxMp', 'mp', 'baseAtk', 'gold', 'potions', 'ethers', 'keys', 'swordLvl', 'armorLvl'];
  get atk() { return this.baseAtk + [0, 2, 5][this.swordLvl]; }
  get def() { return [0, 1, 3][this.armorLvl]; }
  get xpNext() { return 10 + (this.level - 1) * 12; }
  body() { return { x: this.x - 5, y: this.y - 12, w: 10, h: 13 }; }

  update(game, dt) {
    const I = game.input;
    this.atkCd -= dt; this.dashCd -= dt; this.inv -= dt; this.msgCd -= dt;
    this.mpT += dt;
    if (this.mpT > 1.5) { this.mpT = 0; if (this.mp < this.maxMp) this.mp++; }
    if (this.kbT > 0) {
      this.kbT -= dt;
      game.move(this, this.kvx * dt, this.kvy * dt);
      return;
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      game.move(this, this.dvx * dt, this.dvy * dt);
      if (Math.random() < 0.7) game.burst(this.x, this.y, 1, ['#e8dcc0', '#c8b898'], { spd: 15, life: 0.3, size: 2 });
      return;
    }
    const ax = I.axis();
    const spd = this.atkT > 0 ? 28 : 76;
    if (ax.x || ax.y) {
      game.move(this, ax.x * spd * dt, ax.y * spd * dt);
      if (this.atkT <= 0) this.dir = dirOf(ax.x, ax.y);
      this.animT += dt;
      this.frame = 1 + (Math.floor(this.animT * 8) % 2);
    } else { this.frame = 0; this.animT = 0; }
    if (this.atkT > 0) { this.atkT -= dt; this.doHits(game); }
    if (I.hit('a') && !game.tryInteract()) this.attack(game);
    if (I.hit('b')) this.dash(game, ax);
    if (I.hit('x')) this.cast(game);
    if (I.hit('y')) this.usePotion(game);
  }
  say(game, msg) { if (this.msgCd <= 0) { game.toast(msg); game.sfx('denied'); this.msgCd = 1.2; } }

  attackBox() {
    const x = this.x, y = this.y - 6;
    switch (this.dir) {
      case 'down': return { x: x - 11, y: y + 1, w: 22, h: 17 };
      case 'up': return { x: x - 11, y: y - 18, w: 22, h: 17 };
      case 'right': return { x: x + 2, y: y - 10, w: 18, h: 20 };
      default: return { x: x - 20, y: y - 10, w: 18, h: 20 };
    }
  }
  attack(game) {
    if (!game.flags.hasSword) return this.say(game, 'You need a weapon! Visit Bram.');
    if (this.atkCd > 0) return;
    this.atkT = 0.22; this.atkCd = 0.3; this.hitIds.clear();
    game.sfx('swing');
    game.cutBushes(this.attackBox());
    this.doHits(game);
  }
  doHits(game) {
    const box = this.attackBox();
    for (const e of game.enemies) {
      if (e.dead || this.hitIds.has(e) || e.hidden) continue;
      if (overlap(box, e.body())) {
        this.hitIds.add(e);
        const crit = Math.random() < 0.1;
        e.damage(game, this.atk + rint(0, 1) + (crit ? this.atk : 0), this.x, this.y - 6, crit);
      }
    }
  }
  dash(game, ax) {
    if (this.dashCd > 0 || this.atkT > 0) return;
    let [dx, dy] = DIRV[this.dir];
    if (ax.x || ax.y) { const l = Math.hypot(ax.x, ax.y); dx = ax.x / l; dy = ax.y / l; }
    this.dvx = dx * 215; this.dvy = dy * 215; this.dashT = 0.15; this.dashCd = 0.55;
    this.inv = Math.max(this.inv, 0.18);
    game.sfx('dash');
  }
  cast(game) {
    if (!game.flags.hasMagic) return this.say(game, 'You have not learned any magic yet.');
    if (this.mp < 3) return this.say(game, 'Not enough MP!');
    if (this.atkCd > 0) return;
    this.mp -= 3; this.atkCd = 0.25;
    const [dx, dy] = DIRV[this.dir];
    game.addProj(new Proj({ x: this.x + dx * 6, y: this.y - 6 + dy * 6, vx: dx * 200, vy: dy * 200, dmg: Math.round(this.atk * 1.5) + 2, team: 'player', spr: 'bolt', r: 4, life: 1.2, light: true }));
    game.sfx('magic');
  }
  usePotion(game) {
    if (this.potions <= 0) return this.say(game, 'No potions left!');
    if (this.hp >= this.maxHp) return this.say(game, 'HP is already full.');
    this.potions--; this.heal(game, 25);
  }
  useEther(game) {
    if (this.ethers <= 0) return this.say(game, 'No ethers left!');
    if (this.mp >= this.maxMp) return this.say(game, 'MP is already full.');
    this.ethers--; const a = Math.min(12, this.maxMp - this.mp); this.mp += a;
    game.float(this.x, this.y - 20, '+' + a, '#7ab8ff'); game.sfx('heal');
  }
  heal(game, n) {
    const a = Math.min(n, this.maxHp - this.hp);
    this.hp += a;
    game.float(this.x, this.y - 20, '+' + a, '#7aff8a');
    game.burst(this.x, this.y - 6, 10, ['#7aff8a', '#d8ffd8'], { spd: 30, life: 0.6, up: true });
    game.sfx('heal');
  }
  hurt(game, dmg, sx, sy) {
    if (this.inv > 0 || this.dashT > 0 || game.busy()) return false;
    dmg = Math.max(1, dmg - this.def);
    this.hp -= dmg; this.inv = 1.0;
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.kvx = Math.cos(a) * 140; this.kvy = Math.sin(a) * 140; this.kbT = 0.14;
    this.atkT = 0;
    game.float(this.x, this.y - 20, '-' + dmg, '#ff5a5a');
    game.sfx('hurt'); game.shake(3, 0.2);
    game.burst(this.x, this.y - 6, 6, ['#ff5a5a', '#ffffff'], { spd: 50, life: 0.35 });
    if (this.hp <= 0) { this.hp = 0; game.playerDied(); }
    return true;
  }
  gainXp(game, n) {
    this.xp += n;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext; this.level++;
      this.maxHp += 3; this.hp = this.maxHp; this.maxMp += 2; this.mp = this.maxMp; this.baseAtk += 1;
      game.toast(`Level up! You are now Lv ${this.level}`);
      game.float(this.x, this.y - 26, 'LEVEL UP!', '#ffe060');
      game.burst(this.x, this.y - 6, 24, ['#ffe060', '#ffffff', '#ffb030'], { spd: 60, life: 0.8, up: true });
      game.sfx('level');
    }
  }
  draw(g, cam, game) {
    drawShadow(g, this.x, this.y, cam);
    if (this.inv > 0 && this.dashT <= 0 && Math.floor(game.t * 14) % 2) return;
    const img = SPR.player.frames[this.dir][this.atkT > 0 ? 0 : this.frame];
    const bob = this.frame === 1 ? -1 : 0;
    const sx = Math.round(this.x - 8 - cam.x), sy = Math.round(this.y - 15 - cam.y + bob);
    const swingOn = this.atkT > 0;
    if (swingOn && this.dir === 'up') this.drawSword(g, cam);
    g.drawImage(img, sx, sy);
    if (swingOn && this.dir !== 'up') this.drawSword(g, cam);
  }
  drawSword(g, cam) {
    const p = 1 - Math.max(0, this.atkT) / 0.22;
    const e = 1 - (1 - p) * (1 - p);
    const base = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[this.dir];
    const flip = this.dir === 'left' || this.dir === 'up' ? -1 : 1;
    const a0 = base - 1.2 * flip, a1 = base + 1.2 * flip;
    const ang = a0 + (a1 - a0) * e;
    const hx = Math.round(this.x - cam.x), hy = Math.round(this.y - 7 - cam.y);
    // slash trail
    const lvl = this.swordLvl;
    const trail = ['#f2e6d0', '#ffffff', '#ffd070'][lvl];
    g.fillStyle = trail;
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (t > e) break;
      const a = a0 + (a1 - a0) * t;
      if (e - t > 0.55) continue;
      for (const rr of [11, 13, 15]) g.fillRect(Math.round(hx + Math.cos(a) * rr), Math.round(hy + Math.sin(a) * rr), 1, 1);
    }
    const img = SPR.swords[lvl].up;
    g.save();
    g.translate(hx, hy);
    g.rotate(ang + Math.PI / 2);
    g.drawImage(img, -2, -14);
    g.restore();
  }
}

// ======================= ENEMIES =======================
export const EN = {
  slime: { hp: 6, atk: 2, xp: 3, gold: [0, 2], spr: 'slime', ai: 'slime', w: 12, h: 8, speed: 52, col: ['#4cc04c', '#a8f07a'] },
  bslime: { hp: 14, atk: 4, xp: 7, gold: [1, 3], spr: 'bslime', ai: 'slime', w: 12, h: 8, speed: 58, col: ['#4a8ae0', '#a8d0ff'] },
  bat: { hp: 6, atk: 3, xp: 5, gold: [0, 2], spr: 'bat', ai: 'bat', w: 10, h: 8, speed: 50, fly: true, col: ['#7a5aa8', '#5a3a8a'] },
  wolf: { hp: 12, atk: 3, xp: 6, gold: [1, 3], spr: 'wolf', ai: 'wolf', w: 12, h: 8, speed: 50, col: ['#8a8a98', '#c8c8d8'] },
  skeleton: { hp: 18, atk: 4, xp: 9, gold: [1, 4], spr: 'skel', ai: 'skeleton', w: 10, h: 6, speed: 30, human: true, col: ['#e8e4d8', '#cfc8b8'] },
  rskel: { hp: 28, atk: 6, xp: 14, gold: [2, 6], spr: 'rskel', ai: 'skeleton', w: 10, h: 6, speed: 34, human: true, col: ['#d8c8b0', '#ff3020'] },
  imp: { hp: 18, atk: 5, xp: 12, gold: [2, 5], spr: 'imp', ai: 'imp', w: 10, h: 6, speed: 42, human: true, col: ['#d8402a', '#ffe040'] },
  hound: { hp: 26, atk: 6, xp: 14, gold: [2, 6], spr: 'hound', ai: 'wolf', w: 12, h: 8, speed: 60, col: ['#6a3a2a', '#ff6020'] },
};

export class Enemy {
  constructor(kind, x, y) {
    const d = EN[kind];
    Object.assign(this, { kind, d, x, y, hx: x, hy: y, hp: d.hp, maxHp: d.hp, w: d.w, h: d.h, fly: !!d.fly });
    this.t = Math.random() * 3; this.cd = 1 + Math.random() * 1.5; this.wt = 0; this.vx = 0; this.vy = 0;
    this.kbT = 0; this.kvx = 0; this.kvy = 0; this.flash = 0; this.dead = false; this.z = 0; this.dir = 'down';
    this.face = 1; this.frame = 0; this.hopT = 0; this.lungeT = 0; this.restT = 0; this.kbMul = 1;
  }
  body() { return { x: this.x - 7, y: this.y - 13, w: 14, h: 14 }; }
  damage(game, dmg, sx, sy, crit) {
    if (this.dead) return;
    this.hp -= dmg; this.flash = 0.12;
    game.float(this.x, this.y - 18, crit ? dmg + '!' : '' + dmg, crit ? '#ffe060' : '#ffffff');
    game.sfx('hit'); game.hitstop(0.035);
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.kvx = Math.cos(a) * 150 * this.kbMul; this.kvy = Math.sin(a) * 150 * this.kbMul; this.kbT = 0.14 * this.kbMul;
    game.burst(this.x, this.y - 7, 5, this.d.col, { spd: 50, life: 0.3 });
    if (this.hp <= 0) this.die(game);
  }
  die(game) {
    this.dead = true;
    game.sfx('kill');
    game.burst(this.x, this.y - 6, 16, this.d.col.concat(['#ffffff']), { spd: 70, life: 0.5 });
    game.player.gainXp(game, this.d.xp);
    const [g0, g1] = this.d.gold;
    const n = rint(g0, g1);
    for (let i = 0; i < n; i++) game.drop('coin', this.x, this.y);
    const p = game.player;
    if (p.hp < p.maxHp && Math.random() < 0.2) game.drop('heart', this.x, this.y);
    else if (game.flags.hasMagic && p.mp < p.maxMp && Math.random() < 0.15) game.drop('mana', this.x, this.y);
  }
  update(game, dt) {
    this.t += dt; this.flash -= dt;
    if (this.kbT > 0) {
      this.kbT -= dt;
      game.move(this, this.kvx * dt, this.kvy * dt);
    } else AI[this.d.ai](this, game, dt);
    this.contact(game);
  }
  contact(game) {
    if (this.z > 5 || this.hidden) return;
    const p = game.player;
    const b = this.body(), pb = p.body();
    b.x += 2; b.y += 3; b.w -= 4; b.h -= 4;
    if (overlap(b, pb)) p.hurt(game, this.d.atk, this.x, this.y);
  }
  draw(g, cam, game) {
    const set = SPR[this.d.spr];
    const fl = this.flash > 0;
    drawShadow(g, this.x, this.y, cam);
    let img;
    if (this.d.human) {
      img = (fl ? set.flash : set.frames)[this.dir][this.frame];
    } else if (this.d.ai === 'wolf') {
      const fr = this.frame % set.frames.length;
      img = this.face < 0 ? (fl ? set.leftFlash : set.left)[fr] : (fl ? set.flash : set.frames)[fr];
    } else {
      img = (fl ? set.flash : set.frames)[this.frame % set.frames.length];
    }
    const hover = this.d.fly ? 6 + Math.sin(this.t * 4) * 2 : 0;
    let w = 16, h = 16;
    if (this.d.ai === 'slime') {
      const sq = this.hopT > 0 ? -0.12 : Math.sin(this.t * 6) * 0.08;
      w = Math.round(16 * (1 - sq)); h = Math.round(16 * (1 + sq));
    }
    g.drawImage(img, Math.round(this.x - w / 2 - cam.x), Math.round(this.y - h + 2 - this.z - hover - cam.y), w, h);
  }
}

function wander(e, game, dt, spd) {
  e.wt -= dt;
  if (e.wt <= 0) {
    e.wt = 1 + Math.random() * 1.5;
    if (Math.random() < 0.35) { e.vx = e.vy = 0; } else {
      let a = Math.random() * Math.PI * 2;
      if (Math.hypot(e.x - e.hx, e.y - e.hy) > 40) a = Math.atan2(e.hy - e.y, e.hx - e.x);
      e.vx = Math.cos(a) * spd; e.vy = Math.sin(a) * spd;
    }
  }
  if (e.vx || e.vy) {
    const r = game.move(e, e.vx * dt, e.vy * dt);
    if (r.bx) e.vx = -e.vx; if (r.by) e.vy = -e.vy;
    e.dir = dirOf(e.vx, e.vy); if (e.vx) e.face = Math.sign(e.vx);
    e.frame = 1 + (Math.floor(e.t * 6) % 2);
  } else e.frame = 0;
}
function toPlayer(e, game) {
  const p = game.player, dx = p.x - e.x, dy = p.y - e.y;
  return { dx, dy, d: Math.hypot(dx, dy) || 1 };
}
function shoot(game, e, spr, spd, dmg, spread = 0, extra = {}) {
  const p = game.player;
  const a = Math.atan2(p.y - 6 - (e.y - 8), p.x - e.x) + spread;
  game.addProj(new Proj({ x: e.x, y: e.y - 8, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, dmg, team: 'enemy', spr, r: 3, life: 4, ...extra }));
}
function ring(game, x, y, n, spd, dmg, spr, off = 0) {
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    game.addProj(new Proj({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, dmg, team: 'enemy', spr, r: 3, life: 5 }));
  }
}

const AI = {
  slime(e, game, dt) {
    const { dx, dy, d } = toPlayer(e, game);
    e.cd -= dt;
    if (e.hopT > 0) {
      e.hopT -= dt;
      e.z = Math.sin((1 - e.hopT / 0.42) * Math.PI) * 6;
      game.move(e, e.vx * dt, e.vy * dt);
      if (e.hopT <= 0) e.z = 0;
      return;
    }
    if (e.cd <= 0) {
      const chase = d < 100;
      let a = chase ? Math.atan2(dy, dx) + rnd(-0.4, 0.4) : Math.random() * Math.PI * 2;
      if (!chase && Math.hypot(e.x - e.hx, e.y - e.hy) > 40) a = Math.atan2(e.hy - e.y, e.hx - e.x);
      const s = chase ? e.d.speed * 1.5 : 30;
      e.vx = Math.cos(a) * s; e.vy = Math.sin(a) * s;
      e.hopT = 0.42;
      e.cd = chase ? rnd(0.5, 0.9) : rnd(1.2, 2.2);
    }
  },
  bat(e, game, dt) {
    const p = game.player, { d } = toPlayer(e, game);
    e.frame = Math.floor(e.t * 8) % 2;
    const chase = d < 120;
    const tx = chase ? p.x : e.hx + Math.cos(e.t * 0.8) * 24;
    const ty = chase ? p.y : e.hy + Math.sin(e.t * 1.1) * 16;
    const a = Math.atan2(ty - e.y, tx - e.x) + Math.sin(e.t * 3) * 0.9;
    const s = chase ? e.d.speed : 25;
    game.move(e, Math.cos(a) * s * dt, Math.sin(a) * s * dt);
  },
  wolf(e, game, dt) {
    const { dx, dy, d } = toPlayer(e, game);
    if (e.lungeT > 0) {
      e.lungeT -= dt;
      game.move(e, e.vx * dt, e.vy * dt);
      e.frame = 1;
      if (e.lungeT <= 0) e.restT = 0.55;
      return;
    }
    if (e.restT > 0) { e.restT -= dt; e.frame = 0; return; }
    if (d < 115) {
      e.cd -= dt;
      e.face = Math.sign(dx) || e.face;
      if (d < 50 && e.cd <= 0) {
        e.lungeT = 0.28; e.vx = (dx / d) * 160; e.vy = (dy / d) * 160; e.cd = rnd(1.2, 1.8);
        return;
      }
      game.move(e, (dx / d) * e.d.speed * dt, (dy / d) * e.d.speed * dt);
      e.frame = Math.floor(e.t * 8) % 2;
    } else { wander(e, game, dt, 18); e.frame = Math.floor(e.t * 4) % 2; }
  },
  skeleton(e, game, dt) {
    const { dx, dy, d } = toPlayer(e, game);
    e.cd -= dt;
    if (d < 135) {
      if (d > 22) game.move(e, (dx / d) * e.d.speed * dt, (dy / d) * e.d.speed * dt);
      e.dir = dirOf(dx, dy);
      e.frame = 1 + (Math.floor(e.t * 6) % 2);
      if (e.cd <= 0 && d < 125) {
        shoot(game, e, 'bone', 82, e.d.atk, 0, { spin: true });
        if (e.kind === 'rskel') { shoot(game, e, 'bone', 82, e.d.atk, 0.3, { spin: true }); shoot(game, e, 'bone', 82, e.d.atk, -0.3, { spin: true }); }
        e.cd = rnd(2, 2.8);
        game.sfx('shoot');
      }
    } else wander(e, game, dt, 15);
  },
  imp(e, game, dt) {
    const { dx, dy, d } = toPlayer(e, game);
    e.cd -= dt;
    if (d < 140) {
      let mx = 0, my = 0;
      if (d < 60) { mx = -dx / d; my = -dy / d; }
      else if (d > 95) { mx = dx / d; my = dy / d; }
      else { mx = -dy / d * Math.sign(Math.sin(e.t * 0.7)); my = dx / d * Math.sign(Math.sin(e.t * 0.7)); }
      game.move(e, mx * e.d.speed * dt, my * e.d.speed * dt);
      e.dir = dirOf(dx, dy);
      e.frame = 1 + (Math.floor(e.t * 6) % 2);
      if (e.cd <= 0) { shoot(game, e, 'fire', 88, e.d.atk); e.cd = rnd(1.6, 2.4); game.sfx('shoot'); }
    } else wander(e, game, dt, 15);
  },
};

// ======================= BOSSES =======================
const BOSS = {
  moss: { hp: 170, atk: 5, xp: 60, spr: 'moss', w: 30, h: 12, col: ['#6a9a3a', '#c0e080', '#ffe060'] },
  warden: { hp: 300, atk: 7, xp: 120, spr: 'warden', w: 16, h: 8, col: ['#e8e4d8', '#6a6a80', '#40e0ff'] },
  king: { hp: 460, atk: 8, xp: 0, spr: 'king', w: 16, h: 8, col: ['#5a3a7a', '#ff40ff', '#d4a93a'] },
};

export class Boss extends Enemy {
  constructor(kind, x, y, n) {
    super('slime', x, y);
    const b = BOSS[kind];
    this.kind = kind; this.n = n; this.boss = true; this.name = BOSS_NAMES[kind];
    this.d = { ...b, atk: b.atk, col: b.col, gold: [10, 14], human: kind !== 'moss' };
    this.hp = this.maxHp = b.hp; this.w = b.w; this.h = b.h;
    this.state = 'sleep'; this.st = 0; this.kbMul = 0.15; this.count = 0; this.alpha = 1;
    this.arena = { x: x - 150, y: y - 110, w: 300, h: 240 };
  }
  get phase2() { return this.hp < this.maxHp / 2; }
  body() {
    return this.kind === 'moss' ? { x: this.x - 20, y: this.y - 34, w: 40, h: 34 } : { x: this.x - 10, y: this.y - 28, w: 20, h: 28 };
  }
  damage(game, dmg, sx, sy, crit) {
    if (this.state === 'sleep') this.wake(game);
    super.damage(game, dmg, sx, sy, crit);
  }
  die(game) {
    this.dead = true;
    game.sfx('boom'); game.shake(8, 0.6);
    game.burst(this.x, this.y - 16, 60, this.d.col.concat(['#ffffff']), { spd: 110, life: 1.1 });
    game.player.gainXp(game, this.d.xp);
    for (let i = 0; i < 12; i++) game.drop('coin', this.x, this.y);
    game.drop('heart', this.x, this.y); game.drop('heart', this.x, this.y);
    game.bossDefeated(this);
  }
  wake(game) {
    if (this.state !== 'sleep') return;
    this.state = 'roar'; this.st = 1.1;
    game.sfx('roar'); game.shake(5, 0.8);
    game.bossAwake(this);
  }
  update(game, dt) {
    this.t += dt; this.flash -= dt;
    const { dx, dy, d } = toPlayer(this, game);
    if (this.state === 'sleep') { if (d < 125) this.wake(game); this.frame = 0; return; }
    if (this.kbT > 0) { this.kbT -= dt; game.move(this, this.kvx * dt, this.kvy * dt); }
    this.st -= dt;
    if (this.state === 'roar') { if (this.st <= 0) this.next(game); this.contact(game); return; }
    BOSS_AI[this.kind](this, game, dt, dx, dy, d);
    this.contact(game);
  }
  next(game) { BOSS_AI[this.kind + 'Next'](this, game); }
  draw(g, cam, game) {
    const set = SPR[this.d.spr];
    const fl = this.flash > 0;
    drawShadow(g, this.x, this.y, cam, true);
    if (this.alpha < 1) g.globalAlpha = Math.max(0, this.alpha);
    if (this.kind === 'moss') {
      const img = (fl ? set.flash : set.frames)[0];
      const sq = this.state === 'hop' ? -0.1 : this.state === 'land' ? 0.18 : Math.sin(this.t * 4) * 0.06;
      const w = Math.round(48 * (1 + sq)), h = Math.round(48 * (1 - sq));
      g.drawImage(img, Math.round(this.x - w / 2 - cam.x), Math.round(this.y - h + 6 - this.z - cam.y), w, h);
    } else {
      const img = (fl ? set.flash : set.frames)[this.dir][this.frame];
      const hover = this.kind === 'king' ? 4 + Math.sin(this.t * 3) * 2 : 0;
      if (this.kind === 'king' && this.state !== 'sleep') {
        g.fillStyle = 'rgba(200,64,255,0.35)';
        for (let i = 0; i < 6; i++) {
          const a = this.t * 2 + i;
          g.fillRect(Math.round(this.x + Math.cos(a) * 14 - cam.x), Math.round(this.y - 16 + Math.sin(a) * 10 - cam.y), 2, 2);
        }
      }
      if (this.state === 'windup' && Math.floor(this.t * 16) % 2) g.globalAlpha = 0.6;
      g.drawImage(img, Math.round(this.x - 16 - cam.x), Math.round(this.y - 30 - hover - cam.y));
    }
    g.globalAlpha = 1;
    if (this.state === 'sleep' && Math.floor(this.t * 2) % 2) {
      g.fillStyle = '#ffffff';
      g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText('z', Math.round(this.x + 10 - cam.x), Math.round(this.y - 40 - cam.y + Math.sin(this.t) * 2));
    }
  }
}

const BOSS_AI = {
  // ---- Mossback: hops onto you, splashes slime rings, calls little slimes
  moss(e, game, dt) {
    if (e.state === 'hop') {
      const p = 1 - e.st / e.hopDur;
      e.z = Math.sin(p * Math.PI) * 30;
      game.move(e, e.vx * dt, e.vy * dt);
      if (e.st <= 0) {
        e.z = 0; e.state = 'land'; e.st = e.phase2 ? 0.45 : 0.7;
        game.sfx('boom'); game.shake(5, 0.3);
        game.burst(e.x, e.y, 20, ['#6a9a3a', '#c0e080'], { spd: 80, life: 0.5 });
        ring(game, e.x, e.y - 8, e.phase2 ? 12 : 8, 70, 4, 'slimeball', e.count * 0.3);
        e.count++;
        if (e.count % 3 === 0 && game.enemies.filter((m) => !m.dead && !m.boss).length < 4) {
          game.spawnEnemy('slime', e.x - 24, e.y); game.spawnEnemy('slime', e.x + 24, e.y);
        }
      }
      return;
    }
    if (e.st <= 0) e.next(game);
  },
  mossNext(e, game) {
    const p = game.player;
    e.state = 'hop'; e.hopDur = e.st = e.phase2 ? 0.75 : 0.95;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const s = Math.min(d / e.hopDur, 150);
    e.vx = (dx / d) * s; e.vy = (dy / d) * s;
  },
  // ---- Bone Warden: marches, charges in straight lines, throws bone fans
  warden(e, game, dt, dx, dy, d) {
    e.dir = e.state === 'charge' ? e.dir : dirOf(dx, dy);
    if (e.state === 'walk') {
      const s = e.phase2 ? 44 : 34;
      game.move(e, (dx / d) * s * dt, (dy / d) * s * dt);
      e.frame = 1 + (Math.floor(e.t * 6) % 2);
      if (e.st <= 0) {
        if (Math.random() < 0.5) { e.state = 'windup'; e.st = 0.6; e.frame = 0; }
        else {
          e.state = 'throw'; e.st = 0.5; e.frame = 0;
          for (const s of [-0.5, -0.25, 0, 0.25, 0.5]) shoot(game, e, 'bone', 95, 5, s, { spin: true });
          if (e.phase2) ring(game, e.x, e.y - 10, 12, 60, 5, 'bone');
          game.sfx('shoot');
        }
      }
    } else if (e.state === 'windup') {
      if (e.st <= 0) {
        e.state = 'charge'; e.st = 0.8;
        const a = Math.atan2(dy, dx);
        const s = e.phase2 ? 200 : 170;
        e.vx = Math.cos(a) * s; e.vy = Math.sin(a) * s; e.dir = dirOf(dx, dy);
        game.sfx('dash');
      }
    } else if (e.state === 'charge') {
      const r = game.move(e, e.vx * dt, e.vy * dt);
      e.frame = 1 + (Math.floor(e.t * 12) % 2);
      if (Math.random() < 0.6) game.burst(e.x, e.y, 1, ['#8a8a98', '#c8c8d8'], { spd: 20, life: 0.4, size: 2 });
      if (r.bx || r.by) {
        e.state = 'stun'; e.st = 1.3; e.frame = 0;
        game.sfx('boom'); game.shake(6, 0.4);
        if (e.phase2) ring(game, e.x, e.y - 10, 10, 70, 5, 'bone');
      } else if (e.st <= 0) e.next(game);
    } else if (e.st <= 0) e.next(game);
  },
  wardenNext(e) { e.state = 'walk'; e.st = rnd(1.2, 1.8); },
  // ---- Hollow King: floats, teleports, rains orbs, calls imps
  king(e, game, dt, dx, dy, d) {
    e.dir = dirOf(dx, dy);
    e.frame = 0;
    if (e.state === 'float') {
      const s = e.phase2 ? 36 : 26;
      game.move(e, ((dx / d) * s + Math.cos(e.t * 1.7) * 20) * dt, ((dy / d) * s + Math.sin(e.t * 1.3) * 20) * dt);
      if (e.phase2) {
        e.spT = (e.spT || 0) - dt;
        if (e.spT <= 0) {
          e.spT = 0.22;
          const a = e.t * 3;
          game.addProj(new Proj({ x: e.x, y: e.y - 14, vx: Math.cos(a) * 55, vy: Math.sin(a) * 55, dmg: 5, team: 'enemy', spr: 'orb', r: 3, life: 5 }));
        }
      }
      if (e.st <= 0) {
        const r = Math.random();
        if (r < 0.3) { e.state = 'fan'; e.st = 1.3; e.count = 0; e.fanT = 0; }
        else if (r < 0.55) { e.state = 'ring'; e.st = 0.9; ring(game, e.x, e.y - 14, 16, 58, 6, 'orb'); game.sfx('magic'); }
        else if (r < 0.8) { e.state = 'vanish'; e.st = 0.45; game.sfx('door'); }
        else {
          e.state = 'summon'; e.st = 0.9;
          if (game.enemies.filter((m) => !m.dead && !m.boss).length < 3) {
            game.spawnEnemy('imp', e.x - 26, e.y + 10); game.spawnEnemy('imp', e.x + 26, e.y + 10);
            game.burst(e.x, e.y - 14, 30, ['#ff40ff', '#5a3a7a'], { spd: 70, life: 0.6 });
          }
        }
      }
    } else if (e.state === 'fan') {
      e.fanT -= dt;
      if (e.fanT <= 0 && e.count < 3) {
        e.fanT = 0.38; e.count++;
        const n = e.phase2 ? 7 : 5;
        for (let i = 0; i < n; i++) shoot(game, e, 'orb', 85, 6, (i - (n - 1) / 2) * 0.22);
        game.sfx('shoot');
      }
      if (e.st <= 0) e.next(game);
    } else if (e.state === 'ring') {
      if (e.phase2 && e.st < 0.5 && !e.ring2) { e.ring2 = true; ring(game, e.x, e.y - 14, 16, 58, 6, 'orb', Math.PI / 16); }
      if (e.st <= 0) { e.ring2 = false; e.next(game); }
    } else if (e.state === 'vanish') {
      e.alpha = e.st / 0.45; e.hidden = true;
      if (e.st <= 0) {
        const p = game.player;
        for (let k = 0; k < 20; k++) {
          const a = Math.random() * Math.PI * 2, r = rnd(60, 90);
          const nx = p.x + Math.cos(a) * r, ny = p.y + Math.sin(a) * r;
          if (!game.blocked(e, nx, ny) && ny < 16 * 16 && ny > 4 * 16 && nx > 18 * 16 && nx < 42 * 16) { e.x = nx; e.y = ny; break; }
        }
        e.state = 'appear'; e.st = 0.45;
      }
    } else if (e.state === 'appear') {
      e.alpha = 1 - e.st / 0.45;
      if (e.st <= 0) { e.alpha = 1; e.hidden = false; ring(game, e.x, e.y - 14, 8, 70, 6, 'orb'); e.next(game); }
    } else if (e.st <= 0) e.next(game);
  },
  kingNext(e) { e.state = 'float'; e.st = rnd(1.4, 2.2); e.alpha = 1; e.hidden = false; },
};

export function makeBoss(kind, x, y, n) { return new Boss(kind, x, y, n); }

// ======================= PROJECTILES =======================
export class Proj {
  constructor(o) {
    Object.assign(this, { x: 0, y: 0, vx: 0, vy: 0, dmg: 1, team: 'enemy', life: 3, spr: 'fire', r: 3, spin: false, light: false }, o);
    this.dead = false; this.t = 0;
  }
  update(game, dt) {
    this.t += dt; this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    const tx = Math.floor(this.x / 16), ty = Math.floor((this.y + 5) / 16);
    if (game.map.solid(tx, ty, true)) {
      this.dead = true;
      if (this.team === 'player') game.cutBushes({ x: this.x - 4, y: this.y, w: 8, h: 10 });
      game.burst(this.x, this.y, 5, ['#ffffff', '#c8c8d8'], { spd: 30, life: 0.25 });
      return;
    }
    if (this.team === 'enemy') {
      const p = game.player;
      if (Math.hypot(this.x - p.x, this.y - (p.y - 6)) < this.r + 5) {
        if (p.hurt(game, this.dmg, this.x - this.vx, this.y - this.vy)) this.dead = true;
      }
    } else {
      for (const e of game.enemies) {
        if (e.dead || e.hidden) continue;
        const b = e.body();
        if (this.x > b.x - this.r && this.x < b.x + b.w + this.r && this.y > b.y - this.r && this.y < b.y + b.h + this.r) {
          e.damage(game, this.dmg, this.x - this.vx * 0.1, this.y - this.vy * 0.1);
          game.burst(this.x, this.y, 10, ['#ffb030', '#fff6c0'], { spd: 60, life: 0.35 });
          this.dead = true;
          break;
        }
      }
    }
  }
  draw(g, cam) {
    let img = SPR[this.spr];
    if (this.spr === 'bone') img = Math.floor(this.t * 12) % 2 ? SPR.boneR : SPR.bone;
    g.drawImage(img, Math.round(this.x - img.width / 2 - cam.x), Math.round(this.y - img.height / 2 - cam.y));
  }
}

// ======================= PICKUPS =======================
export class Pickup {
  constructor(kind, x, y, o = {}) {
    Object.assign(this, { kind, x, y, w: 4, h: 4, t: 0, z: 0, vz: 0, vx: 0, vy: 0, life: 0, flag: null, n: 0 }, o);
    this.dead = false;
  }
  update(game, dt) {
    this.t += dt;
    if (this.life) { this.life -= dt; if (this.life <= 0) { this.dead = true; return; } }
    if (this.vz || this.z > 0) {
      this.vz -= 420 * dt; this.z += this.vz * dt;
      if (this.z <= 0) { this.z = 0; this.vz = Math.abs(this.vz) > 60 ? -this.vz * 0.4 : 0; }
      game.move(this, this.vx * dt, this.vy * dt);
      this.vx *= 0.96; this.vy *= 0.96;
    }
    const p = game.player, d = Math.hypot(p.x - this.x, p.y - this.y);
    const magnet = this.kind === 'coin' || this.kind === 'heart' || this.kind === 'mana';
    if (magnet && d < 34 && this.t > 0.3) {
      this.x += ((p.x - this.x) / d) * 130 * dt; this.y += ((p.y - this.y) / d) * 130 * dt;
    }
    if (d < (magnet ? 9 : 12) && this.t > 0.25) { this.dead = true; game.collect(this); }
  }
  draw(g, cam, game) {
    if (this.life && this.life < 3 && Math.floor(this.t * 10) % 2) return;
    const img = { coin: SPR.coin, heart: SPR.heart, mana: SPR.ether, shard: SPR.shard, locket: SPR.locket, key: SPR.key }[this.kind];
    const bob = this.z > 0 ? 0 : Math.sin(this.t * 4) * 1.5;
    drawShadow(g, this.x, this.y, cam);
    if (this.kind === 'shard') {
      g.fillStyle = 'rgba(255,170,60,0.25)';
      const r = 8 + Math.sin(this.t * 5) * 2;
      g.fillRect(Math.round(this.x - r - cam.x), Math.round(this.y - 12 - r / 2 - cam.y), Math.round(r * 2), Math.round(r));
    }
    g.drawImage(img, Math.round(this.x - img.width / 2 - cam.x), Math.round(this.y - img.height - 2 - this.z + bob - cam.y));
  }
}

// ======================= NPCs & props =======================
export class NPC {
  constructor(id, x, y, wander) {
    Object.assign(this, { id, x, y, hx: x, hy: y, w: 10, h: 6, dir: 'down', frame: 0, wander: wander || 0, wt: 1, vx: 0, vy: 0, animT: 0, npc: true });
  }
  body() { return { x: this.x - 6, y: this.y - 4, w: 12, h: 8 }; }
  update(game, dt) {
    if (!this.wander || game.talking === this) { this.frame = 0; return; }
    this.wt -= dt;
    if (this.wt <= 0) {
      this.wt = 1 + Math.random() * 2;
      if (Math.random() < 0.45) { this.vx = this.vy = 0; } else {
        const far = Math.hypot(this.x - this.hx, this.y - this.hy) > this.wander * 16;
        const d = far ? dirOf(this.hx - this.x, this.hy - this.y) : ['up', 'down', 'left', 'right'][Math.floor(Math.random() * 4)];
        const [vx, vy] = DIRV[d]; this.vx = vx * 20; this.vy = vy * 20; this.dir = d;
      }
    }
    if (this.vx || this.vy) {
      const ox = this.x, oy = this.y;
      game.move(this, this.vx * dt, this.vy * dt);
      if (overlap(this.body(), game.player.body())) { this.x = ox; this.y = oy; this.vx = this.vy = 0; }
      this.animT += dt; this.frame = 1 + (Math.floor(this.animT * 6) % 2);
    } else this.frame = 0;
  }
  draw(g, cam) {
    drawShadow(g, this.x, this.y, cam);
    g.drawImage(SPR[this.id].frames[this.dir][this.frame], Math.round(this.x - 8 - cam.x), Math.round(this.y - 15 - cam.y));
  }
}

export class Prop {
  constructor(type, x, y, data) { Object.assign(this, { type, x, y, data, open: false }); }
  body() { return { x: this.x - 7, y: this.y - 5, w: 14, h: 10 }; }
  draw(g, cam) {
    const x = Math.round(this.x - 8 - cam.x), y = Math.round(this.y - 12 - cam.y);
    if (this.type === 'chest') drawChest(g, x, y, this.open);
    else drawSign(g, x, y);
  }
}
function drawChest(g, x, y, open) {
  const R = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
  R(1, 14, 14, 2, 'rgba(0,0,0,0.3)');
  if (open) {
    R(1, 4, 14, 4, '#3a2010'); R(2, 5, 12, 3, '#1a0e06');
    R(1, 8, 14, 7, '#3a2010'); R(2, 9, 12, 5, '#8b5a2b'); R(2, 9, 12, 1, '#a8723a'); R(7, 8, 2, 7, '#e8c050');
  } else {
    R(1, 4, 14, 11, '#3a2010'); R(2, 5, 12, 4, '#a8723a'); R(2, 9, 12, 5, '#8b5a2b'); R(2, 9, 12, 1, '#3a2010');
    R(2, 5, 12, 1, '#c88a4a'); R(7, 4, 2, 11, '#e8c050'); R(6, 8, 4, 3, '#e8c050'); R(7, 9, 2, 1, '#3a2010');
  }
}
function drawSign(g, x, y) {
  const R = (a, b, w, h, c) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
  R(3, 14, 10, 2, 'rgba(0,0,0,0.3)');
  R(7, 8, 2, 7, '#5a3a1e');
  R(1, 2, 14, 8, '#3a2412'); R(2, 3, 12, 6, '#b08050'); R(2, 3, 12, 1, '#d0a070');
  R(4, 5, 8, 1, '#6a4424'); R(4, 7, 6, 1, '#6a4424');
}
