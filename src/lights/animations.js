// Jelenetek a billentyűzeten: tanklövés és robbanás.
// Hosszegység: a billentyűzet szélessége. A k.x és k.v a billentyű közepe, a k.fromBottom a sora alulról.
import { add, clamp, fract, hash, mix, mul } from './color.js';

export const BOOM_LENGTH = 2.3;
const SHELL_TIME = 0.4, LONG_FLIGHT = 0.6, CYCLE = 5.4;
export const FIRE_AT = 1.5, HIT_AT = FIRE_AT + LONG_FLIGHT; // a hangok is ezekhez igazodnak
const SMOKE = [70, 58, 82];

// Folytonos zaj 0 és 1 között: ettől gomolyog a tűz, nem csak szikrázik
export function turbulence(x, y, z) {
  const s = (q) => q * q * (3 - 2 * q), xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
  const at = (i, j, n) => hash(xi + i + (zi + n) * 57, yi + j + (zi + n) * 113);
  const layer = (n) => (at(0, 0, n) * (1 - fx) + at(1, 0, n) * fx) * (1 - fy) + (at(0, 1, n) * (1 - fx) + at(1, 1, n) * fx) * fy;
  return layer(0) * (1 - fz) + layer(1) * fz;
}

// Egy robbanás fénye. age: a becsapódás óta eltelt idő mp-ben, heat: 0 (parázs) és 1 (fehér izzás) közötti színskála
export function explosion(k, x, v, age, heat, size = 1, seed = 0) {
  if (age < 0 || age > BOOM_LENGTH) return [0, 0, 0];
  const dx = k.x - x, dv = k.v - v, d = Math.hypot(dx, dv), fade = clamp((BOOM_LENGTH - age) / 0.7);
  if (d > 0.95 * size ** 0.5 + 0.1 || (age > 0.95 && d > 0.42 * size + 0.12)) return [0, 0, 0]; // ide már semmi sem ér el
  let c = [0, 0, 0];
  // Füst: a tűz után marad, felfelé és oldalra oszlik
  if (age > 0.35) {
    const r = (0.13 + age * 0.09) * size, puff = turbulence(k.x * 11 + seed, k.v * 11 + age * 1.3, age * 0.9);
    c = mul(SMOKE, clamp((age - 0.35) * 2.5) * fade * clamp(1.25 - Math.hypot(dx, dv + age * 0.035) / r) * (0.25 + puff) * 0.9);
  }
  // Tűzgömb és két késleltetett másodlagos robbanás. A pereme gomolyog, a közepe a legforróbb.
  const blasts = [[0, 0, 0, 1], [0.13, 0.09, -0.03, 0.62], [0.27, -0.1, 0.02, 0.55]];
  for (const [delay, bx, bv, scale] of blasts) {
    const a = age - delay;
    if (a < 0) continue;
    const r = 0.2 * size * scale * (1 - Math.exp(-a * 10)) * (1 + a * 0.15), cool = clamp(1 - a / (1.25 * scale + 0.25));
    const rough = turbulence(k.x * 15 + seed * 3, k.v * 15 + a * 2.6, a * 3.2), q = Math.hypot(dx - bx * size, dv - bv * size + a * 0.03) / (r * (0.72 + 0.56 * rough) + 0.001);
    if (q < 1.15 && cool > 0) {
      const temp = clamp((1.12 - q * 0.62) * cool ** 0.75 + (rough - 0.5) * 0.35), solid = clamp((1.15 - q) * 4) * clamp(cool * 1.9) * (0.45 + 0.55 * clamp(temp * 1.6));
      const f = heat(temp);
      c = c.map((n, i) => n * (1 - solid) + f[i] * solid);
    }
  }
  // Lökéshullám: éles, fehéren izzó éllel és halványodó udvarral
  if (age < 0.9) {
    const wave = age * (1.15 - age * 0.35) * size ** 0.5, gap = wave - d, power = (1 - age / 0.9) ** 1.3;
    const edge = clamp(1 - Math.abs(gap) / 0.032), glow = gap > 0 ? clamp(1 - gap / 0.13) ** 2 * 0.45 : 0;
    c = add(c, mul(mix(heat(0.75), [255, 255, 255], edge * 0.6), Math.max(edge, glow) * power));
  }
  // Szilánkok: ívben repülnek, csóvát húznak, és visszahullanak
  if (age < 1.5) for (let i = 0; i < 12; i++) {
    const angle = (i / 12 + hash(i, seed) * 0.07) * Math.PI * 2, speed = (0.28 + 0.34 * hash(i, seed + 5)) * size ** 0.6;
    for (let j = 0; j < 3; j++) {
      const a = age - j * 0.045;
      if (a < 0) break;
      const run = (1 - Math.exp(-a * 2.2)) / 2.2 * speed * 1.7, near = clamp(1.35 - Math.hypot(dx - Math.cos(angle) * run, dv - Math.sin(angle) * run * 0.8 - a * a * 0.07) / 0.024);
      if (near > 0) c = add(c, mul(heat(0.95 - age * 0.45), near * clamp(1.5 - age) * (1 - j * 0.33)));
    }
  }
  // Első villanás: egy pillanatra minden fehér
  return age < 0.13 ? mix(c, [255, 255, 255], clamp((1 - age / 0.13) * 1.5 * (1.2 - (d * (size > 1.3 ? 1.2 : 3)) / size)) /* a kicsik csak a környezetüket villantják */) : c;
}

