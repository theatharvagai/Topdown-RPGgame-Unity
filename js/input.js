// Keyboard + touch controls. Actions: up/down/left/right, a (attack/confirm), b (dash/back), x (magic), y (potion), start (menu).

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyJ: 'a', KeyZ: 'a', Space: 'a', Enter: 'a', KeyE: 'a',
  KeyK: 'b', KeyX: 'b', ShiftLeft: 'b', ShiftRight: 'b', Backspace: 'b',
  KeyL: 'x', KeyC: 'x', KeyH: 'y', KeyQ: 'y', KeyV: 'y',
  Escape: 'start', KeyP: 'start', Tab: 'start',
};
const DIRS = new Set(['up', 'down', 'left', 'right']);

export const input = {
  held: new Set(),
  pressed: new Set(),
  stick: { x: 0, y: 0 },
  taps: [],
  touch: false,
  navDir: null,
  navT: 0,
  onFirst: null,

  axis() {
    let x = 0, y = 0;
    if (this.held.has('left')) x -= 1;
    if (this.held.has('right')) x += 1;
    if (this.held.has('up')) y -= 1;
    if (this.held.has('down')) y += 1;
    if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
    const m = Math.hypot(this.stick.x, this.stick.y);
    if (m < 0.2) return { x: 0, y: 0 };
    const k = Math.min(1, (m - 0.2) / 0.6) / m;
    return { x: this.stick.x * k, y: this.stick.y * k };
  },
  down(a) { return this.held.has(a); },
  hit(a) { return this.pressed.has(a); },
  update(dt) {
    // turn the stick into menu up/down/left/right presses with key-repeat
    const { x, y } = this.stick;
    let d = null;
    if (Math.hypot(x, y) > 0.55) d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    if (d && d !== this.navDir) { this.pressed.add(d); this.navT = 0.35; }
    else if (d) { this.navT -= dt; if (this.navT <= 0) { this.pressed.add(d); this.navT = 0.14; } }
    this.navDir = d;
  },
  endStep() { this.pressed.clear(); this.taps.length = 0; },
};

function first() { if (input.onFirst) input.onFirst(); }

export function initInput(canvas) {
  addEventListener('keydown', (e) => {
    const a = KEYMAP[e.code];
    first();
    if (!a) return;
    e.preventDefault();
    if (!e.repeat || DIRS.has(a)) input.pressed.add(a);
    input.held.add(a);
  });
  addEventListener('keyup', (e) => { const a = KEYMAP[e.code]; if (a) input.held.delete(a); });
  addEventListener('blur', () => { input.held.clear(); input.stick.x = input.stick.y = 0; });

  canvas.addEventListener('pointerdown', (e) => {
    first();
    input.taps.push({ x: e.clientX, y: e.clientY });
  });

  const touchUI = document.getElementById('touch');
  const showTouch = () => {
    if (input.touch) return;
    input.touch = true;
    touchUI.hidden = false;
    document.body.classList.add('touch');
  };
  if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) showTouch();
  addEventListener('touchstart', showTouch, { passive: true });

  // virtual joystick: touch anywhere in the left zone
  const zone = document.getElementById('stickZone');
  const base = document.getElementById('stickBase');
  const knob = document.getElementById('stickKnob');
  let sid = null, ox = 0, oy = 0;
  const R = 46;
  zone.addEventListener('pointerdown', (e) => {
    first();
    e.preventDefault();
    sid = e.pointerId; ox = e.clientX; oy = e.clientY;
    try { zone.setPointerCapture(sid); } catch (_) { /* synthetic pointer */ }
    const r = zone.getBoundingClientRect();
    base.style.left = ox - r.left + 'px'; base.style.top = oy - r.top + 'px';
    base.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
    input.stick.x = dx / R; input.stick.y = dy / R;
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  });
  const end = (e) => {
    if (e.pointerId !== sid) return;
    sid = null; input.stick.x = input.stick.y = 0;
    base.classList.remove('on');
    base.style.left = ''; base.style.top = '';
    knob.style.transform = 'translate(-50%,-50%)';
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  for (const btn of document.querySelectorAll('[data-act]')) {
    const act = btn.dataset.act;
    let pid = null;
    btn.addEventListener('pointerdown', (e) => {
      first();
      e.preventDefault();
      pid = e.pointerId;
      try { btn.setPointerCapture(pid); } catch (_) {}
      input.held.add(act); input.pressed.add(act);
      btn.classList.add('down');
    });
    const up = (e) => {
      if (e.pointerId !== pid) return;
      pid = null; input.held.delete(act); btn.classList.remove('down');
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  addEventListener('contextmenu', (e) => e.preventDefault());
}
