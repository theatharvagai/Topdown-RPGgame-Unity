// All pixel art is drawn here in code: character templates, monsters, items and tiles.
import { hash2 } from './rng.js';

export const TS = 16;
export const FONT = '8px "Press Start 2P", monospace';

export const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
};

// ---------- small helpers ----------
export function tpl(rows, pal) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const c = mk(w, h), g = c.getContext('2d');
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const col = pal[r[x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  });
  return c;
}
export function flipH(src) {
  const c = mk(src.width, src.height), g = c.getContext('2d');
  g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0);
  return c;
}
export function tint(src, color = '#ffffff') {
  const c = mk(src.width, src.height), g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
export function scaleUp(src, k) {
  const c = mk(src.width * k, src.height * k), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
export function rot(src, q) {
  q = ((q % 4) + 4) % 4;
  const w = src.width, h = src.height;
  const c = q % 2 ? mk(h, w) : mk(w, h), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.translate(c.width / 2, c.height / 2);
  g.rotate((q * Math.PI) / 2);
  g.drawImage(src, -w / 2, -h / 2);
  return c;
}
function P(g, x, y, c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

export function text(g, str, x, y, color = '#fff', align = 'left', shadow = '#000') {
  g.font = FONT; g.textBaseline = 'top'; g.textAlign = align;
  x = Math.round(x); y = Math.round(y);
  if (shadow) { g.fillStyle = shadow; g.fillText(str, x + 1, y + 1); }
  g.fillStyle = color; g.fillText(str, x, y);
}
export function textW(g, str) { g.font = FONT; return g.measureText(str).width; }

// ---------- humanoid templates (16x16) ----------
const HUM = {
  down: {
    top: [
      '................',
      '.....oooooo.....',
      '....ohhhhhho....',
      '...ohhHhhhhho...',
      '...ohhhhhhhho...',
      '...ohssssssho...',
      '...osesssseso...',
      '...osssssssso...',
      '....osssssso....',
      '...occcccccco...',
      '..oscCccccCcso..',
      '..oscbbbbbbcso..',
    ],
    legs: [
      ['...oppppppppo...', '...opppoopppo...', '...offo..offo...', '................'],
      ['...oppppppppo...', '...opppoopppo...', '....oo...offo...', '................'],
      ['...oppppppppo...', '...opppoopppo...', '...offo...oo....', '................'],
    ],
  },
  up: {
    top: [
      '................',
      '.....oooooo.....',
      '....ohhhhhho....',
      '...ohhhhhhhho...',
      '...ohhHhhhhho...',
      '...ohhhhhhhho...',
      '...ohhhhhhhho...',
      '...ohhhhhhhho...',
      '....ohhhhhho....',
      '...occcccccco...',
      '..osccccccccso..',
      '..oscbbbbbbcso..',
    ],
    legs: [
      ['...oppppppppo...', '...opppoopppo...', '...offo..offo...', '................'],
      ['...oppppppppo...', '...opppoopppo...', '....oo...offo...', '................'],
      ['...oppppppppo...', '...opppoopppo...', '...offo...oo....', '................'],
    ],
  },
  side: {
    top: [
      '................',
      '.....ooooo......',
      '....ohhhhho.....',
      '...ohhHhhhho....',
      '...ohhhhhsso....',
      '...ohhhhsssso...',
      '...ohhhssseso...',
      '...ohhsssssso...',
      '....ohssssso....',
      '....occcccco....',
      '....occcscco....',
      '....obbbsbbo....',
    ],
    legs: [
      ['....oppppppo....', '....opppppo.....', '....offffo......', '................'],
      ['....oppppppo....', '...oppo.oppo....', '..offo...offo...', '................'],
      ['....oppppppo....', '.....oppppo.....', '.....offffo.....', '................'],
    ],
  },
};

// extra pixel details per character (beards, horns, crowns)
const EXTRAS = {
  beard: (g, dir, col) => {
    if (dir === 'up') return;
    if (dir === 'side') { R(g, 7, 7, 5, 2, col); R(g, 8, 9, 3, 1, col); return; }
    R(g, 5, 7, 6, 2, col); R(g, 6, 9, 4, 1, col); P(g, 7, 10, col); P(g, 8, 10, col);
  },
  horns: (g, dir, col) => {
    if (dir === 'side') { P(g, 7, 0, col); P(g, 8, 0, col); P(g, 7, 1, col); return; }
    P(g, 4, 1, col); P(g, 4, 0, col); P(g, 11, 1, col); P(g, 11, 0, col);
  },
  crown: (g, dir, col) => {
    const c2 = '#ff40ff';
    if (dir === 'side') { R(g, 5, 0, 5, 2, col); P(g, 5, 0, '#0000'); P(g, 7, 0, c2); return; }
    R(g, 5, 0, 6, 2, col); P(g, 6, 0, '#00000000'); P(g, 8, 0, c2); P(g, 7, 0, col);
  },
  helmet: (g, dir, col) => {
    if (dir === 'up') { R(g, 4, 2, 8, 1, col); return; }
    if (dir === 'side') { R(g, 4, 3, 6, 1, col); return; }
    R(g, 4, 4, 8, 1, col);
  },
};

function humanFrame(pal, dir, f, extra) {
  const t = HUM[dir];
  const rows = t.top.concat(t.legs[f]);
  const c = tpl(rows, pal);
  if (extra) {
    const g = c.getContext('2d');
    for (const [name, col] of extra) EXTRAS[name](g, dir, col);
  }
  return c;
}

export function humanSet(pal, extra, scale = 1) {
  const out = { frames: {}, flash: {} };
  for (const d of ['down', 'up', 'side']) {
    const arr = [0, 1, 2].map((f) => {
      const img = humanFrame(pal, d, f, extra);
      return scale > 1 ? scaleUp(img, scale) : img;
    });
    if (d === 'side') {
      out.frames.right = arr;
      out.frames.left = arr.map(flipH);
    } else out.frames[d] = arr;
  }
  for (const k in out.frames) out.flash[k] = out.frames[k].map((i) => tint(i, '#ffffff'));
  return out;
}

const O = '#1b1424';
export const PALS = {
  player: { o: O, h: '#8a3c1c', H: '#c0602c', s: '#f4c59c', e: O, c: '#2a8c6c', C: '#1f6a52', b: '#6e4524', p: '#394170', f: '#4a2c1a' },
  bram: { o: O, h: '#3a2a1e', H: '#5a4330', s: '#d99a6c', e: O, c: '#7a4a2a', C: '#5a341c', b: '#2a1a10', p: '#4a4a58', f: '#2a1a10' },
  elder: { o: O, h: '#d8d8e0', H: '#ffffff', s: '#e8b890', e: O, c: '#6a3d8a', C: '#4e2b68', b: '#d4a93a', p: '#6a3d8a', f: '#3a2a3a' },
  tilda: { o: O, h: '#d6a23a', H: '#f2c860', s: '#f2c49c', e: O, c: '#c0392b', C: '#922b21', b: '#f2e6d0', p: '#6b3e26', f: '#3a2414' },
  oswin: { o: O, h: '#6b4a2a', H: '#8a6440', s: '#e0a878', e: O, c: '#e8e0c8', C: '#c4b89c', b: '#7a4a2a', p: '#3a4a6a', f: '#2a1a10' },
  mira: { o: O, h: '#2a2a3a', H: '#4a4a6a', s: '#f0c09a', e: O, c: '#4a7ac8', C: '#3a5ea0', b: '#f2e6d0', p: '#4a7ac8', f: '#2a2a3a' },
  pip: { o: O, h: '#e0a040', H: '#ffd070', s: '#f4c59c', e: O, c: '#d0c040', C: '#a89a30', b: '#6e4524', p: '#6e4524', f: '#3a2414' },
  hale: { o: O, h: '#7a7a88', H: '#b0b0c0', s: '#d99a6c', e: O, c: '#8a8a9a', C: '#6a6a7a', b: '#3a2a1e', p: '#3a3a48', f: '#2a2a30' },
  skel: { o: '#2a2430', h: '#e8e4d8', H: '#ffffff', s: '#e8e4d8', e: '#2a2430', c: '#3a3444', C: '#cfc8b8', b: '#8a8478', p: '#3a3444', f: '#e8e4d8' },
  rskel: { o: '#2a1010', h: '#d8c8b0', H: '#f8eee0', s: '#d8c8b0', e: '#ff3020', c: '#4a2020', C: '#b8a890', b: '#7a3a2a', p: '#4a2020', f: '#d8c8b0' },
  imp: { o: '#2a0808', h: '#5a1010', H: '#8a2020', s: '#d8402a', e: '#ffe040', c: '#2a1a2a', C: '#1a101a', b: '#ff8a2a', p: '#2a1a2a', f: '#5a1010' },
  warden: { o: '#1a1820', h: '#7a7a90', H: '#a8a8c0', s: '#e8e4d8', e: '#40e0ff', c: '#6a6a80', C: '#4a4a60', b: '#b08a3a', p: '#4a4a60', f: '#e8e4d8' },
  king: { o: '#0a0610', h: '#1a1024', H: '#3a2850', s: '#5a3a7a', e: '#ff40ff', c: '#2a1a3a', C: '#1a0e26', b: '#d4a93a', p: '#2a1a3a', f: '#1a1024' },
};

// ---------- monsters ----------
const SLIME = [
  '................', '................', '................', '................', '................',
  '......oooo......',
  '....ooGGggoo....',
  '...oGGgggggdo...',
  '..oGgggggggddo..',
  '..ogwkgggwkgdo..',
  '.oggwkgggwkggdo.',
  '.ogggggggggggdo.',
  '.oddgggggggdddo.',
  '..ooddddddddoo..',
  '....oooooooo....',
  '................',
];
const BAT1 = [
  '................', '................',
  'o..............o',
  'oo............oo',
  'owo..........owo',
  'owwo..o..o..owwo',
  '.owwo.obbo.owwo.',
  '..owwobbbbowwo..',
  '...owbebbebwo...',
  '....obbbbbbo....',
  '.....obbbbo.....',
  '......o..o......',
  '................', '................', '................', '................',
];
const BAT2 = [
  '................', '................', '................', '................', '................',
  '......o..o......',
  '......obbo......',
  '....oobbbboo....',
  '..oowbebbebwoo..',
  '.owwwobbbbowwwo.',
  'owwwo.obbo.owwwo',
  'owwo..o..o..owwo',
  'oo............oo',
  'o..............o',
  '................', '................',
];
const WOLF1 = [
  '................', '................', '................', '................',
  '..........o.o...',
  '.........ogogo..',
  '........oggggo..',
  'o......ogggegoo.',
  'go....ogggggggko',
  '.goooogggggGGoo.',
  '..ogggggggggo...',
  '..oggggggggggo..',
  '..oGgggggggGgo..',
  '..ogo.ogo.ogo...',
  '..oo..oo..oo....',
  '................',
];
const WOLF2 = WOLF1.slice(0, 13).concat(['...ogoogo.ogo...', '...oo.oo..oo....', '................']);

function monsterSet(frames, pal, scale = 1, sideways = false) {
  let imgs = frames.map((f) => tpl(f, pal));
  if (scale > 1) imgs = imgs.map((i) => scaleUp(i, scale));
  const set = { frames: imgs, flash: imgs.map((i) => tint(i, '#fff')) };
  if (sideways) {
    set.left = imgs.map(flipH);
    set.leftFlash = set.left.map((i) => tint(i, '#fff'));
  }
  return set;
}

// ---------- items & icons ----------
const ICONS = {
  coin: [['..oooo..', '.oyYYyo.', 'oyYyyyyo', 'oyYyyyyo', 'oyyyyyyo', 'oyyyyyyo', '.oyyyyo.', '..oooo..'], { o: '#7a4a00', y: '#f5c542', Y: '#fff1a6' }],
  heart: [['.oo.oo.', 'oRrorro', 'orrrrro', 'orrrrro', '.orrro.', '..oro..', '...o...'], { o: '#5a0f1a', r: '#e8384f', R: '#ffb0ba' }],
  potion: [['...oo...', '..oWWo..', '...oo...', '..o..o..', '.oWrrRo.', '.orrrro.', '.orrrro.', '..oooo..'], { o: '#2a1020', W: '#e8e0d0', r: '#e03a4a', R: '#ffb0b8' }],
  ether: [['...oo...', '..oWWo..', '...oo...', '..o..o..', '.oWbbBo.', '.obbbbo.', '.obbbbo.', '..oooo..'], { o: '#101a2a', W: '#e8e0d0', b: '#3a7ae0', B: '#b0d8ff' }],
  key: [['.ooo......', 'oyYyoooooo', 'oy.yyyyyyo', 'oyyyooyoyo', '.ooo..o.o.'], { o: '#5a3a00', y: '#e8c050', Y: '#fff0a0' }],
  shard: [['...oo...', '..oywo..', '..oyyo..', '.oyyrro.', '.oyrrro.', '.orrrRo.', '..orRo..', '..orro..', '...oo...'], { o: '#5a1a00', y: '#ffd36b', w: '#ffffff', r: '#ff6a1a', R: '#c8321e' }],
  locket: [['...oo...', '..o..o..', '...oo...', '..oyyo..', '.oyrryo.', '.oyrryo.', '..oyyo..', '...oo...'], { o: '#5a3a10', y: '#e8c050', r: '#e84060' }],
  crystal: [['...o...', '..oRo..', '.oRrro.', 'orrrrro', '.orrro.', '..oro..', '...o...'], { o: '#5a0f1a', r: '#ff4a6a', R: '#ffd0d8' }],
  crown: [[
    '.o.....oo.....o.',
    'oyo...oyyo...oyo',
    'oyyo.oyrryo.oyyo',
    'oyYyooyyyyooyYyo',
    'oyyyyyyyyyyyyyyo',
    'oyrryyyrryyyrryo',
    'oyyyyyyyyyyyyyyo',
    'oYYYYYYYYYYYYYYo',
    '.oooooooooooooo.',
  ], { o: '#5a3a00', y: '#f0b830', Y: '#ffe890', r: '#ff5a1a' }],
};
const SWORD = ['..o..', '.oWo.', '.oWo.', '.oWo.', '.oWo.', '.oWo.', '.oWo.', '.oWo.', 'ooyoo', 'oyyyo', '..b..', '..b..'];
const SWORD_COLORS = ['#c8b8a0', '#e8eef8', '#ffb050'];

export const SPR = {};

export function buildSprites() {
  SPR.player = humanSet(PALS.player);
  for (const k of ['bram', 'elder', 'tilda', 'oswin', 'mira', 'pip', 'hale']) {
    const ex = k === 'bram' ? [['beard', '#2a1a10']] : k === 'elder' ? [['beard', '#ffffff']] : k === 'hale' ? [['helmet', '#4a4a58']] : null;
    SPR[k] = humanSet(PALS[k], ex);
  }
  SPR.skel = humanSet(PALS.skel);
  SPR.rskel = humanSet(PALS.rskel);
  SPR.imp = humanSet(PALS.imp, [['horns', '#f2e6d0']]);
  SPR.warden = humanSet(PALS.warden, [['helmet', '#b08a3a']], 2);
  SPR.king = humanSet(PALS.king, [['crown', '#8a7020']], 2);

  SPR.slime = monsterSet([SLIME], { o: '#14381c', g: '#4cc04c', G: '#a8f07a', d: '#2e8a3a', w: '#ffffff', k: '#14381c' });
  SPR.bslime = monsterSet([SLIME], { o: '#142038', g: '#4a8ae0', G: '#a8d0ff', d: '#2e5aa8', w: '#ffffff', k: '#142038' });
  SPR.moss = monsterSet([SLIME], { o: '#1a2a10', g: '#6a9a3a', G: '#c0e080', d: '#4a6a2a', w: '#ffe060', k: '#3a1a00' }, 3);
  SPR.bat = monsterSet([BAT1, BAT2], { o: '#1a0e24', w: '#5a3a8a', b: '#7a5aa8', e: '#ff4040' });
  SPR.wolf = monsterSet([WOLF1, WOLF2], { o: '#1e1e26', g: '#8a8a98', G: '#c8c8d8', e: '#ffd040', k: '#1e1e26' }, 1, true);
  SPR.hound = monsterSet([WOLF1, WOLF2], { o: '#1a0a06', g: '#6a3a2a', G: '#b06a40', e: '#ff6020', k: '#1a0a06' }, 1, true);

  for (const k in ICONS) SPR[k] = tpl(ICONS[k][0], ICONS[k][1]);
  SPR.crownBig = scaleUp(SPR.crown, 3);
  SPR.swords = SWORD_COLORS.map((col) => {
    const up = tpl(SWORD, { o: '#1b1424', W: col, y: '#d4a93a', b: '#6e4524' });
    return { up, right: rot(up, 1), down: rot(up, 2), left: rot(up, 3) };
  });

  // shadows
  SPR.shadow = shadowSprite(10, 4);
  SPR.shadowBig = shadowSprite(30, 8);
  // projectiles
  SPR.bolt = orb(7, ['#fff6c0', '#ffb030', '#e85a10']);
  SPR.fire = orb(7, ['#ffe080', '#ff6a20', '#a8200a']);
  SPR.slimeball = orb(6, ['#d8ffb0', '#6ad04a', '#2e7a2a']);
  SPR.orb = orb(8, ['#ffd0ff', '#c050ff', '#5a1a8a']);
  SPR.bone = tpl(['.o...o.', 'owo.owo', '.owwwo.', '..owo..', '.owwwo.', 'owo.owo', '.o...o.'], { o: '#2a2430', w: '#f0ece0' });
  SPR.boneR = rot(SPR.bone, 1);
  SPR.canopy = [canopy(['#1d4a24', '#2e7a36', '#3d9a45', '#5cbc5a', '#245f2b']), canopy(['#13321a', '#235e2c', '#2f7a36', '#47984a', '#1b4a22'])];
}

function shadowSprite(w, h) {
  const c = mk(w, h), g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.28)';
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5 - cx) / (w / 2), dy = (y + 0.5 - cy) / (h / 2);
    if (dx * dx + dy * dy <= 1) g.fillRect(x, y, 1, 1);
  }
  return c;
}
function orb(d, cols) {
  const c = mk(d, d), g = c.getContext('2d'), r = d / 2;
  for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
    const dd = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
    if (dd > 1) continue;
    g.fillStyle = dd < 0.4 ? cols[0] : dd < 0.75 ? cols[1] : cols[2];
    g.fillRect(x, y, 1, 1);
  }
  return c;
}
function canopy(cols) {
  const [out, base, mid, hi, sh] = cols;
  const w = 20, h = 18, c = mk(w, h), g = c.getContext('2d');
  const cx = 10, cy = 9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = hash2(x, y, 99) * 0.18;
    const d = Math.hypot((x + 0.5 - cx) / 10, (y + 0.5 - cy) / 9) + n * 0.5;
    if (d > 1.02) continue;
    let col = base;
    if (d > 0.9) col = out;
    else {
      const lx = (x - cx) / 10, ly = (y - cy) / 9;
      const light = -lx * 0.6 - ly * 0.8 + hash2(x, y, 7) * 0.5;
      if (light > 0.75) col = hi; else if (light > 0.3) col = mid; else if (light < -0.5) col = sh;
    }
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  return c;
}

