// Dialogue boxes, menus and the on-screen HUD.
import { text, textW, SPR, FONT } from './gfx.js';

export function panel(g, x, y, w, h, bg = 'rgba(20,14,32,0.94)') {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  g.fillStyle = bg; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = '#f2e6d0';
  g.fillRect(x + 2, y, w - 4, 1); g.fillRect(x + 2, y + h - 1, w - 4, 1);
  g.fillRect(x, y + 2, 1, h - 4); g.fillRect(x + w - 1, y + 2, 1, h - 4);
  g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + w - 2, y + 1, 1, 1); g.fillRect(x + 1, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 2, 1, 1);
  g.fillStyle = '#5e4a86';
  g.fillRect(x + 3, y + 2, w - 6, 1); g.fillRect(x + 3, y + h - 3, w - 6, 1);
}

export function wrap(g, str, maxW) {
  g.font = FONT;
  const out = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (g.measureText(test).width > maxW && line) { out.push(line); line = word; } else line = test;
    }
    out.push(line);
  }
  return out;
}

// ---------------- Dialogue ----------------
export class Dialog {
  constructor(lines, onEnd) {
    this.lines = lines.map((l) => (typeof l === 'string' ? { n: '', t: l } : l));
    this.i = 0; this.c = 0; this.onEnd = onEnd; this.done = false; this.blipT = 0; this.wrapped = null; this.page = 0;
  }
  update(game, dt) {
    const I = game.input;
    const go = I.hit('a') || I.hit('b') || game.taps.length > 0;
    const cur = this.pages ? this.pages[this.page] : null;
    if (!cur) return;
    const full = cur.join(' ').length;
    if (this.c < full) {
      this.c += dt * 48;
      this.blipT -= dt;
      if (this.blipT <= 0) { game.sfx('blip'); this.blipT = 0.07; }
      if (go) this.c = full;
    } else if (go) {
      game.sfx('move');
      this.c = 0;
      if (this.page < this.pages.length - 1) this.page++;
      else { this.i++; this.wrapped = null; if (this.i >= this.lines.length) this.done = true; }
    }
  }
  layout(g, view) {
    const w = Math.min(view.w - 12, 380);
    const lines = wrap(g, this.lines[this.i].t, w - 20);
    const per = view.h < 170 ? 2 : 3;
    this.pages = [];
    for (let k = 0; k < lines.length; k += per) this.pages.push(lines.slice(k, k + per));
    this.page = 0; this.per = per; this.wrapped = this.i;
  }
  draw(g, game) {
    const view = game.view;
    if (this.done) return;
    if (this.wrapped !== this.i) this.layout(g, view);
    const L = this.lines[this.i];
    const w = Math.min(view.w - 12, 380), h = this.per * 11 + 14;
    const x = Math.round((view.w - w) / 2), y = view.h - h - (game.touch ? 6 : 8);
    panel(g, x, y, w, h);
    if (L.n) {
      const nw = textW(g, L.n) + 12;
      panel(g, x + 6, y - 12, nw, 14, 'rgba(90,40,30,0.97)');
      text(g, L.n, x + 12, y - 8, '#ffd070');
    }
    let left = Math.floor(this.c);
    const page = this.pages[this.page];
    page.forEach((ln, k) => {
      const s = ln.slice(0, Math.max(0, left));
      left -= ln.length + 1;
      text(g, s, x + 10, y + 8 + k * 11, '#f2e6d0');
    });
    if (this.c >= page.join(' ').length && Math.floor(game.t * 3) % 2) {
      g.fillStyle = '#ffd070';
      const ax = x + w - 12, ay = y + h - 9;
      g.fillRect(ax, ay, 5, 1); g.fillRect(ax + 1, ay + 1, 3, 1); g.fillRect(ax + 2, ay + 2, 1, 1);
    }
  }
}

