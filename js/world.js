// World maps. Each map is built from code with a fixed seed, so the world is the same every visit.
import { T } from './gfx.js';
import { mulberry32, fbm } from './rng.js';

export const SOLID = new Set([
  T.TREE, T.BUSH, T.ROCK, T.WALL, T.ROOF, T.ROOF2, T.DOOR, T.WINDOW, T.FENCE, T.CWALL, T.CWALLF, T.RWALL, T.RWALLF,
  T.PILLAR, T.WELL, T.LOCK, T.TORCH, T.GRAVE, T.ANVIL, T.STUMP,
]);

class B {
  constructor(w, h, fill) { this.w = w; this.h = h; this.t = new Uint8Array(w * h).fill(fill); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.in(x, y) ? this.t[y * this.w + x] : -1; }
  set(x, y, v) { if (this.in(x, y)) this.t[y * this.w + x] = v; }
  rect(x, y, w, h, v) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, v); }
  outline(x, y, w, h, v) {
    for (let i = x; i < x + w; i++) { this.set(i, y, v); this.set(i, y + h - 1, v); }
    for (let j = y; j < y + h; j++) { this.set(x, j, v); this.set(x + w - 1, j, v); }
  }
  circle(cx, cy, r, v) {
    for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++)
      if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) this.set(i, j, v);
  }
  ellipse(cx, cy, rx, ry, v) {
    for (let j = Math.floor(cy - ry); j <= cy + ry; j++) for (let i = Math.floor(cx - rx); i <= cx + rx; i++)
      if (((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1) this.set(i, j, v);
  }
}

// Carve a winding trail through a list of points.
function carve(b, pts, rad, floor, r, opt = {}) {
  for (let k = 0; k < pts.length - 1; k++) {
    let [x, y] = pts[k];
    const [tx, ty] = pts[k + 1];
    let guard = 0;
    while ((x !== tx || y !== ty) && guard++ < 2000) {
      const dx = tx - x, dy = ty - y;
      let horiz = Math.abs(dx) > Math.abs(dy) ? r() < 0.8 : r() < 0.2;
      if (dx === 0) horiz = false;
      if (dy === 0) horiz = true;
      if (r() < 0.15) {
        // small sideways wiggle
        if (horiz && Math.abs(dx) > 2) y += r() < 0.5 ? -1 : 1;
        else if (!horiz && Math.abs(dy) > 2) x += r() < 0.5 ? -1 : 1;
      }
      if (horiz) x += Math.sign(dx); else y += Math.sign(dy);
      brush(b, x, y, rad, floor, horiz, opt);
    }
    brush(b, x, y, rad, floor, true, opt);
  }
}
function brush(b, x, y, rad, floor, horiz, opt) {
  for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
    const cx = x + i, cy = y + j;
    if (cx < 1 || cy < 1 || cx >= b.w - 1 || cy >= b.h - 1) {
      if (!opt.edges) continue;
    }
    const t = b.get(cx, cy);
    if (t === T.HOLE || t === -1) continue;
    if (t === T.WATER || t === T.LAVA || t === T.BRIDGEH || t === T.BRIDGEV) {
      if (opt.bridge) b.set(cx, cy, horiz ? T.BRIDGEH : T.BRIDGEV);
      continue;
    }
    b.set(cx, cy, floor);
  }
  if (opt.center) {
    const t = b.get(x, y);
    if (t !== T.BRIDGEH && t !== T.BRIDGEV && t !== T.HOLE) b.set(x, y, opt.center);
  }
}

function faces(b, wall, face, extraBelowWalls = []) {
  const walls = new Set([wall, face, T.TORCH, ...extraBelowWalls]);
  for (let y = 0; y < b.h - 1; y++) for (let x = 0; x < b.w; x++) {
    if (b.get(x, y) === wall && !walls.has(b.get(x, y + 1))) b.set(x, y, face);
  }
}

export function reachable(b, sx, sy, isSolid) {
  const seen = new Uint8Array(b.w * b.h), out = [], q = [[sx, sy]];
  seen[sy * b.w + sx] = 1;
  while (q.length) {
    const [x, y] = q.shift();
    out.push([x, y]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!b.in(nx, ny) || seen[ny * b.w + nx]) continue;
      if (isSolid(b.get(nx, ny))) continue;
      seen[ny * b.w + nx] = 1;
      q.push([nx, ny]);
    }
  }
  return out;
}
const walkSolid = (t) => SOLID.has(t) || t === T.WATER || t === T.LAVA || t === T.GATE || t === T.HOLE;