// ---------- tiles ----------
export const T = {
  GRASS: 0, FLOWERS: 1, PATH: 2, WATER: 3, SAND: 4, TREE: 5, BUSH: 6, ROCK: 7, WALL: 8, ROOF: 9, ROOF2: 10,
  DOOR: 11, WINDOW: 12, FENCE: 13, BRIDGEH: 14, CFLOOR: 15, CWALL: 16, STAIRS: 17, RFLOOR: 18, RWALL: 19, LAVA: 20,
  GATE: 21, PILLAR: 22, WELL: 23, DGRASS: 24, MUSH: 25, BONES: 26, LOCK: 27, HOLE: 28, TORCH: 29, TGRASS: 30,
  GRAVE: 31, ANVIL: 32, CARPET: 33, BRIDGEV: 34, STUMP: 35, CWALLF: 36, RWALLF: 37,
};
export const TILE_COUNT = 38;

function speck(g, seed, cols, dens) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (hash2(x, y, seed) < dens) P(g, x, y, cols[Math.floor(hash2(y, x, seed + 1) * cols.length)]);
  }
}
function blob(g, cx, cy, rx, ry, cols, seed) {
  const [out, base, hi, sh] = cols;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) + hash2(x, y, seed) * 0.08;
    if (d > 1) continue;
    let col = base;
    if (d > 0.82) col = out;
    else {
      const l = -(x - cx) / rx * 0.6 - (y - cy) / ry * 0.8;
      if (l > 0.45) col = hi; else if (l < -0.45) col = sh;
    }
    P(g, x, y, col);
  }
}

