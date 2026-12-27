// Kopogáshangok, felvételek nélkül, helyben előállítva.
export const SOUND_STYLES = { thock: 'Mély kopogás', click: 'Kattogós', typewriter: 'Írógép', bubble: 'Buborék', wood: 'Fakocka', laser: 'Lézer', cannon: 'Ágyúlövés' };
let ctx = null, noiseBuffer = null, out = null;

function start() {
  if (ctx) return;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const d = noiseBuffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const vary = (v, amount = 0.08) => v * (1 + (Math.random() - 0.5) * 2 * amount);

function tone(dest, { type = 'sine', from, to = from, length, gain, delay = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + length + 0.02);
}
function hiss(dest, { filter = 'bandpass', freq, q = 1, length, gain, delay = 0 }) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + delay;
  n.buffer = noiseBuffer; n.loop = true; f.type = filter; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  n.connect(f).connect(g).connect(dest);
  n.start(t, Math.random() * 0.1, length + 0.02);
}

// x: hely balról jobbra (0..1); big: szóköz, Enter és hasonló nagy billentyűk
export function playKey(style, volume, x = 0.5, big = false, release = false) {
  start();
  if (ctx.state === 'suspended') ctx.resume();
  const v = (volume / 100) * (release ? 0.35 : 1), low = big ? 0.72 : 1;
  const pan = ctx.createStereoPanner();
  pan.pan.value = (x - 0.5) * 1.1;
  pan.connect(out);
  setTimeout(() => pan.disconnect(), 700);
  if (style === 'bubble') { if (!release) tone(pan, { from: vary(380 * low, 0.25), to: vary(1100 * low, 0.2), length: 0.09, gain: 0.5 * v }); return; }
  if (style === 'cannon') { if (!release) { tone(pan, { from: vary(130 * low), to: 32, length: 0.22, gain: 0.95 * v }); hiss(pan, { filter: 'lowpass', freq: vary(900 * low), length: 0.16, gain: 1.1 * v }); } return; }
  if (style === 'laser') { if (!release) tone(pan, { type: 'square', from: vary(1700 * low), to: 110, length: 0.13, gain: 0.13 * v }); return; }
  if (style === 'wood') { tone(pan, { from: vary(900 * low, 0.15), to: 620 * low, length: 0.05, gain: 0.55 * v }); hiss(pan, { freq: 2500, length: 0.012, gain: 0.3 * v }); return; }
  if (style === 'click') { hiss(pan, { filter: 'highpass', freq: vary(3800), length: 0.012, gain: 0.7 * v }); hiss(pan, { freq: vary(2300), q: 4, length: 0.02, gain: 0.8 * v, delay: 0.011 }); tone(pan, { from: vary(240 * low), to: 150, length: 0.04, gain: 0.25 * v }); return; }
  if (style === 'typewriter') { hiss(pan, { freq: vary(1700), q: 1.5, length: 0.05, gain: 0.9 * v }); tone(pan, { type: 'triangle', from: vary(310 * low), to: 90, length: 0.06, gain: 0.5 * v }); if (big && !release) tone(pan, { from: 2350, length: 0.5, gain: 0.12 * v, delay: 0.05 }); return; }
  tone(pan, { from: vary(175 * low), to: 75 * low, length: 0.085, gain: 0.9 * v });
  hiss(pan, { filter: 'lowpass', freq: vary(1300 * low), length: 0.03, gain: 0.7 * v });
}
export function playShot(delay = 0) {
  start();
  tone(out, { from: 190, to: 38, length: 0.3, gain: 0.8, delay });
  hiss(out, { filter: 'lowpass', freq: 1800, length: 0.18, gain: 0.9, delay });
}
export function playBoom(delay = 0) {
  start();
  tone(out, { from: 95, to: 24, length: 1.1, gain: 1, delay });
  hiss(out, { filter: 'lowpass', freq: 520, length: 0.28, gain: 1.4, delay });
  hiss(out, { filter: 'lowpass', freq: 240, length: 0.28, gain: 1, delay: delay + 0.2 });
}
// A jelenetek hangjai; mind a megadott késleltetéssel indul, és leállítható
const CUES = {
  shot: playShot, boom: playBoom,
  hit: (d) => { tone(out, { from: 120, to: 36, length: 0.4, gain: 0.6, delay: d }); hiss(out, { filter: 'lowpass', freq: 700, length: 0.25, gain: 0.7, delay: d }); },
  // Vietnám: a rotor jellegzetes csapkodása, géppuska, eső, dörgés, sugárhajtómű, tűz
  rotor: (d) => { for (let i = 0; i < 5; i++) { const at = d + i * 0.2; tone(out, { from: 92, to: 34, length: 0.13, gain: 0.55, delay: at }); hiss(out, { filter: 'lowpass', freq: 620, length: 0.09, gain: 0.55, delay: at }); } tone(out, { type: 'sawtooth', from: 118, length: 1.02, gain: 0.03, delay: d }); },
  rotorfar: (d) => { for (let i = 0; i < 5; i++) { tone(out, { from: 74, to: 36, length: 0.13, gain: 0.2, delay: d + i * 0.2 }); hiss(out, { filter: 'lowpass', freq: 330, length: 0.09, gain: 0.22, delay: d + i * 0.2 }); } },
  burst: (d) => { for (let i = 0; i < 6; i++) { const at = d + i * 0.1; hiss(out, { freq: 1250, q: 0.8, length: 0.055, gain: 0.5, delay: at }); tone(out, { type: 'square', from: 170, to: 60, length: 0.05, gain: 0.1, delay: at }); } },
  rain: (d) => { hiss(out, { filter: 'highpass', freq: 2600, length: 1.5, gain: 0.07, delay: d }); for (let i = 0; i < 5; i++) hiss(out, { freq: 1500 + 500 * (i % 3), q: 7, length: 0.03, gain: 0.12, delay: d + Math.random() }); },
  thunder: (d) => { hiss(out, { filter: 'lowpass', freq: 420, length: 0.4, gain: 1.1, delay: d }); hiss(out, { filter: 'lowpass', freq: 150, length: 2.6, gain: 1, delay: d + 0.12 }); tone(out, { from: 58, to: 24, length: 1.9, gain: 0.6, delay: d }); },
  flare: (d) => { tone(out, { from: 160, to: 60, length: 0.12, gain: 0.5, delay: d }); hiss(out, { freq: 2300, q: 1.5, length: 1.1, gain: 0.15, delay: d + 0.05 }); },
  jet: (d) => { hiss(out, { freq: 750, q: 0.7, length: 1.7, gain: 0.9, delay: d + 0.35 }); hiss(out, { filter: 'highpass', freq: 2400, length: 0.7, gain: 0.35, delay: d + 0.3 }); tone(out, { type: 'sawtooth', from: 420, to: 110, length: 1.5, gain: 0.1, delay: d + 0.3 }); },
  napalm: (d) => { tone(out, { from: 80, to: 26, length: 1.3, gain: 0.9, delay: d }); hiss(out, { filter: 'lowpass', freq: 640, length: 1.6, gain: 1.1, delay: d }); },
  burning: (d) => { hiss(out, { filter: 'lowpass', freq: 380, length: 2.3, gain: 0.35, delay: d }); for (let i = 0; i < 12; i++) hiss(out, { freq: 1900 + 900 * Math.random(), q: 5, length: 0.025, gain: 0.3, delay: d + Math.random() * 2 }); },
  crickets: (d) => { for (let i = 0; i < 9; i++) tone(out, { from: 4300 + (i % 2) * 180, length: 0.045, gain: 0.035, delay: d + i * 0.075 + (i > 4 ? 0.25 : 0) }); },
  // A Tanklövés 2 hangjai
  engine: (d) => { for (const [f, g] of [[41, 0.2], [55, 0.13], [83, 0.07]]) tone(out, { type: 'sawtooth', from: f * 0.75, to: f * 1.25, length: 2.7, gain: g, delay: d }); hiss(out, { filter: 'lowpass', freq: 260, length: 2.6, gain: 0.35, delay: d }); for (let i = 0; i < 14; i++) hiss(out, { freq: 2100 + (i % 3) * 350, q: 6, length: 0.035, gain: 0.12, delay: d + 0.15 + i * 0.165 }); },
  brake: (d) => { tone(out, { type: 'triangle', from: 1250, to: 880, length: 0.24, gain: 0.05, delay: d }); hiss(out, { freq: 900, q: 2, length: 0.2, gain: 0.2, delay: d + 0.12 }); },
  turret: (d) => { tone(out, { type: 'sawtooth', from: 210, to: 285, length: 0.75, gain: 0.05, delay: d }); tone(out, { type: 'triangle', from: 630, to: 840, length: 0.75, gain: 0.04, delay: d }); hiss(out, { freq: 2600, q: 5, length: 0.05, gain: 0.3, delay: d + 0.74 }); },
  cannon: (d) => { hiss(out, { filter: 'highpass', freq: 1500, length: 0.05, gain: 1, delay: d }); tone(out, { from: 210, to: 27, length: 0.75, gain: 1, delay: d }); hiss(out, { filter: 'lowpass', freq: 1500, length: 0.28, gain: 1.4, delay: d }); hiss(out, { filter: 'lowpass', freq: 330, length: 1.5, gain: 0.7, delay: d + 0.08 }); hiss(out, { freq: 1900, q: 5, length: 0.05, gain: 0.35, delay: d + 0.62 }); },
  ricochet: (d) => { tone(out, { type: 'triangle', from: 3100, to: 2300, length: 0.12, gain: 0.3, delay: d }); tone(out, { from: 2700, to: 620, length: 0.75, gain: 0.17, delay: d + 0.03 }); hiss(out, { freq: 4200, q: 3, length: 0.12, gain: 0.5, delay: d }); },
  pierce: (d) => { tone(out, { type: 'square', from: 520, to: 140, length: 0.14, gain: 0.22, delay: d }); hiss(out, { freq: 3300, q: 2, length: 0.14, gain: 0.7, delay: d }); hiss(out, { filter: 'highpass', freq: 2200, length: 0.95, gain: 0.16, delay: d + 0.1 }); tone(out, { from: 160, to: 520, length: 0.85, gain: 0.07, delay: d + 0.1 }); },
  blast: (d) => { playBoom(d); tone(out, { from: 62, to: 20, length: 2.4, gain: 1, delay: d }); hiss(out, { filter: 'lowpass', freq: 900, length: 0.5, gain: 1.3, delay: d }); hiss(out, { filter: 'lowpass', freq: 210, length: 3, gain: 0.9, delay: d + 0.25 }); },
  clank: (d) => { [417, 683, 1129, 1810].forEach((f, i) => tone(out, { type: 'triangle', from: f, to: f * 0.97, length: 0.5 - i * 0.08, gain: 0.14, delay: d })); tone(out, { from: 105, to: 40, length: 0.3, gain: 0.7, delay: d }); [0.22, 0.36].forEach((x, i) => tone(out, { type: 'triangle', from: 560 + i * 90, length: 0.16, gain: 0.08, delay: d + x })); },
  beep: (d) => tone(out, { from: 1250, length: 0.09, gain: 0.2, delay: d }),
  siren: (d) => { tone(out, { type: 'sawtooth', from: 330, to: 620, length: 0.5, gain: 0.13, delay: d }); tone(out, { type: 'sawtooth', from: 620, to: 330, length: 0.45, gain: 0.13, delay: d + 0.45 }); },
  whistle: (d) => tone(out, { from: 1900, to: 420, length: 0.45, gain: 0.16, delay: d }),
  plane: (d) => { for (const f of [82, 124]) { tone(out, { type: 'sawtooth', from: f * 0.8, to: f * 1.15, length: 3.4, gain: 0.16, delay: d }); } hiss(out, { filter: 'lowpass', freq: 400, length: 3.2, gain: 0.3, delay: d }); },
  nuke: (d) => { tone(out, { from: 70, to: 20, length: 4.5, gain: 1, delay: d }); hiss(out, { filter: 'lowpass', freq: 380, length: 4, gain: 1.5, delay: d }); hiss(out, { filter: 'lowpass', freq: 160, length: 6, gain: 1, delay: d + 0.5 }); },
};
let cueTimers = [];
export function playCues(list) {
  stopCues();
  start();
  if (ctx.state === 'suspended') ctx.resume();
  cueTimers = list.map(([at, name]) => setTimeout(() => CUES[name](0), at * 1000));
}
export function stopCues() { cueTimers.forEach(clearTimeout); cueTimers = []; }
export function playChime() {
  start();
  [523, 659, 784, 1047].forEach((f, i) => tone(out, { from: f, length: 0.6, gain: 0.25, delay: i * 0.16 }));
}