function placeEnemies(cells, list, r, avoid) {
  const out = [];
  const pool = cells.filter(([x, y]) => !avoid(x, y));
  for (const [kind, n] of list) {
    let placed = 0, tries = 0;
    while (placed < n && tries++ < 500 && pool.length) {
      const [x, y] = pool[Math.floor(r() * pool.length)];
      if (out.some((e) => Math.abs(e.x - x) + Math.abs(e.y - y) < 5)) continue;
      out.push({ kind, x, y });
      placed++;
    }
  }
  return out;
}

function house(b, x, y, w, roof, doorX) {
  b.rect(x, y, w, 2, roof);
  b.rect(x, y + 2, w, 2, T.WALL);
  b.set(x + 1, y + 2, T.WINDOW);
  b.set(x + w - 2, y + 2, T.WINDOW);
  b.set(doorX, y + 3, T.DOOR);
}

// ---------------- Emberwick Village ----------------
function genVillage(flags) {
  const W = 52, H = 40, b = new B(W, H, T.GRASS), r = mulberry32(11);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = r();
    if (v < 0.05) b.set(x, y, T.FLOWERS); else if (v < 0.09) b.set(x, y, T.TGRASS);
  }
  b.rect(0, 0, W, 2, T.TREE); b.rect(0, H - 3, W, 3, T.TREE); b.rect(0, 0, 2, H, T.TREE); b.rect(46, 0, 6, H, T.TREE);
  b.rect(42, 0, 1, H, T.SAND); b.rect(45, 0, 1, H, T.SAND); b.rect(43, 0, 2, H, T.WATER);
  // roads
  b.rect(2, 19, 41, 2, T.PATH); b.rect(43, 19, 2, 2, T.BRIDGEH); b.rect(45, 19, 7, 2, T.PATH);
  b.rect(45, 16, 4, 7, T.PATH);
  b.rect(49, 19, 1, 2, T.GATE);
  b.rect(25, 0, 2, 35, T.PATH);
  b.rect(21, 15, 10, 10, T.PATH);
  b.rect(6, 33, 33, 2, T.PATH);
  // buildings
  house(b, 7, 10, 5, T.ROOF2, 9); b.rect(9, 14, 1, 5, T.PATH);
  house(b, 14, 9, 5, T.ROOF, 16); b.rect(16, 13, 1, 6, T.PATH);
  house(b, 33, 10, 5, T.ROOF, 35); b.rect(35, 14, 1, 5, T.PATH);
  house(b, 7, 25, 6, T.ROOF, 9); b.rect(9, 29, 1, 4, T.PATH);
  house(b, 15, 26, 5, T.ROOF2, 17); b.rect(17, 30, 1, 3, T.PATH);
  house(b, 32, 25, 6, T.ROOF, 34); b.rect(34, 29, 1, 4, T.PATH);
  b.set(11, 30, T.ANVIL);
  b.set(28, 17, T.WELL);
  // garden + graveyard
  b.rect(37, 4, 5, 1, T.FENCE); b.rect(37, 8, 5, 1, T.FENCE); b.rect(37, 5, 5, 3, T.FLOWERS);
  for (const [x, y] of [[4, 4], [6, 4], [4, 6], [6, 6]]) b.set(x, y, T.GRAVE);

  const reserved = [[11, 15], [12, 31], [37, 15], [36, 30], [19, 23], [29, 23], [47, 17], [27, 3], [42, 17], [34, 14], [33, 29], [8, 29], [24, 24], [34, 30]];
  const open = new Set([T.GRASS, T.FLOWERS, T.TGRASS]);
  const clear3 = (x, y) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!open.has(b.get(x + i, y + j))) return false;
    return !reserved.some(([a, c]) => Math.abs(a - x) < 3 && Math.abs(c - y) < 3);
  };
  for (let k = 0; k < 60; k++) {
    const x = 3 + Math.floor(r() * 38), y = 3 + Math.floor(r() * 33);
    if (clear3(x, y)) b.set(x, y, k % 4 === 0 ? T.BUSH : k % 9 === 0 ? T.STUMP : T.TREE);
  }

  return {
    id: 'village', name: 'Emberwick Village', w: W, h: H, tiles: b.t, ground: T.GRASS, canopy: 0, music: 'village', dark: false, ambient: 'petals',
    warps: [
      { x: 25, y: 0, w: 2, h: 1, to: 'forest', from: 'village', need: 'hasSword' },
      { x: 51, y: 19, w: 1, h: 2, to: 'ruins', from: 'village' },
    ],
    spawns: { forest: [25, 2], ruins: [48, 19], start: [24, 22], inn: [34, 30] },
    npcs: [
      { id: 'elder', x: 11, y: 15 }, { id: 'bram', x: 12, y: 31 }, { id: 'tilda', x: 37, y: 15 }, { id: 'oswin', x: 36, y: 30 },
      { id: 'mira', x: 19, y: 23, wander: 2 }, { id: 'pip', x: 29, y: 23, wander: 3 }, { id: 'hale', x: 47, y: 17 },
    ],
    signs: [
      { x: 27, y: 3, text: 'North: Whisperwood Forest.' },
      { x: 42, y: 17, text: 'East: the Ashen Ruins. The gate is sealed by order of the Elder.' },
      { x: 34, y: 14, text: "Tilda's Goods. Potions, ethers and armor." },
      { x: 33, y: 29, text: 'The Sleepy Ember Inn. Rest your bones.' },
      { x: 8, y: 29, text: "Bram's Forge. Swords made right." },
    ],
    enemies: [], chests: [], items: [], boss: null, lights: [],
  };
}