const PAINT = {
  [T.GRASS](g, v) {
    R(g, 0, 0, 16, 16, '#4a9c3b');
    speck(g, 10 + v, ['#3f8a33', '#58ad46'], 0.2);
    for (let k = 0; k < 3; k++) {
      const x = Math.floor(hash2(k, v, 3) * 14) + 1, y = Math.floor(hash2(v, k, 4) * 13) + 2;
      P(g, x, y, '#357a2c'); P(g, x, y - 1, '#6cc052');
    }
  },
  [T.FLOWERS](g, v) {
    PAINT[T.GRASS](g, v);
    const cols = ['#f4e04d', '#ff8ab0', '#ffffff', '#b08aff'];
    for (let k = 0; k < 2; k++) {
      const x = 3 + Math.floor(hash2(k, v, 5) * 10), y = 3 + Math.floor(hash2(v, k, 6) * 10);
      const c = cols[Math.floor(hash2(k, v, 8) * cols.length)];
      P(g, x - 1, y, c); P(g, x + 1, y, c); P(g, x, y - 1, c); P(g, x, y + 1, c); P(g, x, y, '#f2a020');
    }
  },
  [T.TGRASS](g, v) {
    PAINT[T.GRASS](g, v);
    for (let k = 0; k < 3; k++) {
      const x = 2 + Math.floor(hash2(k, v, 9) * 11), y = 5 + Math.floor(hash2(v, k, 2) * 9);
      P(g, x, y, '#2f6f28'); P(g, x - 1, y - 1, '#3f8a33'); P(g, x + 1, y - 1, '#3f8a33'); P(g, x - 1, y - 2, '#6cc052'); P(g, x + 1, y - 2, '#6cc052'); P(g, x, y - 2, '#58ad46'); P(g, x, y - 3, '#6cc052');
    }
  },
  [T.DGRASS](g, v) {
    R(g, 0, 0, 16, 16, '#2f6b34');
    speck(g, 30 + v, ['#285e2d', '#3a7a3c', '#264f28'], 0.25);
    for (let k = 0; k < 2; k++) {
      const x = Math.floor(hash2(k, v, 31) * 15), y = Math.floor(hash2(v, k, 32) * 15);
      P(g, x, y, hash2(x, y, 1) > 0.5 ? '#6a5a2a' : '#4a7a2a');
    }
  },
  [T.PATH](g, v) {
    R(g, 0, 0, 16, 16, '#c49a62');
    speck(g, 50 + v, ['#b0864f', '#d6b07a'], 0.25);
    for (let k = 0; k < 2; k++) {
      const x = Math.floor(hash2(k, v, 51) * 14) + 1, y = Math.floor(hash2(v, k, 52) * 14) + 1;
      P(g, x, y, '#8a6a48'); P(g, x + 1, y, '#a07a52');
    }
  },
  [T.SAND](g, v) { R(g, 0, 0, 16, 16, '#e0c886'); speck(g, 60 + v, ['#d0b874', '#eedb9c'], 0.25); },
  [T.WATER](g, v) {
    R(g, 0, 0, 16, 16, '#2f6fc0');
    speck(g, 70 + v, ['#2a64b0', '#3a7dd0'], 0.18);
    const y = 3 + Math.floor(hash2(v, 1, 71) * 9), x = Math.floor(hash2(v, 2, 72) * 8);
    R(g, x, y, 4, 1, '#5a9ae8');
  },
  [T.LAVA](g, v) {
    R(g, 0, 0, 16, 16, '#d8401a');
    speck(g, 80 + v, ['#ff7a2a', '#b8301a', '#e85a1a'], 0.3);
    const x = Math.floor(hash2(v, 3, 81) * 12), y = Math.floor(hash2(v, 4, 82) * 12);
    R(g, x, y, 3, 1, '#ffb040');
  },
  [T.BRIDGEH](g) {
    for (let x = 0; x < 16; x++) R(g, x, 0, 1, 16, x % 4 === 3 ? '#5a3a1e' : x % 8 < 4 ? '#9a6a3a' : '#8a5a2e');
    R(g, 0, 0, 16, 2, '#6a4424'); R(g, 0, 14, 16, 2, '#6a4424'); R(g, 0, 2, 16, 1, '#3a2412');
  },
  [T.BRIDGEV](g) {
    for (let y = 0; y < 16; y++) R(g, 0, y, 16, 1, y % 4 === 3 ? '#5a3a1e' : y % 8 < 4 ? '#9a6a3a' : '#8a5a2e');
    R(g, 0, 0, 2, 16, '#6a4424'); R(g, 14, 0, 2, 16, '#6a4424');
  },
  [T.TREE](g) {
    R(g, 6, 5, 4, 10, '#6b4426'); R(g, 6, 5, 1, 10, '#4a2e18'); R(g, 9, 5, 1, 10, '#8a5a34');
    R(g, 5, 14, 6, 1, '#4a2e18'); R(g, 4, 15, 8, 1, 'rgba(0,0,0,0.25)');
  },
  [T.STUMP](g) {
    R(g, 4, 8, 8, 6, '#6b4426'); R(g, 4, 7, 8, 2, '#b08a5a'); R(g, 6, 7, 4, 1, '#8a6a40'); R(g, 3, 14, 10, 1, 'rgba(0,0,0,0.25)');
  },
  [T.BUSH](g, v) {
    R(g, 3, 13, 10, 2, 'rgba(0,0,0,0.22)');
    blob(g, 8, 9, 6.8, 5.8, ['#1d4a24', '#3d9a45', '#6cc052', '#2e7a36'], 200 + v);
    P(g, 6, 8, '#e84a5a'); P(g, 10, 10, '#e84a5a');
  },
  [T.ROCK](g, v) {
    R(g, 2, 13, 12, 2, 'rgba(0,0,0,0.25)');
    blob(g, 8, 9, 6.5, 5.5, ['#3a3a44', '#8a8a95', '#b8b8c4', '#6c6c78'], 300 + v);
    P(g, 9, 9, '#5a5a66'); P(g, 10, 10, '#5a5a66');
  },
  [T.WALL](g) {
    for (let y = 0; y < 16; y++) R(g, 0, y, 16, 1, y % 4 === 3 ? '#5a361c' : y % 8 < 4 ? '#a0683a' : '#8b5a33');
    R(g, 0, 0, 1, 16, '#5a361c'); R(g, 15, 0, 1, 16, '#5a361c');
  },
  [T.WINDOW](g) {
    PAINT[T.WALL](g);
    R(g, 3, 3, 10, 9, '#5a361c'); R(g, 4, 4, 8, 7, '#9ad0f0'); R(g, 4, 4, 3, 2, '#d8f0ff');
    R(g, 7, 4, 2, 7, '#5a361c'); R(g, 4, 7, 8, 1, '#5a361c'); R(g, 2, 12, 12, 1, '#c89a5a');
  },
  [T.DOOR](g) {
    PAINT[T.WALL](g);
    R(g, 3, 2, 10, 14, '#3a2010'); R(g, 4, 3, 8, 13, '#6a4020');
    for (let x = 5; x < 12; x += 3) R(g, x, 3, 1, 13, '#4a2a12');
    P(g, 10, 9, '#e8c050'); R(g, 4, 3, 8, 1, '#8a5a30');
  },
  [T.ROOF](g) {
    R(g, 0, 0, 16, 16, '#b5403a');
    for (let y = 0; y < 16; y += 4) { R(g, 0, y + 3, 16, 1, '#8a2e2a'); for (let x = (y / 4) % 2 ? 2 : 0; x < 16; x += 4) R(g, x, y, 1, 3, '#9a3430'); R(g, 0, y, 16, 1, '#d05a48'); }
  },
  [T.ROOF2](g) {
    R(g, 0, 0, 16, 16, '#3f5fa8');
    for (let y = 0; y < 16; y += 4) { R(g, 0, y + 3, 16, 1, '#2e467e'); for (let x = (y / 4) % 2 ? 2 : 0; x < 16; x += 4) R(g, x, y, 1, 3, '#34508e'); R(g, 0, y, 16, 1, '#5a7ac8'); }
  },
  [T.FENCE](g) {
    R(g, 0, 6, 16, 2, '#a87a4a'); R(g, 0, 10, 16, 2, '#a87a4a'); R(g, 0, 8, 16, 1, '#5a3a1e'); R(g, 0, 12, 16, 1, '#5a3a1e');
    for (const x of [2, 12]) { R(g, x, 3, 3, 11, '#c08a52'); R(g, x + 2, 3, 1, 11, '#5a3a1e'); R(g, x, 3, 3, 1, '#e0b070'); }
  },
  [T.CFLOOR](g, v) {
    R(g, 0, 0, 16, 16, '#4a4256');
    speck(g, 90 + v, ['#403a4c', '#56506a'], 0.22);
    if (v % 2) { R(g, 3, 5, 4, 1, '#363044'); R(g, 7, 6, 3, 1, '#363044'); }
  },
  [T.CWALL](g, v) { R(g, 0, 0, 16, 16, '#241e2c'); speck(g, 95 + v, ['#2e2838', '#1c1724'], 0.25); },
  [T.CWALLF](g, v) { brickFace(g, v, ['#5b5168', '#3a3346', '#7a7088', '#2a2433']); },
  [T.TORCH](g, v) {
    brickFace(g, v, ['#5b5168', '#3a3346', '#7a7088', '#2a2433']);
    R(g, 7, 7, 2, 6, '#5a3a1e'); R(g, 6, 6, 4, 2, '#3a2412');
  },
  [T.STAIRS](g) {
    const cols = ['#9a92b0', '#867ea0', '#726a8c', '#5e5678'];
    for (let i = 0; i < 4; i++) { R(g, 0, i * 4, 16, 4, cols[i]); R(g, 0, i * 4 + 3, 16, 1, '#3a3346'); }
    R(g, 0, 0, 1, 16, '#3a3346'); R(g, 15, 0, 1, 16, '#3a3346');
  },
  [T.RFLOOR](g, v) {
    R(g, 0, 0, 16, 16, '#5a4644');
    speck(g, 110 + v, ['#66504c', '#4e3c3a'], 0.2);
    R(g, 0, 7, 16, 1, '#463432'); R(g, (v % 2) * 8 + 3, 0, 1, 7, '#463432'); R(g, (v % 2) * 8 + 7, 8, 1, 8, '#463432');
    if (v === 3) P(g, 11, 12, '#b0502a');
  },
  [T.RWALL](g, v) { R(g, 0, 0, 16, 16, '#2a1e1c'); speck(g, 120 + v, ['#3a2a26', '#221816'], 0.25); },
  [T.RWALLF](g, v) { brickFace(g, v, ['#7a5e56', '#4a3632', '#9a7a6e', '#3a2824']); },
  [T.GATE](g) {
    PAINT[T.PATH](g, 0);
    for (const x of [1, 5, 9, 13]) { R(g, x, 0, 2, 16, '#4a4a58'); R(g, x, 0, 1, 16, '#8a8a9a'); }
    R(g, 0, 3, 16, 2, '#3a3a46'); R(g, 0, 11, 16, 2, '#3a3a46'); R(g, 7, 6, 2, 4, '#d4a93a');
  },
  [T.PILLAR](g) {
    R(g, 3, 14, 11, 2, 'rgba(0,0,0,0.3)');
    R(g, 4, 2, 8, 13, '#8a7a70'); R(g, 4, 2, 2, 13, '#aa9a90'); R(g, 10, 2, 2, 13, '#5a4a44');
    R(g, 3, 0, 10, 3, '#b0a098'); R(g, 3, 13, 10, 3, '#6a5a54'); R(g, 3, 2, 10, 1, '#5a4a44');
  },
  [T.WELL](g) {
    R(g, 1, 13, 14, 3, 'rgba(0,0,0,0.25)');
    blob(g, 8, 9, 7, 6, ['#3a3a44', '#8a8a95', '#b8b8c4', '#6c6c78'], 400);
    blob(g, 8, 9, 4, 3, ['#1a2a4a', '#2f6fc0', '#5a9ae8', '#244f90'], 401);
  },
  [T.MUSH](g) {
    for (const [x, y] of [[5, 9], [10, 12]]) {
      R(g, x - 1, y, 2, 3, '#f2e6d0'); R(g, x - 3, y - 2, 6, 2, '#d83a3a'); R(g, x - 2, y - 3, 4, 1, '#d83a3a'); P(g, x - 1, y - 2, '#ffffff'); P(g, x + 1, y - 3, '#ffffff');
    }
  },
  [T.BONES](g) {
    R(g, 3, 10, 7, 2, '#d8d0c0'); P(g, 2, 9, '#d8d0c0'); P(g, 2, 12, '#d8d0c0'); P(g, 10, 9, '#d8d0c0'); P(g, 10, 12, '#d8d0c0');
    R(g, 9, 3, 5, 4, '#e8e0d0'); R(g, 10, 7, 3, 1, '#e8e0d0'); P(g, 10, 4, '#2a2430'); P(g, 12, 4, '#2a2430');
  },
  [T.LOCK](g) {
    R(g, 0, 0, 16, 16, '#4a4a5a'); R(g, 1, 1, 14, 15, '#6a6a7a');
    for (let x = 3; x < 16; x += 4) R(g, x, 1, 1, 15, '#4a4a5a');
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) P(g, x, y, '#a8a8b8');
    R(g, 5, 6, 6, 6, '#d4a93a'); R(g, 7, 7, 2, 2, '#1a1a1a'); R(g, 7, 9, 2, 2, '#1a1a1a');
  },
  [T.HOLE](g) {
    blob(g, 8, 9, 7.6, 7, ['#2a2a34', '#7a7a88', '#a8a8b8', '#5a5a66'], 500);
    for (let y = 6; y < 16; y++) for (let x = 4; x < 12; x++) if (Math.hypot(x + 0.5 - 8, (y + 0.5 - 12) * 0.9) < 4.6) P(g, x, y, '#08060c');
  },
  [T.GRAVE](g) {
    R(g, 3, 14, 10, 2, 'rgba(0,0,0,0.25)');
    R(g, 4, 4, 8, 11, '#8a8a98'); R(g, 5, 3, 6, 1, '#8a8a98'); R(g, 4, 4, 2, 11, '#a8a8b8'); R(g, 7, 6, 2, 6, '#5a5a66'); R(g, 6, 8, 4, 1, '#5a5a66');
  },
  [T.ANVIL](g) {
    R(g, 2, 13, 12, 2, 'rgba(0,0,0,0.3)');
    R(g, 2, 6, 12, 3, '#4a4a58'); R(g, 0, 6, 3, 2, '#4a4a58'); R(g, 5, 9, 6, 2, '#3a3a46'); R(g, 3, 11, 10, 3, '#4a4a58'); R(g, 2, 6, 12, 1, '#8a8a9a');
  },
  [T.CARPET](g) {
    R(g, 0, 0, 16, 16, '#8a1a2a'); speck(g, 130, ['#7a1424', '#9a2232'], 0.2);
    R(g, 0, 0, 2, 16, '#d4a93a'); R(g, 14, 0, 2, 16, '#d4a93a'); R(g, 2, 0, 1, 16, '#5a1018'); R(g, 13, 0, 1, 16, '#5a1018');
  },
};

