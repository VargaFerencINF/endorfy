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