// ---------------- Whisperwood Forest ----------------
function genForest(flags) {
  const W = 64, H = 56, b = new B(W, H, T.DGRASS), r = mulberry32(22);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (fbm(x / 5, y / 5, 5) > 0.5 || r() < 0.08) b.set(x, y, T.TREE);
  }
  b.rect(0, 0, W, 2, T.TREE); b.rect(0, H - 2, W, 2, T.TREE); b.rect(0, 0, 2, H, T.TREE); b.rect(W - 2, 0, 2, H, T.TREE);
  for (const [x, y, rr] of [[30, 30, 5], [50, 11, 8], [12, 10, 3], [10, 37, 6], [52, 40, 3], [32, 50, 3]]) b.circle(x, y, rr, T.DGRASS);
  carve(b, [[32, 54], [32, 47], [30, 38], [30, 30]], 1, T.DGRASS, r, { center: T.PATH });
  carve(b, [[30, 30], [40, 22], [47, 15], [50, 11]], 1, T.DGRASS, r, { center: T.PATH });
  carve(b, [[30, 30], [22, 24], [15, 16], [12, 11]], 1, T.DGRASS, r, { center: T.PATH });
  carve(b, [[30, 30], [20, 34], [13, 37]], 1, T.DGRASS, r, { center: T.PATH });
  carve(b, [[30, 30], [42, 36], [52, 40]], 1, T.DGRASS, r, { center: T.PATH });
  b.ellipse(7, 38, 3.5, 2.5, T.WATER);
  b.rect(31, 54, 2, 2, T.PATH);
  // cave mouth
  b.rect(10, 5, 5, 2, T.ROCK); b.set(11, 7, T.ROCK); b.set(13, 7, T.ROCK); b.set(12, 7, T.HOLE);
  b.rect(11, 8, 3, 2, T.DGRASS);

  const centers = [[30, 30, 4], [50, 11, 8], [10, 37, 4], [32, 50, 3], [12, 10, 2], [52, 40, 2]];
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (b.get(x, y) !== T.DGRASS) continue;
    if (centers.some(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) < cr)) continue;
    const v = r();
    if (v < 0.035) b.set(x, y, T.BUSH); else if (v < 0.06) b.set(x, y, T.MUSH); else if (v < 0.065) b.set(x, y, T.STUMP);
  }
  for (const [x, y] of [[52, 39], [14, 10], [13, 36], [34, 51]]) b.set(x, y, T.DGRASS);

  const cells = reachable(b, 32, 53, walkSolid);
  const enemies = placeEnemies(cells, [['slime', 14], ['wolf', 6]], r, (x, y) => Math.hypot(x - 32, y - 53) < 12 || Math.hypot(x - 50, y - 11) < 10);
  return {
    id: 'forest', name: 'Whisperwood Forest', w: W, h: H, tiles: b.t, ground: T.DGRASS, canopy: 1, music: 'forest', dark: false, ambient: 'fireflies',
    warps: [
      { x: 31, y: 55, w: 2, h: 1, to: 'village', from: 'forest' },
      { x: 12, y: 7, w: 1, h: 1, to: 'caves', from: 'forest' },
    ],
    spawns: { village: [32, 53], caves: [12, 9] },
    npcs: [],
    signs: [{ x: 34, y: 51, text: 'Whisperwood. Something huge stirs in the northeast clearing. A cave yawns to the northwest.' }],
    enemies,
    chests: [{ id: 'f1', x: 52, y: 39, gold: 60, potion: 1 }, { id: 'f2', x: 14, y: 10, ether: 1, gold: 20 }],
    items: [{ kind: 'locket', x: 13, y: 36, flag: 'locket' }],
    boss: { kind: 'moss', x: 50, y: 10, n: 1 },
    lights: [],
  };
}