function brickFace(g, v, [base, mortar, hi, shadow]) {
  R(g, 0, 0, 16, 16, base);
  for (let y = 0; y < 16; y += 4) {
    R(g, 0, y + 3, 16, 1, mortar);
    const off = (y / 4) % 2 ? 4 : 0;
    for (let x = off; x < 16; x += 8) R(g, x, y, 1, 3, mortar);
  }
  R(g, 0, 0, 16, 1, hi); R(g, 0, 15, 16, 1, shadow);
  if (v % 3 === 0) P(g, 5, 6, shadow);
}

export const OBJ = new Set([T.TREE, T.BUSH, T.ROCK, T.FENCE, T.PILLAR, T.WELL, T.MUSH, T.BONES, T.GRAVE, T.ANVIL, T.STUMP, T.HOLE]);
const VARIANTS = { [T.GRASS]: 4, [T.FLOWERS]: 4, [T.TGRASS]: 3, [T.DGRASS]: 4, [T.PATH]: 4, [T.SAND]: 3, [T.WATER]: 4, [T.LAVA]: 4, [T.CFLOOR]: 4, [T.CWALL]: 3, [T.CWALLF]: 3, [T.RFLOOR]: 4, [T.RWALL]: 3, [T.RWALLF]: 3, [T.BUSH]: 2, [T.ROCK]: 2, [T.TORCH]: 1 };

