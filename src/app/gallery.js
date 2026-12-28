// Effektcsempék élő mini-előnézettel. Egyszerre csak annyit rajzol, amennyi nem lassítja a programot.
import { unseen } from './seen.js';
import { h } from './ui.js';

const W = 132, H = 40, BUDGET = 7; // ezredmásodperc órajelenként
let tiles = [], next = 0, frame = 0;
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function clearTiles() { tiles = []; next = 0; }
// draw(k, t, input) => szín; offset: hol járjon a jelenet az első képnél
export function tile({ name, pressed, onclick, draw, offset = 0 }) {
  const canvas = h('canvas', { width: W, height: H, 'aria-hidden': 'true' });
  tiles.push({ canvas, ctx: canvas.getContext('2d'), draw, offset, done: false });
  return h('button', { class: 'tile', type: 'button', 'aria-label': name, pressed, onclick }, canvas, h('span', {}, name));
}
// Mintha valaki lassan gépelne: ettől a leütésre reagáló effektek is élnek a csempén
function demoInput(keys, t) {
  const hits = [], last = new Map(), heat = new Map();
  for (let i = 0; i < 4; i++) {
    const n = Math.floor(t / 0.8) - i, k = keys[Math.abs(Math.floor(Math.sin(n * 91.7) * 9973)) % keys.length], at = n * 0.8;
    hits.push({ id: k.id, x: k.x, v: k.v, at, tone: Math.abs(Math.sin(n * 3.3)) });
    if (!last.has(k.id)) last.set(k.id, at);
    for (const o of keys) { const d = Math.hypot(o.x - k.x, o.v - k.v); if (d < 0.16) heat.set(o.id, Math.min(1, (heat.get(o.id) ?? 0) + (1 - d / 0.16) * (1 - i * 0.2))); }
  }
  const beat = Math.exp(-(t % 0.5) / 0.17), bands = Array.from({ length: 16 }, (_, i) => Math.min(1, (0.35 + 0.35 * Math.sin(t * (2 + i * 0.4) + i * 1.7)) * (i < 4 ? 0.5 + beat : 1)));
  const data = new Uint8ClampedArray(12 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : 128 + 127 * Math.sin((i >> 2) * 0.7 + (i % 4) * 2 + t)));
  return { hits, last, heat, bands, music: { beat, count: Math.floor(t / 0.5), level: 0.5 }, screen: { width: 12, height: 4, data }, now: t, keys };
}
export function drawTiles(keys, now) {
  if (!tiles.length || unseen() || frame++ % 2 || (still.matches && tiles.every((x) => x.done))) return;
  const start = performance.now(), size = Math.min(10, 0.92 * W * (keys[44] ? 1 / 21 : 1 / 15));
  for (let i = 0; i < tiles.length && performance.now() - start < BUDGET; i++) {
    const x = tiles[next++ % tiles.length], box = x.canvas.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight || !box.width || (still.matches && x.done)) continue;
    const t = now / 1000 + x.offset, input = demoInput(keys, t);
    x.ctx.fillStyle = '#15121a'; x.ctx.fillRect(0, 0, W, H);
    for (const k of keys) {
      let c; try { c = x.draw(k, t, input); } catch { c = [0, 0, 0]; }
      x.ctx.fillStyle = `rgb(${c.map((v) => 20 + Math.min(235, Math.max(0, v)) * 0.92 | 0)})`;
      const w = Math.max(4, k.w * W * 0.95 - 1);
      x.ctx.fillRect(3 + k.x * (W - 6) - w / 2, 2 + k.y * (H - 4) - 2.6, w, 5.2);
    }
    x.done = true;
  }
}