// Tank oldalnézetből. A legalsó sor a talaj, fölötte lánctalp, páncéltest, torony és cső, legfelül antenna.
// Minden résznek külön színe van, hogy a formája jól kivehető legyen.
export const MUZZLE = 0.36;
export function tank(k, shift, recoil, body, now) {
  const x = k.x - shift, row = k.fromBottom ?? 0, light = mix(body, [255, 255, 255], 0.35);
  if (row === 1 && x > 0 && x < 0.255) return fract(x * 11 - shift * 22) < 0.5 ? [255, 150, 30] : [38, 22, 6]; // lánctalp, gördülő kerekekkel
  if (row === 2 && x > -0.012 && x < 0.272) return x > 0.235 ? [255, 255, 190] : body; // páncéltest, elöl fényszóró
  if (row === 3 && x > 0.055 && x < 0.17) return light; // torony
  if (row === 3 && x >= 0.17 && x < MUZZLE - recoil) return [205, 225, 255]; // cső
  if (row === 4 && x > 0.06 && x < 0.1) return mul([255, 30, 30], 0.35 + 0.65 * (Math.sin(now * 7) > 0 ? 1 : 0)); // villogó antenna
  return null;
}
// A lövedék ívelt pályán repül; q: 0 (torkolat) és 1 (cél) között
export function shell(k, from, to, q, heat) {
  if (q < 0 || q >= 1) return [0, 0, 0];
  let c = [0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const s = q - i * 0.07;
    if (s < 0) break;
    const x = from.x + (to.x - from.x) * s, v = from.v + (to.v - from.v) * s - Math.sin(Math.PI * s) * 0.05;
    c = add(c, mul(i ? heat(0.7) : [255, 255, 255], clamp(1.5 - Math.hypot(k.x - x, k.v - v) / 0.028) * (1 - i * 0.24)));
  }
  return c;
}
export const muzzleFlash = (k, from, age, heat) => (age >= 0 && age < 0.26 ? mul(mix(heat(0.8), [255, 255, 255], clamp(1 - age / 0.1)), clamp(1.4 - Math.hypot((k.x - from.x - 0.035) * 0.7, k.v - from.v) / 0.075) * (1 - age / 0.26)) : [0, 0, 0]);

export const TANK_LENGTH = HIT_AT + BOOM_LENGTH;
export function tankScene(k, t, p, input) {
  const heat = p.heat, size = p.scale, rowV = k.gunV ?? k.aspect * 0.45;
  const run = p.once ? 0 : Math.floor(t / CYCLE), at = p.once ? t : t - run * CYCLE;
  // Előregördül, megáll, tüzel, visszahúzódik
  const ease = (q) => q * q * (3 - 2 * q), start = p.once ? -0.34 : 0, stop = 0.07;
  const drive = at < 1.2 ? start + (stop - start) * ease(at / 1.2) : at < 4.2 || p.once ? stop : stop * (1 - ease(clamp((at - 4.2) / 1.1)));
  const shots = p.quiet ? [] : [{ from: { x: stop + MUZZLE, v: rowV }, to: { x: 0.7 + 0.18 * hash(run, 4), v: k.aspect * (0.3 + 0.35 * hash(run, 8)) }, age: at - FIRE_AT, flight: LONG_FLIGHT, seed: run + 1, size: size * 1.15 }];
  for (const h of input.hits) shots.push({ from: { x: drive + MUZZLE, v: rowV }, to: h, age: (input.now - h.at) * p.speed, flight: SHELL_TIME, seed: h.tone * 9, size: size * 0.7 });
  const last = Math.min(9, ...shots.filter((s) => s.age >= 0).map((s) => s.age)), recoil = last < 0.4 ? 0.07 * (1 - last / 0.4) : 0;
  const shown = !p.quiet || input.hits.length > 0, hull = shown ? tank(k, drive - recoil * 0.25, recoil, p.body, t) : null;
  // A talaj halványan látszik, a háttér sötét marad, így a tank kiválik
  let c = hull ?? (shown && !p.quiet && (k.fromBottom ?? 1) === 0 ? [26, 15, 5] : [0, 0, 0]);
  for (const s of shots) {
    if (s.age < 0) continue;
    const boom = explosion(k, s.to.x, s.to.v, s.age - s.flight, heat, s.size, s.seed), w = hull ? 0 : clamp(Math.max(...boom) / 160);
    c = c.map((n, i) => Math.min(255, n * (1 - w) + boom[i] * (hull ? 0.35 : 1))); // a tank a robbanás előtt áll
    if (!hull) c = add(c, shell(k, s.from, s.to, s.age / s.flight, heat));
    c = add(c, muzzleFlash(k, s.from, s.age, heat));
  }
  return c;
}

export function boomScene(k, t, p, input) {
  let c = [0, 0, 0];
  const list = input.hits.map((h) => ({ x: h.x, v: h.v, age: (input.now - h.at) * p.speed, seed: h.tone * 9, size: p.scale * 0.75 }));
  if (p.once) list.push({ x: 0.5, v: k.aspect * 0.52, age: t, seed: 1, size: p.scale * 1.9 });
  else if (!p.quiet) { const run = t / 2.5, n = Math.floor(run); list.push({ x: 0.15 + 0.7 * hash(n, 2), v: k.aspect * (0.3 + 0.4 * hash(n, 6)), age: (run - n) * 2.5, seed: n % 50, size: p.scale * (1.1 + 0.5 * hash(n, 1)) }); }
  for (const b of list) c = add(c, explosion(k, b.x, b.v, b.age, p.heat, b.size, b.seed));
  return c;
}