// ---------------- Menus ----------------
export class Menu {
  constructor(title, items, o = {}) {
    Object.assign(this, { title, items, i: 0, closable: o.closable !== false, onClose: o.onClose, info: o.info, footer: o.footer, minW: o.minW || 120, done: false, style: o.style || 'panel', rects: [] });
    this.move(0);
  }
  lab(it) { return typeof it.label === 'function' ? it.label() : it.label; }
  ok(it) { return !(it.disabled && it.disabled()); }
  move(d) {
    const n = this.items.length;
    if (!n) return;
    this.i = (this.i + d + n) % n;
  }
  update(game) {
    const I = game.input;
    if (I.hit('up')) { this.move(-1); game.sfx('move'); }
    if (I.hit('down')) { this.move(1); game.sfx('move'); }
    for (const t of game.taps) {
      const r = this.rects.findIndex((r) => t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h);
      if (r >= 0) { this.i = r; this.choose(game); return; }
    }
    if (I.hit('a')) this.choose(game);
    else if ((I.hit('b') || I.hit('start')) && this.closable) this.close(game);
  }
  choose(game) {
    const it = this.items[this.i];
    if (!it) return;
    if (!this.ok(it)) { game.sfx('denied'); return; }
    game.sfx('select');
    it.act(game, this);
  }
  close(game) { this.done = true; game.sfx('cancel'); if (this.onClose) this.onClose(game); }
  draw(g, game) {
    const view = game.view;
    const info = this.info ? this.info(game) : [];
    const cur = this.items[this.i];
    const foot = this.footer ? this.footer(game, cur) : '';
    let w = Math.max(this.minW, textW(g, this.title) + 24);
    for (const it of this.items) w = Math.max(w, textW(g, this.lab(it)) + (it.right ? textW(g, typeof it.right === 'function' ? it.right() : it.right) + 16 : 0) + 34);
    for (const l of info) w = Math.max(w, Math.min(textW(g, typeof l === 'string' ? l : l.t) + 20, view.w - 12));
    w = Math.min(w, view.w - 8);
    const infoLines = [];
    for (const l of info) {
      const t = typeof l === 'string' ? l : l.t, c = typeof l === 'string' ? '#f2e6d0' : l.c;
      for (const ln of wrap(g, t, w - 20)) infoLines.push({ t: ln, c });
    }
    const footLines = foot ? wrap(g, foot, w - 20) : [];
    const ih = 12;
    let h = 22 + infoLines.length * 11 + (infoLines.length ? 4 : 0) + this.items.length * ih + (footLines.length ? footLines.length * 11 + 6 : 0) + 4;
    const maxH = view.h - 8;
    const x = Math.round((view.w - w) / 2);
    let y = Math.round(Math.max(4, (view.h - h) / 2));
    if (this.style === 'title') y = Math.round(view.h * 0.62 - 6);
    if (this.style !== 'title') panel(g, x, y, w, Math.min(h, maxH));
    let cy = y + 7;
    if (this.style !== 'title') { text(g, this.title, x + w / 2, cy, '#ffd070', 'center'); cy += 15; }
    for (const l of infoLines) { text(g, l.t, x + 10, cy, l.c); cy += 11; }
    if (infoLines.length) cy += 4;
    this.rects = [];
    this.items.forEach((it, k) => {
      const sel = k === this.i;
      const ok = this.ok(it);
      const col = !ok ? '#7a7088' : sel ? '#ffffff' : '#c8bcd8';
      const lab = this.lab(it);
      if (this.style === 'title') {
        text(g, lab, view.w / 2, cy, sel ? '#ffd070' : '#f2e6d0', 'center');
        if (sel && Math.floor(game.t * 3) % 2 === 0) {
          const lw = textW(g, lab);
          text(g, '>', view.w / 2 - lw / 2 - 12, cy, '#ffd070');
        }
        this.rects.push({ x: view.w / 2 - 70, y: cy - 3, w: 140, h: ih + 2 });
      } else {
        if (sel) { g.fillStyle = 'rgba(255,208,112,0.16)'; g.fillRect(x + 4, cy - 2, w - 8, ih); text(g, '>', x + 8, cy, '#ffd070'); }
        text(g, lab, x + 20, cy, col);
        if (it.right) text(g, typeof it.right === 'function' ? it.right() : it.right, x + w - 10, cy, ok ? '#ffd070' : '#7a7088', 'right');
        this.rects.push({ x: x + 2, y: cy - 2, w: w - 4, h: ih });
      }
      cy += ih + (this.style === 'title' ? 4 : 0);
    });
    if (footLines.length) {
      cy += 4;
      g.fillStyle = '#5e4a86'; g.fillRect(x + 6, cy - 3, w - 12, 1);
      for (const l of footLines) { text(g, l, x + 10, cy, '#b8a8d0'); cy += 11; }
    }
  }
}