// ---------------- Hollow Caves ----------------
function genCaves(flags) {
  const W = 56, H = 48, b = new B(W, H, T.CWALL), r = mulberry32(33);
  const rooms = [[24, 38, 10, 8], [6, 30, 12, 9], [38, 30, 12, 10], [20, 20, 16, 11], [4, 10, 12, 10], [40, 10, 12, 11], [16, 2, 24, 11]];
  for (const [x, y, w, h] of rooms) b.rect(x, y, w, h, T.CFLOOR);
  const corr = (x0, y0, x1, y1) => {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) b.rect(x, y0, 1, 2, T.CFLOOR);
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) b.rect(x1, y, 2, 1, T.CFLOOR);
  };
  b.rect(28, 31, 2, 7, T.CFLOOR);
  corr(24, 41, 12, 34);
  corr(33, 41, 44, 35);
  corr(20, 25, 10, 15);
  corr(35, 25, 46, 15);
  b.rect(28, 13, 2, 7, T.CFLOOR);
  // soften room corners
  const copy = b.t.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (copy[y * W + x] !== T.CWALL) continue;
    let n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (copy[(y + j) * W + x + i] === T.CFLOOR) n++;
    if (n >= 5 && r() < 0.6) b.set(x, y, T.CFLOOR);
  }
  // decoration
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (b.get(x, y) !== T.CFLOOR) continue;
    let inner = true;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (b.get(x + i, y + j) !== T.CFLOOR) inner = false;
    const v = r();
    if (v < 0.03) b.set(x, y, T.BONES);
    else if (inner && v < 0.05) b.set(x, y, T.ROCK);
  }
  for (const [x, y] of [[23, 23], [32, 23], [23, 28], [32, 28], [20, 5], [35, 5], [20, 10], [35, 10]]) b.set(x, y, T.PILLAR);
  for (const [x, y] of [[10, 14], [46, 12], [46, 37], [8, 32], [28, 44], [28, 6], [27, 6], [29, 6], [28, 7]]) b.set(x, y, T.CFLOOR);
  b.rect(28, 13, 2, 7, T.CFLOOR);
  b.rect(28, 46, 2, 1, T.STAIRS);
  b.rect(27, 45, 4, 1, T.CFLOOR);
  if (!flags.caveDoor) b.rect(28, 16, 2, 1, T.LOCK);
  faces(b, T.CWALL, T.CWALLF);
  const lights = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (b.get(x, y) === T.CWALLF && r() < 0.1) { b.set(x, y, T.TORCH); lights.push([x, y]); }
  }
  for (const [x, y] of [[26, 37], [31, 37], [18, 1], [37, 1]]) if (b.get(x, y) === T.CWALLF || b.get(x, y) === T.TORCH) { if (b.get(x, y) !== T.TORCH) lights.push([x, y]); b.set(x, y, T.TORCH); }

  const cells = reachable(b, 28, 44, walkSolid);
  const enemies = placeEnemies(cells, [['bat', 9], ['skeleton', 7], ['bslime', 5]], r, (x, y) => (y >= 37 && x >= 22 && x <= 35) || y < 13);
  return {
    id: 'caves', name: 'Hollow Caves', w: W, h: H, tiles: b.t, ground: T.CFLOOR, canopy: 0, music: 'cave', dark: true, ambient: 'dust',
    warps: [{ x: 28, y: 46, w: 2, h: 1, to: 'forest', from: 'caves' }],
    spawns: { forest: [28, 44] },
    npcs: [],
    signs: [],
    enemies,
    chests: [
      { id: 'c1', x: 10, y: 14, key: 1 }, { id: 'c2', x: 46, y: 12, crystal: 1 },
      { id: 'c3', x: 46, y: 37, gold: 80 }, { id: 'c4', x: 8, y: 32, potion: 2 },
    ],
    items: [],
    boss: { kind: 'warden', x: 28, y: 6, n: 2 },
    lights,
  };
}

