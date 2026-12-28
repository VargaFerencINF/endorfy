// Színszámítás alapműveletei. Egy szín: [r, g, b], 0 és 255 között.
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const rgbToHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const add = (a, b) => [Math.min(255, a[0] + b[0]), Math.min(255, a[1] + b[1]), Math.min(255, a[2] + b[2])];
export const clamp = (v) => Math.max(0, Math.min(1, v));
export const fract = (v) => v - Math.floor(v);
export const hash = (a, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
// Fényerő, 1 fölött overdrive. A LED 255-nél a fizikai csúcson van, ezért fölötte a tartalékot használja ki:
// megemeli a sötétebb részeket, és ami már teljes erővel ég, ahhoz a többi színt is hozzákeveri. A fekete fekete marad.
export function boost(c, k) {
  if (k <= 1) return [c[0] * k, c[1] * k, c[2] * k];
  const over = Math.min(1, k - 1), n = c.map((v) => clamp(v / 255)), top = Math.max(...n);
  if (!top) return [0, 0, 0];
  const lift = top ** (1 / (1 + 1.2 * over)) / top, white = 0.38 * over * (top * lift) ** 3; // az arányt tartva emel, így a szín árnyalata megmarad
  return n.map((v) => { const x = Math.min(1, v * lift); return 255 * (x + (1 - x) * white); });
}
