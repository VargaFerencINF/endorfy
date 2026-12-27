// Színek, átmenetek és effektek. Minden effekt: (billentyű, idő, beállítások, bemenet) => [r, g, b]
// A billentyű x és y koordinátája 0 és 1 közötti; az u a valódi arányt tartja (szélesség = 1).

export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const rgbToHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const add = (a, b) => [Math.min(255, a[0] + b[0]), Math.min(255, a[1] + b[1]), Math.min(255, a[2] + b[2])];
const clamp = (v) => Math.max(0, Math.min(1, v));
const fract = (v) => v - Math.floor(v);
const hash = (a, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

export function hsl(h, s = 1, l = 0.5) {
  const f = (n) => {
    const k = (n + fract(h) * 12) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

export function noise(x, y, z = 0) {
  const s = (t) => t * t * (3 - 2 * t);
  const layer = (zi) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
    const h = (i, j) => hash(xi + i + zi * 57, yi + j + zi * 113);
    return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fy) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fy;
  };
  const zi = Math.floor(z), fz = s(z - zi);
  return layer(zi) * (1 - fz) + layer(zi + 1) * fz;
}

// Körbeérő átmenet: az utolsó szín visszasimul az elsőbe.
export function palette(stops) {
  const colors = stops.map(hexToRgb);
  return (u) => {
    const p = fract(u) * colors.length, i = Math.floor(p);
    return mix(colors[i % colors.length], colors[(i + 1) % colors.length], p - i);
  };
}
// Nyitott átmenet 0-tól 1-ig.
export function ramp(stops) {
  const colors = stops.map(hexToRgb);
  if (colors.length === 1) return () => colors[0];
  return (u) => {
    const p = clamp(u) * (colors.length - 1), i = Math.min(colors.length - 2, Math.floor(p));
    return mix(colors[i], colors[i + 1], p - i);
  };
}

const along = (k, angle) => {
  const a = (angle * Math.PI) / 180;
  return (k.x - 0.5) * Math.cos(a) + (k.v - k.aspect / 2) * Math.sin(a);
};

export const LIVE_EFFECTS = {
  aurora: { name: 'Sarki fény', hint: 'Lassan áramló színfoltok.', uses: ['speed', 'scale'],
    fn: (k, t, p) => {
      const n = noise(k.x * 3 * p.scale + t * 0.12, k.v * 4 * p.scale, t * 0.25);
      return mul(p.pal(n * 1.2 + k.x * 0.25 + t * 0.03), 0.25 + 0.75 * clamp(noise(k.x * 4 * p.scale - t * 0.2, k.v * 3, t * 0.4 + 9) * 1.5 - 0.2));
    } },
  wave: { name: 'Hullám', hint: 'Az átmenet a megadott irányba vonul.', uses: ['speed', 'scale', 'angle'],
    fn: (k, t, p) => p.pal(along(k, p.angle) * p.scale - t * 0.2) },
  plasma: { name: 'Plazma', hint: 'Egymásba folyó hullámok.', uses: ['speed', 'scale'],
    fn: (k, t, p) => {
      const s = 7 * p.scale;
      return p.pal((Math.sin(k.x * s + t) + Math.sin(k.v * s * 1.6 - t * 0.7) + Math.sin(Math.hypot(k.x - 0.5, k.v - 0.15) * s * 1.8 - t * 1.3)) / 6 + 0.5);
    } },
  breathe: { name: 'Lélegzés', hint: 'Az egész billentyűzet együtt lüktet, minden lélegzet új színnel.', uses: ['speed'],
    fn: (k, t, p) => mul(p.pal(Math.floor(t * 0.3) / p.count), 0.04 + 0.96 * Math.sin(Math.PI * fract(t * 0.3)) ** 2) },
  ember: { name: 'Parázs', hint: 'Alul izzik, felfelé elhal. Meleg palettával tűz, hideggel jég.', uses: ['speed', 'scale'],
    fn: (k, t, p) => {
      const n = noise(k.x * 8 * p.scale, k.y * 2.5 + t * 1.4, t * 0.6);
      const heat = clamp(n * 1.3 - (1 - k.y) * 0.75 + 0.25);
      return mul(p.ramp(heat), 0.08 + 0.92 * heat);
    } },
  rain: { name: 'Eső', hint: 'Cseppek hullanak oszloponként.', uses: ['speed', 'scale'],
    fn: (k, t, p) => {
      const cols = Math.round(20 * p.scale), c = Math.floor(k.x * cols), sp = 0.35 + hash(c) * 0.5;
      const run = t * sp + hash(c, 3), head = fract(run) * 1.7 - 0.2, d = head - k.y;
      return mul(p.pal(hash(c, Math.floor(run))), d >= -0.08 && d < 0.6 ? (1 - Math.max(0, d) / 0.6) ** 1.6 : 0.02);
    } },
  stars: { name: 'Csillagok', hint: 'Véletlenszerűen felizzó billentyűk.', uses: ['speed', 'scale'],
    fn: (k, t, p) => {
      const run = t * 0.45 + hash(k.id) * 7, cycle = Math.floor(run);
      return hash(k.id, cycle) < 0.3 * p.scale ? mul(p.pal(hash(k.id, cycle + 5)), Math.sin(Math.PI * fract(run)) ** 2) : mul(p.pal(0), 0.03);
    } },
  rings: { name: 'Gyűrűk', hint: 'Gyűrűk futnak szét. Ha ebben az ablakban gépelsz, minden leütés is indít egyet.', uses: ['speed', 'scale'],
    fn: (k, t, p, input) => {
      let c = mul(p.pal(0), 0.05);
      const hit = (x, v, age, tone) => {
        const d = Math.abs(Math.hypot(k.x - x, k.v - v) - age * 0.45);
        const w = 0.07 * p.scale;
        if (d < w && age < 2.2) c = add(c, mul(p.pal(tone), (1 - d / w) * (1 - age / 2.2)));
      };
      for (let i = 0; i < 3; i++) {
        const run = t * 0.4 + i / 3, n = Math.floor(run);
        hit(hash(n, i), hash(n, i + 9) * k.aspect, fract(run) * 2.5, hash(n, i + 4));
      }
      for (const h of input.hits) hit(h.x, h.v, (input.now - h.at) * p.speed, h.tone);
      return c;
    } },
  audio: { name: 'Hangsáv', hint: 'A hang mélyebb részei balra, a magasak jobbra ugranak.', uses: ['scale'], needs: 'audio',
    fn: (k, t, p, input) => {
      const level = clamp(input.bands[Math.min(15, Math.floor(k.x * 16))] * p.scale);
      const top = 1 - k.y;
      return mul(p.ramp(top), top <= level ? 1 : Math.max(0.05, 1 - (top - level) * 6));
    } },
  screen: { name: 'Képernyő', hint: 'A megosztott képernyő vagy ablak színeit teríti szét a billentyűkön.', uses: [], needs: 'screen',
    fn: (k, t, p, input) => {
      const s = input.screen;
      if (!s) return [0, 0, 0];
      const i = (Math.min(s.h - 1, Math.floor(k.y * s.h)) * s.w + Math.min(s.w - 1, Math.floor(k.x * s.w))) * 4;
      return [s.data[i], s.data[i + 1], s.data[i + 2]];
    } },
  code: { name: 'Saját képlet', hint: 'Írd meg a saját effektedet egyetlen kifejezéssel.', uses: ['speed'],
    fn: (k, t, p) => p.code?.(k, t) ?? [0, 0, 0] },
};

// A kifejezés [r, g, b] tömböt ad vissza (0 és 255 között).
export function compileFormula(source, pal) {
  const fn = new Function('x', 'y', 't', 'i', 'szin', 'hsl', 'zaj', 'sin', 'cos', 'abs', 'tavolsag', 'veletlen', `"use strict"; return (${source});`);
  const run = (k, t) => {
    const c = fn(k.x, k.y, t, k.id, pal, hsl, noise, Math.sin, Math.cos, Math.abs, (a, b) => Math.hypot(k.x - a, (k.y - b) * k.aspect), hash);
    if (!Array.isArray(c) || c.length !== 3 || !c.every(Number.isFinite)) throw new Error('A képletnek három számot kell adnia: [piros, zöld, kék]');
    return c;
  };
  run({ x: 0.3, y: 0.4, id: 5, aspect: 0.3 }, 1);
  return run;
}

// A billentyűzetbe épített effektek. A preview csak közelítő rajz a képernyőre.
const rainbow = (u) => hsl(u);
const tone = (p, u) => (p.random ? rainbow(u) : p.color);
const pulse = (k, t, p, shape) => {
  let c = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const run = t * 0.7 + i / 3, n = Math.floor(run), age = fract(run);
    c = add(c, mul(tone(p, hash(n, i)), shape(k, age, hash(n, i + 7), hash(n, i + 3)) * (1 - age)));
  }
  return c;
};
export const HARDWARE_MODES = [
  { id: 6, name: 'Állandó', color: 1, preview: (k, t, p) => tone(p, k.x) },
  { id: 5, name: 'Lélegzés', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, Math.floor(t * 0.5) * 0.17), Math.sin(Math.PI * fract(t * 0.5)) ** 2) },
  { id: 4, name: 'Színkör', speed: 1, preview: (k, t) => rainbow(t * 0.15) },
  { id: 1, name: 'Hullám', color: 1, speed: 1, dir: ['Balra', 'Jobbra'], preview: (k, t, p) => (p.random ? rainbow(k.x + t * 0.4 * p.sign) : mul(p.color, 0.5 + 0.5 * Math.sin(6.28 * (k.x * 2 + t * 0.5 * p.sign)))) },
  { id: 2, name: 'Felhők', color: 1, speed: 1, dir: ['Balra', 'Jobbra'], preview: (k, t, p) => (p.random ? rainbow(k.x * 0.4 + t * 0.2 * p.sign) : mul(p.color, 0.5 + 0.5 * Math.sin(6.28 * (k.x * 0.7 + t * 0.3 * p.sign)))) },
  { id: 3, name: 'Örvény', color: 1, speed: 1, dir: ['Óramutató szerint', 'Visszafelé'], preview: (k, t, p) => { const a = Math.atan2(k.v - k.aspect / 2, k.x - 0.5) / 6.283; return p.random ? rainbow(a - t * 0.3 * p.sign) : mul(p.color, fract(a - t * 0.3 * p.sign)); } },
  { id: 12, name: 'Függőleges hullám', speed: 1, dir: ['Felfelé', 'Lefelé'], preview: (k, t, p) => rainbow(k.y * 0.6 + t * 0.4 * p.sign) },
  { id: 18, name: 'Körhullám', dir: ['Befelé', 'Kifelé'], preview: (k, t, p) => rainbow(Math.hypot(k.x - 0.5, k.v - k.aspect / 2) * 1.6 + t * 0.4 * p.sign) },
  { id: 7, name: 'Leütésre felvillan', color: 1, speed: 1, preview: (k, t, p) => pulse(k, t, p, (q, a, x, y) => (Math.hypot(q.x - x, q.v - y * q.aspect) < 0.035 ? 1 : 0)) },
  { id: 8, name: 'Leütésre gyűrű', color: 1, speed: 1, preview: (k, t, p) => pulse(k, t, p, (q, a, x, y) => clamp(1 - Math.abs(Math.hypot(q.x - x, q.v - y * q.aspect) - a * 0.6) / 0.06)) },
  { id: 9, name: 'Leütésre csík', color: 1, speed: 1, preview: (k, t, p) => pulse(k, t, p, (q, a, x, y) => (Math.abs(q.y - y) < 0.1 ? clamp(1 - Math.abs(Math.abs(q.x - x) - a) / 0.1) : 0)) },
  { id: 10, name: 'Csillagok', color: 1, speed: 1, preview: (k, t, p) => { const r = t * 0.9 + hash(k.id) * 5; return hash(k.id, Math.floor(r)) < 0.3 ? mul(tone(p, hash(k.id, 2)), Math.sin(Math.PI * fract(r))) : [0, 0, 0]; } },
  { id: 15, name: 'Eső', color: 1, speed: 1, preview: (k, t, p) => { const c = Math.floor(k.x * 20), d = fract(t * (0.4 + hash(c) * 0.4) + hash(c, 1)) * 1.5 - k.y; return d >= 0 && d < 0.5 ? mul(tone(p, hash(c, 2)), 1 - d * 2) : [0, 0, 0]; } },
  { id: 11, name: 'Virágok', speed: 1, preview: (k, t) => pulse(k, t, { random: true }, (q, a, x, y) => (Math.hypot(q.x - x, q.v - y * q.aspect) < a * 0.35 ? 1 : 0)) },
  { id: 13, name: 'Szinusz', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, k.x + t * 0.1), clamp(1 - Math.abs(k.y - 0.5 - 0.4 * Math.sin(k.x * 7 + t * 2)) * 4)) },
  { id: 14, name: 'Halmozódás', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, k.y), k.x < fract(t * 0.25 + Math.floor(k.y * 5) * 0.13) ? 1 : 0.02) },
  { id: 16, name: 'Pásztázás', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, t * 0.1), clamp(1 - Math.abs(k.x - (0.5 + 0.5 * Math.sin(t * 1.6))) * 6)) },
  { id: 17, name: 'Négy szín', color: 1, noRandom: 1, preview: (k, t, p) => mul(p.color, 0.35 + 0.65 * noise(k.x * 5, k.v * 5, t)) },
];
