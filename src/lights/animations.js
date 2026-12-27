// Jelenetek a billentyűzeten: tanklövés és robbanás.
// Hosszegység: a billentyűzet szélessége. A k.x és k.v a billentyű közepe, a k.fromBottom a sora alulról.
import { add, clamp, fract, hash, mix, mul } from './color.js';

export const BOOM_LENGTH = 1.7;
const SHELL_TIME = 0.4, LONG_FLIGHT = 0.55, CYCLE = 4.6;
export const FIRE_AT = 1.5, HIT_AT = FIRE_AT + LONG_FLIGHT; // a hangok is ezekhez igazodnak

// Egy robbanás fénye. age: a becsapódás óta eltelt idő mp-ben, heat: 0 (parázs) és 1 (fehér izzás) közötti színskála
export function explosion(k, x, v, age, heat, size = 1, seed = 0) {
  if (age < 0 || age > BOOM_LENGTH) return [0, 0, 0];
  const d = Math.hypot(k.x - x, k.v - v), rnd = hash(k.id, seed * 91 + 1), flicker = hash(k.id, Math.floor(age * 22) + seed * 7);
  let c = [0, 0, 0];
  // Tűzgömb: gyorsan felfúvódik, majd kívülről befelé hűl ki
  const radius = 0.2 * size * (1 - Math.exp(-age * 9)), cool = clamp(1 - age / 1.3);
  if (d < radius) c = mul(heat(clamp((1 - (d / radius) * 0.75) * cool * 1.25)), cool ** 0.5 * (0.72 + 0.28 * flicker));
  // Lökéshullám
  const wave = age * 0.95 * size ** 0.5, edge = clamp(1 - Math.abs(d - wave) / 0.045);
  if (age < 0.85) c = add(c, mul(heat(0.8), edge * (1 - age / 0.85) ** 1.4));
  // Szétrepülő szilánkok
  if (rnd < 0.3 && age < 1.1) c = add(c, mul(heat(0.65), clamp(1 - Math.abs(d - age * (0.3 + rnd) * size) / 0.03) * (1 - age / 1.1)));
  // Utóparázs
  if (d < 0.17 * size && age > 0.5) c = add(c, mul(heat(0.25), clamp((age - 0.5) * 3) * clamp((BOOM_LENGTH - age) / 0.8) * 0.5 * rnd * (0.4 + 0.6 * flicker)));
  // Első villanás: egy pillanatra minden fehér
  return age < 0.11 ? mix(c, [255, 255, 255], clamp((1 - age / 0.11) * (1.25 - d * 1.3 / size))) : c;
}

// Tank oldalnézetből, a bal alsó sarokban. shift: vízszintes eltolás, recoil: a cső hátrasiklása
const MUZZLE = 0.255;
function tank(k, shift, recoil, travel, body) {
  const x = k.x - shift, row = k.fromBottom ?? 0;
  if (row === 0 && x > -0.01 && x < 0.15) return mul(mix(body, [255, 255, 255], 0.25), fract(x * 14 - travel * 14) < 0.5 ? 0.75 : 0.3); // lánctalp
  if (row === 1 && x > -0.01 && x < 0.17) return body; // páncéltest
  if (row === 2 && x > 0.03 && x < 0.13) return mix(body, [255, 255, 255], 0.15); // torony
  if (row === 2 && x >= 0.13 && x < MUZZLE - recoil) return mul(mix(body, [255, 255, 255], 0.45), 0.8); // cső
  return null;
}
// A lövedék ívelt pályán repül; q: 0 (torkolat) és 1 (cél) között
function shell(k, from, to, q, heat) {
  if (q < 0 || q >= 1) return [0, 0, 0];
  let c = [0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const s = q - i * 0.07;
    if (s < 0) break;
    const x = from.x + (to.x - from.x) * s, v = from.v + (to.v - from.v) * s - Math.sin(Math.PI * s) * 0.06;
    c = add(c, mul(i ? heat(0.7) : [255, 255, 255], clamp(1.5 - Math.hypot(k.x - x, k.v - v) / 0.028) * (1 - i * 0.24)));
  }
  return c;
}
const muzzleFlash = (k, from, age, heat) => (age >= 0 && age < 0.22 ? mul(heat(0.95), clamp(1.3 - Math.hypot((k.x - from.x - 0.03) * 0.8, k.v - from.v) / 0.07) * (1 - age / 0.22)) : [0, 0, 0]);

export const TANK_LENGTH = HIT_AT + BOOM_LENGTH;
export function tankScene(k, t, p, input) {
  const heat = p.heat, size = p.scale, rowV = k.aspect * 0.58; // a cső magassága nagyjából a harmadik sor
  const run = p.once ? 0 : Math.floor(t / CYCLE), at = p.once ? t : t - run * CYCLE;
  // Előregördül, megáll, tüzel, visszahúzódik
  const ease = (q) => q * q * (3 - 2 * q), start = p.once ? -0.3 : 0;
  const drive = at < 1.1 ? start + (0.1 - start) * ease(at / 1.1) : at < 3.4 || p.once ? 0.1 : 0.1 * (1 - ease(clamp((at - 3.4) / 1.1)));
  const shots = p.quiet ? [] : [{ from: { x: 0.1 + MUZZLE, v: rowV }, to: { x: 0.62 + 0.3 * hash(run, 4), v: k.aspect * (0.2 + 0.55 * hash(run, 8)) }, age: at - FIRE_AT, flight: LONG_FLIGHT, seed: run + 1, size }];
  for (const h of input.hits) shots.push({ from: { x: drive + MUZZLE, v: rowV }, to: h, age: (input.now - h.at) * p.speed, flight: SHELL_TIME, seed: h.tone, size: size * 0.7 });
  const last = Math.min(9, ...shots.filter((s) => s.age >= 0).map((s) => s.age)), recoil = last < 0.35 ? 0.05 * (1 - last / 0.35) : 0;
  let c = (p.quiet && !input.hits.length ? null : tank(k, drive - recoil * 0.3, recoil, drive, p.body)) ?? mul(p.body, 0.025);
  for (const s of shots) {
    if (s.age < 0) continue;
    c = add(c, muzzleFlash(k, s.from, s.age, heat));
    c = add(c, shell(k, s.from, s.to, s.age / s.flight, heat));
    const boom = explosion(k, s.to.x, s.to.v, s.age - s.flight, heat, s.size, s.seed), w = clamp(Math.max(...boom) / 180);
    c = c.map((n, i) => Math.min(255, n * (1 - w) + boom[i]));
  }
  return c;
}

export function boomScene(k, t, p, input) {
  let c = mul(p.heat(0.1), p.quiet ? 0 : 0.04);
  const list = input.hits.map((h) => ({ x: h.x, v: h.v, age: (input.now - h.at) * p.speed, seed: h.tone, size: p.scale * 0.8 }));
  if (p.once) list.push({ x: 0.5, v: k.aspect * 0.5, age: t, seed: 1, size: p.scale * 1.9 });
  else if (!p.quiet) for (let i = 0; i < 2; i++) { const run = t / 2.4 + i * 0.5, n = Math.floor(run); list.push({ x: 0.08 + 0.84 * hash(n, i + 2), v: k.aspect * (0.15 + 0.7 * hash(n, i + 6)), age: (run - n) * 2.4, seed: n + i * 13, size: p.scale * (0.8 + 0.7 * hash(n, i)) }); }
  for (const b of list) c = add(c, explosion(k, b.x, b.v, b.age, p.heat, b.size, b.seed));
  return c;
}
