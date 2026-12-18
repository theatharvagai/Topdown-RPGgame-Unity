// Boot: load the font, build the art, size the screen and run the game loop.
import { buildSprites, buildTiles } from './gfx.js';
import { input, initInput } from './input.js';
import { unlockAudio, playMusic, setMusic, setSound } from './audio.js';
import { Game } from './game.js';

const screen = document.getElementById('screen');
const sg = screen.getContext('2d');
const buffer = document.createElement('canvas');
const bg = buffer.getContext('2d');
const view = { w: 320, h: 180, scale: 1, dpr: 1 };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cw = Math.floor(innerWidth * dpr), ch = Math.floor(innerHeight * dpr);
  const scale = Math.max(1, Math.floor(Math.min(cw, ch) / 184));
  view.w = Math.ceil(cw / scale); view.h = Math.ceil(ch / scale);
  view.scale = scale; view.dpr = dpr;
  screen.width = cw; screen.height = ch;
  screen.style.width = innerWidth + 'px'; screen.style.height = innerHeight + 'px';
  buffer.width = view.w; buffer.height = view.h;
}

async function boot() {
  try {
    await Promise.race([document.fonts.load('8px "Press Start 2P"'), new Promise((r) => setTimeout(r, 2500))]);
  } catch (e) { /* fall back to monospace */ }
  try {
    const s = JSON.parse(localStorage.getItem('reforge-settings') || 'null');
    if (s) { setMusic(s.music !== false); setSound(s.sound !== false); }
  } catch (e) { /* storage blocked */ }
  buildSprites();
  buildTiles();
  resize();
  addEventListener('resize', resize);
  initInput(screen);
  const game = new Game(view, input);
  window.__game = game;
  input.onFirst = () => { unlockAudio(); if (game.scene === 'title') playMusic('title'); };

  // keep progress if this page is reloaded by a new version
  const hot = window.claude && window.claude.hot;
  if (hot) {
    try {
      hot.snapshot(() => game.snapshot() || {});
      const start = (data) => { if (data && data.map) game.restore(data); };
      if (hot.ready) hot.ready(start); else start(hot.data || {});
    } catch (e) { /* not available */ }
  }

  document.getElementById('loading').remove();
  const btnA = document.querySelector('#bA span');
  const btnX = document.getElementById('bX');
  let lastLabel = '', lastUi = null, lastMagic = null;
  const STEP = 1 / 60;
  let last = performance.now(), acc = 0;
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    game.touch = input.touch;
    while (acc >= STEP) {
      input.update(STEP);
      game.taps = input.taps.map((t) => ({ x: (t.x * view.dpr) / view.scale, y: (t.y * view.dpr) / view.scale }));
      game.update(STEP);
      input.endStep();
      acc -= STEP;
    }
    game.render(bg);
    sg.imageSmoothingEnabled = false;
    sg.drawImage(buffer, 0, 0, view.w * view.scale, view.h * view.scale);
    // keep the touch buttons in step with the game
    const label = game.scene === 'play' && game.interact && !game.busy() ? 'TALK' : 'ATK';
    if (label !== lastLabel && btnA) { btnA.textContent = label; lastLabel = label; }
    const ui = game.uiOpen();
    if (ui !== lastUi) {
      document.body.classList.toggle('ui-open', ui); lastUi = ui;
      if (ui) { for (const a of ['a', 'b', 'x', 'y', 'start']) input.held.delete(a); document.querySelectorAll('.b.down').forEach((el) => el.classList.remove('down')); }
    }
    const magic = !!game.flags.hasMagic;
    if (magic !== lastMagic) { btnX.classList.toggle('locked', !magic); lastMagic = magic; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
