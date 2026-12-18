// Chiptune sound effects and music, all made with the Web Audio API (no sound files).

let ctx = null, master = null, musG = null, sfxG = null, pulse = null, noiseBuf = null;
export const audioState = { music: true, sound: true };

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
      musG = ctx.createGain(); musG.gain.value = audioState.music ? 0.5 : 0; musG.connect(master);
      sfxG = ctx.createGain(); sfxG.gain.value = audioState.sound ? 0.55 : 0; sfxG.connect(master);
      const n = 32, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
      pulse = ctx.createPeriodicWave(re, im);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      setInterval(schedule, 25);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch (e) { ctx = null; }
}

export function setMusic(on) { audioState.music = on; if (musG) musG.gain.value = on ? 0.5 : 0; }
export function setSound(on) { audioState.sound = on; if (sfxG) sfxG.gain.value = on ? 0.55 : 0; }

function tone(f, d, o = {}) {
  if (!ctx) return;
  const t = (o.at ?? ctx.currentTime) + (o.delay || 0);
  const osc = ctx.createOscillator(), g = ctx.createGain();
  if (o.type === 'pulse') osc.setPeriodicWave(pulse); else osc.type = o.type || 'square';
  osc.frequency.setValueAtTime(f, t);
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + d);
  const v = o.vol ?? 0.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  osc.connect(g); g.connect(o.dest || sfxG);
  osc.start(t); osc.stop(t + d + 0.03);
}
function noise(d, o = {}) {
  if (!ctx) return;
  const t = (o.at ?? ctx.currentTime) + (o.delay || 0);
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.value = o.freq || 3000;
  const g = ctx.createGain(); const v = o.vol ?? 0.2;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(f); f.connect(g); g.connect(o.dest || sfxG);
  src.start(t, Math.random() * 0.5); src.stop(t + d + 0.02);
}
const arp = (notes, step, o) => notes.forEach((n, i) => tone(n, step * 1.6, { ...o, delay: i * step }));

export const SFX = {
  swing: () => { noise(0.09, { filter: 'highpass', freq: 2500, vol: 0.12 }); tone(700, 0.07, { slide: 300, vol: 0.05 }); },
  hit: () => { tone(240, 0.1, { slide: 70, vol: 0.22 }); noise(0.06, { vol: 0.15, freq: 1800 }); },
  kill: () => { tone(420, 0.25, { slide: 60, vol: 0.18 }); noise(0.25, { vol: 0.18, freq: 900 }); },
  hurt: () => { tone(320, 0.22, { type: 'sawtooth', slide: 90, vol: 0.2 }); },
  coin: () => { tone(988, 0.06, { type: 'pulse', vol: 0.12 }); tone(1318, 0.14, { type: 'pulse', vol: 0.12, delay: 0.06 }); },
  heal: () => arp([523, 659, 784, 1047], 0.06, { type: 'triangle', vol: 0.25 }),
  level: () => arp([523, 659, 784, 1047, 1319], 0.08, { type: 'pulse', vol: 0.14 }),
  blip: () => tone(820, 0.025, { vol: 0.04 }),
  select: () => { tone(660, 0.05, { type: 'pulse', vol: 0.1 }); tone(990, 0.06, { type: 'pulse', vol: 0.1, delay: 0.05 }); },
  move: () => tone(520, 0.03, { type: 'pulse', vol: 0.07 }),
  cancel: () => tone(440, 0.08, { slide: 300, vol: 0.08 }),
  magic: () => { tone(300, 0.18, { type: 'pulse', slide: 1100, vol: 0.12 }); noise(0.15, { filter: 'bandpass', freq: 3000, vol: 0.08 }); },
  dash: () => noise(0.14, { filter: 'bandpass', freq: 900, vol: 0.18 }),
  chest: () => arp([392, 523, 659, 784], 0.07, { type: 'pulse', vol: 0.12 }),
  door: () => tone(180, 0.3, { type: 'triangle', slide: 420, vol: 0.25 }),
  roar: () => { tone(130, 0.9, { type: 'sawtooth', slide: 50, vol: 0.22 }); noise(0.9, { freq: 500, vol: 0.25 }); },
  boom: () => { noise(0.45, { freq: 400, vol: 0.4 }); tone(90, 0.4, { type: 'triangle', slide: 40, vol: 0.3 }); },
  shard: () => arp([523, 784, 1047, 1319, 1568, 2093], 0.09, { type: 'pulse', vol: 0.12 }),
  denied: () => { tone(200, 0.08, { vol: 0.1 }); tone(160, 0.1, { vol: 0.1, delay: 0.09 }); },
  shoot: () => tone(500, 0.12, { type: 'triangle', slide: 200, vol: 0.12 }),
  bush: () => noise(0.12, { filter: 'bandpass', freq: 2000, vol: 0.14 }),
};
export function sfx(name) { if (SFX[name] && audioState.sound) SFX[name](); }