export const TILES = [];
export const ANIM = { water: [], lava: [], flame: [] };

export function buildTiles() {
  for (let id = 0; id < TILE_COUNT; id++) {
    const n = VARIANTS[id] || 1;
    TILES[id] = [];
    for (let v = 0; v < n; v++) {
      const c = mk(16, 16), g = c.getContext('2d');
      if (PAINT[id]) PAINT[id](g, v);
      TILES[id].push(c);
    }
  }
  // animated sparkles drawn over still water and lava
  for (let f = 0; f < 4; f++) {
    const w = mk(16, 16), wg = w.getContext('2d');
    const x = (f * 4 + 2) % 14, y = (f * 5 + 4) % 13;
    R(wg, x, y, 3, 1, '#a8d4ff'); R(wg, (x + 7) % 13, (y + 6) % 14, 2, 1, '#7ab4f4');
    ANIM.water.push(w);
    const l = mk(16, 16), lg = l.getContext('2d');
    const bx = (f * 5 + 3) % 12, by = (f * 3 + 6) % 12;
    R(lg, bx, by, 2, 2, '#ffd060'); P(lg, bx + 6, (by + 5) % 14, '#ffe890'); R(lg, (bx + 9) % 14, (by + 2) % 14, 2, 1, '#ff9a30');
    ANIM.lava.push(l);
    const fl = mk(6, 8), fg = fl.getContext('2d');
    const sway = [0, 1, 0, -1][f];
    R(fg, 1, 3, 4, 5, '#ff6a1a'); R(fg, 2 + sway, 1, 2, 3, '#ffa030'); R(fg, 2, 4, 2, 3, '#ffe080'); P(fg, 2 + sway, 0, '#ffd060');
    ANIM.flame.push(fl);
  }
}