// ---------------- HUD ----------------
function bar(g, x, y, w, h, v, max, col, dark) {
  g.fillStyle = '#120c1c'; g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle = dark; g.fillRect(x, y, w, h);
  const fw = Math.round((w * Math.max(0, v)) / max);
  g.fillStyle = col; g.fillRect(x, y, fw, h);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, fw, 1);
}

export function drawHUD(g, game) {
  const p = game.player, f = game.flags, v = game.view;
  const top = 4;
  g.drawImage(SPR.heart, 4, top);
  bar(g, 14, top + 1, 56, 5, p.hp, p.maxHp, p.hp / p.maxHp < 0.3 ? '#ff4a5a' : '#e8384f', '#4a1420');
  text(g, `${p.hp}/${p.maxHp}`, 74, top, '#f2e6d0');
  let y = top + 10;
  if (f.hasMagic) {
    g.drawImage(SPR.ether, 3, y - 1);
    bar(g, 14, y + 1, 44, 4, p.mp, p.maxMp, '#3a8ae8', '#142440');
    text(g, `${p.mp}`, 62, y - 1, '#b0d8ff');
    y += 10;
  }
  const lv = `Lv${p.level}`;
  text(g, lv, 4, y, '#ffd070');
  bar(g, 8 + textW(g, lv), y + 3, 38, 2, p.xp, p.xpNext, '#ffd070', '#3a2a10');

  // right side
  const rx = v.w - 4;
  const gs = String(p.gold);
  text(g, gs, rx, top, '#ffe890', 'right');
  g.drawImage(SPR.coin, rx - textW(g, gs) - 11, top);
  const ps = String(p.potions);
  text(g, ps, rx, top + 11, '#ffb0b8', 'right');
  g.drawImage(SPR.potion, rx - textW(g, ps) - 11, top + 10);
  for (let i = 0; i < 3; i++) {
    const has = f['shard' + (i + 1)];
    const sx = rx - 8 - (2 - i) * 10, sy = top + 21;
    if (has) g.drawImage(SPR.shard, sx, sy);
    else { g.globalAlpha = 0.3; g.drawImage(SPR.shard, sx, sy); g.globalAlpha = 1; }
  }
  if (p.keys > 0) { g.drawImage(SPR.key, rx - 50, top + 33); text(g, 'x' + p.keys, rx, top + 32, '#ffe890', 'right'); }
}

export function drawBossBar(g, game) {
  const b = game.boss;
  if (!b || b.dead) return;
  const v = game.view;
  const w = Math.min(220, v.w - 40), x = Math.round((v.w - w) / 2), y = v.h - (game.touch ? 30 : 22);
  text(g, b.name, v.w / 2, y - 11, '#ffd070', 'center');
  bar(g, x, y, w, 6, b.hp, b.maxHp, '#c040ff', '#2a1034');
}

export function drawToasts(g, game) {
  const v = game.view;
  let y = 24;
  for (const t of game.toasts.slice(-2)) {
    const a = Math.min(1, t.t / 0.3, (t.max - t.t + 0.3) / 0.3);
    const lines = wrap(g, t.text, Math.min(v.w - 30, 320));
    const w = Math.max(...lines.map((l) => textW(g, l))) + 14;
    const h = lines.length * 11 + 7;
    g.globalAlpha = Math.max(0, Math.min(1, a));
    panel(g, (v.w - w) / 2, y, w, h, 'rgba(20,14,32,0.88)');
    lines.forEach((l, k) => text(g, l, v.w / 2, y + 4 + k * 11, '#f2e6d0', 'center'));
    g.globalAlpha = 1;
    y += h + 3;
  }
}

export function drawBanner(g, game) {
  const b = game.banner;
  if (!b) return;
  const v = game.view;
  const a = Math.min(1, b.t / 0.4, (2.6 - b.t) / 0.4);
  if (a <= 0) return;
  g.globalAlpha = Math.max(0, Math.min(1, a));
  const w = textW(g, b.text) + 28;
  const y = Math.round(v.h * 0.3);
  g.fillStyle = 'rgba(10,6,18,0.75)';
  g.fillRect(Math.round((v.w - w) / 2), y, Math.round(w), 18);
  g.fillStyle = '#ffd070';
  g.fillRect(Math.round((v.w - w) / 2), y, Math.round(w), 1); g.fillRect(Math.round((v.w - w) / 2), y + 17, Math.round(w), 1);
  text(g, b.text, v.w / 2, y + 5, '#f2e6d0', 'center');
  g.globalAlpha = 1;
}