// ---------- music ----------
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function freq(n) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  if (!m) return 0;
  let s = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  const midi = 12 * (+m[3] + 1) + s;
  return 440 * Math.pow(2, (midi - 69) / 12);
}
const seq = (s) => s.replace(/\|/g, ' ').trim().split(/\s+/);

const SONGS = {
  title: {
    bpm: 92,
    tracks: [
      { type: 'pulse', vol: 0.08, n: seq('C5 - - G4 C5 - E5 - | G5 - - - E5 - C5 - | D5 - - B4 D5 - F5 - | A5 - - - G5 - - - | E5 - - C5 E5 - G5 - | C6 - - - B5 - A5 - | G5 - F5 - E5 - D5 - | C5 - - - - - - -') },
      { type: 'triangle', vol: 0.16, n: seq('C3 - G2 - C3 - G2 - | C3 - G2 - C3 - G2 - | G2 - D3 - G2 - D3 - | F2 - C3 - G2 - D3 - | A2 - E3 - A2 - E3 - | F2 - C3 - F2 - C3 - | G2 - D3 - G2 - B2 - | C3 - G2 - C3 - - -') },
    ],
  },
  village: {
    bpm: 108,
    tracks: [
      { type: 'pulse', vol: 0.07, n: seq('E5 - G5 - A5 - G5 E5 | D5 - C5 - D5 E5 G5 - | E5 - G5 - A5 - C6 A5 | G5 - - - . . . . | F5 - A5 - C6 - A5 F5 | E5 - G5 - C6 - G5 E5 | D5 - E5 F5 G5 - B4 - | C5 - - - . . . .') },
      { type: 'triangle', vol: 0.15, n: seq('C3 . G3 . C3 . G3 . | G2 . D3 . G2 . D3 . | A2 . E3 . A2 . E3 . | E2 . B2 . E3 . B2 . | F2 . C3 . F2 . C3 . | C3 . G3 . C3 . G3 . | G2 . D3 . G2 . B2 . | C3 . G2 . C3 . . .') },
    ],
  },
  forest: {
    bpm: 96,
    tracks: [
      { type: 'pulse', vol: 0.065, n: seq('A4 - C5 - E5 - D5 C5 | B4 - - - G4 - B4 - | A4 - C5 - E5 - A5 G5 | E5 - - - . . . . | F5 - E5 - D5 - C5 B4 | C5 - - - A4 - - - | B4 - C5 - D5 - E5 - | A4 - - - . . . .') },
      { type: 'triangle', vol: 0.15, n: seq('A2 . E3 . A2 . E3 . | G2 . D3 . G2 . D3 . | A2 . E3 . A2 . E3 . | E2 . B2 . E2 . B2 . | D3 . A2 . D3 . A2 . | A2 . E3 . A2 . E3 . | E2 . B2 . E2 . G#2 . | A2 . E2 . A2 . . .') },
      { drums: true, vol: 0.06, n: seq('k . h . s . h . k . h . s . h h') },
    ],
  },
  cave: {
    bpm: 80,
    tracks: [
      { type: 'triangle', vol: 0.12, n: seq('D5 - - - . . F5 - | E5 - - - . . A4 - | D5 - - - . . F5 - | G5 - F5 - E5 - - - | Bb4 - - - . . D5 - | C5 - - - . . A4 - | D5 - E5 - F5 - E5 - | D5 - - - . . . .') },
      { type: 'triangle', vol: 0.16, n: seq('D2 - - - D2 - - - | C2 - - - C2 - - - | D2 - - - D2 - - - | C2 - - - A1 - - - | Bb1 - - - Bb1 - - - | F2 - - - F2 - - - | G2 - - - A2 - - - | D2 - - - D2 - - -') },
      { drums: true, vol: 0.05, n: seq('k . . . . . . . . . . . h . . .') },
    ],
  },
  ruins: {
    bpm: 120,
    tracks: [
      { type: 'pulse', vol: 0.06, n: seq('E5 - F5 - E5 - . B4 | C5 - B4 - A4 - B4 - | E5 - F5 - G5 - F5 E5 | F5 - - - . . . . | E5 - F5 - E5 - . B4 | C5 - D5 - E5 - G5 - | F5 - E5 - D5 - C5 - | B4 - - - . . . .') },
      { type: 'triangle', vol: 0.16, n: seq('E2 E2 . E2 F2 . E2 . | E2 E2 . E2 D2 . C2 . | E2 E2 . E2 F2 . E2 . | F2 F2 . F2 G2 . F2 . | E2 E2 . E2 F2 . E2 . | A2 A2 . A2 G2 . F2 . | D2 D2 . D2 C2 . D2 . | E2 E2 . E2 B1 . E2 .') },
      { drums: true, vol: 0.07, n: seq('k . h . s . h . k k h . s . h .') },
    ],
  },
  boss: {
    bpm: 150,
    tracks: [
      { type: 'pulse', vol: 0.07, n: seq('E5 . E5 . G5 . E5 . | A5 - G5 - E5 - D5 - | E5 . E5 . G5 . B5 . | A5 - - - G5 - - - | C6 . B5 . A5 . G5 . | A5 - G5 - E5 - D5 - | E5 . G5 . A5 . B5 . | E5 - - - E6 - - -') },
      { type: 'triangle', vol: 0.17, n: seq('E2 E3 E2 E3 E2 E3 E2 E3 | A2 A3 A2 A3 A2 A3 A2 A3 | E2 E3 E2 E3 E2 E3 E2 E3 | D2 D3 D2 D3 D2 D3 D2 D3 | C2 C3 C2 C3 C2 C3 C2 C3 | A2 A3 A2 A3 A2 A3 A2 A3 | B2 B3 B2 B3 B2 B3 B2 B3 | E2 E3 E2 E3 E2 E3 E2 E3') },
      { drums: true, vol: 0.08, n: seq('k . h . s . h . k . k . s . h h') },
    ],
  },
  victory: {
    bpm: 120,
    tracks: [
      { type: 'pulse', vol: 0.08, n: seq('C5 . C5 . C5 . C5 - | Ab4 - - - Bb4 - - - | C5 - . Bb4 C5 - - - | - - - - . . . . | G5 - E5 - C5 - E5 - | G5 - - - C6 - - - | B5 - G5 - D5 - G5 - | C6 - - - - - - -') },
      { type: 'triangle', vol: 0.16, n: seq('C3 . C3 . C3 . C3 . | Ab2 - - - Bb2 - - - | C3 - - - G2 - - - | C3 - - - . . . . | C3 - G2 - C3 - G2 - | E3 - C3 - A2 - - - | G2 - D3 - G2 - B2 - | C3 - - - - - - -') },
    ],
  },
};