// ---------------- Ashen Ruins ----------------
function genRuins(flags) {
  const W = 60, H = 50, b = new B(W, H, T.RFLOOR), r = mulberry32(44);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fbm(x / 7, y / 7, 9) > 0.64) b.set(x, y, T.LAVA);
  for (let k = 0; k < 16; k++) {
    const w = 4 + Math.floor(r() * 5), h = 3 + Math.floor(r() * 4);
    const x = 3 + Math.floor(r() * (W - w - 6)), y = 20 + Math.floor(r() * (H - h - 23));
    for (let i = x; i < x + w; i++) for (const j of [y, y + h - 1]) if (r() < 0.65) b.set(i, j, T.RWALL);
    for (let j = y; j < y + h; j++) for (const i of [x, x + w - 1]) if (r() < 0.65) b.set(i, j, T.RWALL);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.get(x, y) === T.RFLOOR && r() < 0.012) b.set(x, y, T.PILLAR);
  b.rect(0, 0, W, 2, T.RWALL); b.rect(0, H - 2, W, 2, T.RWALL); b.rect(0, 0, 2, H, T.RWALL); b.rect(W - 2, 0, 2, H, T.RWALL);
  // temple of the Hollow King
  b.rect(14, 2, 32, 18, T.RFLOOR);
  b.outline(16, 2, 28, 16, T.RWALL);
  b.rect(29, 17, 2, 1, T.RFLOOR);
  b.rect(29, 4, 2, 13, T.CARPET);
  for (const x of [20, 39]) for (const y of [5, 9, 13]) b.set(x, y, T.PILLAR);
  for (const x of [24, 35]) b.set(x, 5, T.PILLAR);
  carve(b, [[0, 24], [10, 26], [20, 30], [30, 26], [30, 18]], 1, T.RFLOOR, r, { bridge: true });
  carve(b, [[10, 26], [8, 12]], 1, T.RFLOOR, r, { bridge: true });
  carve(b, [[30, 26], [44, 34], [52, 40]], 1, T.RFLOOR, r, { bridge: true });
  b.rect(0, 24, 3, 2, T.RFLOOR);
  for (const [x, y] of [[8, 12], [52, 40], [4, 22]]) b.set(x, y, T.RFLOOR);
  b.rect(29, 17, 2, 1, T.CARPET);
  faces(b, T.RWALL, T.RWALLF);
  const cells = reachable(b, 2, 24, walkSolid);
  const enemies = placeEnemies(cells, [['imp', 9], ['rskel', 5], ['hound', 5]], r, (x, y) => Math.hypot(x - 2, y - 24) < 12 || (y < 19 && x > 14 && x < 46));
  return {
    id: 'ruins', name: 'Ashen Ruins', w: W, h: H, tiles: b.t, ground: T.RFLOOR, canopy: 0, music: 'ruins', dark: false, ambient: 'embers',
    warps: [{ x: 0, y: 24, w: 1, h: 2, to: 'village', from: 'ruins' }],
    spawns: { village: [2, 24] },
    npcs: [],
    signs: [{ x: 4, y: 22, text: 'Turn back, little smith. The Hollow King does not forgive.' }],
    enemies,
    chests: [{ id: 'r1', x: 8, y: 12, gold: 120 }, { id: 'r2', x: 52, y: 40, potion: 2, ether: 2 }],
    items: [],
    boss: { kind: 'king', x: 30, y: 8, n: 3 },
    lights: [],
  };
}

const GEN = { village: genVillage, forest: genForest, caves: genCaves, ruins: genRuins };
export function buildMap(id, flags) { return GEN[id](flags); }
export const MAP_IDS = Object.keys(GEN);