let cur = null, song = null, step = 0, nextTime = 0;
export function playMusic(name) {
  if (cur === name) return;
  cur = name; song = SONGS[name] || null; step = 0;
  if (ctx) nextTime = ctx.currentTime + 0.08;
}
function schedule() {
  if (!ctx || !song) return;
  if (nextTime < ctx.currentTime - 0.5) nextTime = ctx.currentTime + 0.05;
  const stepDur = 60 / song.bpm / 2;
  while (nextTime < ctx.currentTime + 0.15) {
    for (const tr of song.tracks) {
      const n = tr.n, i = step % n.length, tok = n[i];
      if (!tok || tok === '.' || tok === '-') continue;
      if (tr.drums) {
        if (tok === 'k') tone(150, 0.12, { type: 'sine', slide: 45, vol: tr.vol * 3, at: nextTime, dest: musG });
        else if (tok === 's') noise(0.1, { freq: 2500, vol: tr.vol * 1.6, at: nextTime, dest: musG });
        else if (tok === 'h') noise(0.03, { filter: 'highpass', freq: 7000, vol: tr.vol, at: nextTime, dest: musG });
        continue;
      }
      let len = 1;
      while (n[(i + len) % n.length] === '-' && len < n.length) len++;
      tone(freq(tok), stepDur * len * 0.95, { type: tr.type, vol: tr.vol, at: nextTime, dest: musG });
    }
    step++;
    nextTime += stepDur;
  }
}
