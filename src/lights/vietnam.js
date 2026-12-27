// Vietnámi háború: három jelenet. Helikopterek a naplementében, éjszakai dzsungelharc esőben, napalm hajnalban.
// Folytonos térben rajzol (x: 0..1, y: billentyűsor alulról), és billentyűnként több pontból átlagol, így a mozgás sima.
import { add, clamp, fract, hash, mix, mul } from './color.js';
import { BOOM_LENGTH, explosion, turbulence } from './animations.js';

const ease = (q) => { const s = clamp(q); return s * s * (3 - 2 * s); };
const bell = (d, w) => Math.exp(-((d / w) ** 2));
const FIRES = [[26, 3, 0], [170, 24, 0], [255, 84, 0], [255, 176, 20], [255, 246, 200]];
const fire = (u) => { const p = clamp(u) * 4, i = Math.min(3, Math.floor(p)); return mix(FIRES[i], FIRES[i + 1], p - i); };
const over = (c, top) => { const w = clamp(Math.max(top[0], top[1], top[2]) / 170); return c.map((v, i) => Math.min(255, v * (1 - w) + top[i])); };

function sampled(k, s, pixel) {
  const row = k.fromBottom ?? 0, width = k.w ?? 0.042, n = Math.max(2, Math.min(8, Math.round(width / 0.021))), c = [0, 0, 0];
  for (let i = 0; i < n; i++) for (const dy of [-0.24, 0.24]) { const q = pixel(s, k.x + ((i + 0.5) / n - 0.5) * width * 0.9, row + dy); for (let j = 0; j < 3; j++) c[j] += Math.max(0, Math.min(255, q[j])) / (n * 2); }
  return c;
}
// A pillanat közös adatai; egy képhez egyszer számolódnak
function memo(make) {
  let last = null;
  return (k, t, p, input, length) => {
    if (last && last.t === t && last.ramp === p.ramp && last.aspect === k.aspect && last.hits === input.hits && last.inputNow === input.now) return last;
    const top = k.top ?? 5, at = p.once ? t : t % length;
    const hits = input.hits.map((h) => ({ x: h.x, v: h.v, y: (1 - h.v / k.aspect) * (top + 1) - 0.5, tone: h.tone, age: (input.now - h.at) * p.speed })).filter((h) => h.age >= 0 && h.age < BOOM_LENGTH + 0.4);
    last = { t, at, top, ramp: p.ramp, aspect: k.aspect, r: k.aspect / (top + 1), hits, inputNow: input.now, size: p.scale, fade: p.once ? clamp(t / 0.6) * clamp((length - t) / 1.4) : 1 };
    last.hits0 = input.hits; Object.assign(last, make(last)); last.hits = input.hits; last.typed = hits;
    return last;
  };
}
// Pálma: hajló törzs és lecsüngő levelek. 0 és 1 közötti fedés.
function palm(x, y, px, height, sway) {
  const lean = (yy) => px + 0.012 * (yy / height) ** 2 + sway * 0.006 * (yy / height) ** 2;
  if (y < height && Math.abs(x - lean(y)) < 0.0085) return 1;
  const dx = x - lean(height), a = Math.abs(dx) / 0.062;
  return a < 1 && Math.abs(y - (height + 0.35 - a * a * 1.7 + sway * 0.12 * dx * 16)) < 0.5 - a * 0.22 ? 1 : 0;
}
// Fénycsík két pont között mozgó lövedékhez: q a hegye, len a csóvája
function streak(s, x, y, a, b, q, len, thick = 0.014) {
  if (q < 0 || q > 1 + len) return 0;
  const dx = b.x - a.x, dy = (b.y - a.y) * s.r, l2 = dx * dx + dy * dy, u = ((x - a.x) * dx + (y - a.y) * s.r * dy) / l2, back = q - u;
  if (u < 0 || u > 1 || back < -0.02 || back > len) return 0;
  return clamp(1.5 - Math.hypot(x - a.x - dx * u, (y - a.y) * s.r - dy * u) / thick) * (1 - Math.max(0, back) / len);
}

/* ---------- Helikopterek a naplementében ---------- */
export const HUEY_LENGTH = 15;
export const HUEY_CUES = [...Array.from({ length: 13 }, (_, i) => [i, i < 2 || i > 10 ? 'rotorfar' : 'rotor']), [4.4, 'burst'], [5.1, 'hit'], [7.3, 'burst'], [8, 'hit'], [8.3, 'hit']];
const FLIGHT = [[0, 3.3, 2.1], [2.6, 4.05, 1.35], [4.7, 2.95, 1.75]], BURSTS = [[0, 4.4], [0, 5.9], [1, 7.3], [2, 8.9]];
const hueys = memo((s) => {
  const list = FLIGHT.map(([delay, y, size], i) => ({ x: -0.22 + (s.at - delay) * 0.15, y: Math.min(s.top - 0.75, y) + 0.16 * Math.sin(s.at * 1.7 + i * 2), size, tilt: 1.5 + 0.8 * Math.sin(s.at * 0.8 + i), i }));
  const shots = [], blasts = [];
  for (const [who, from] of BURSTS) {
    const h = list[who], a = s.at - from; if (a < 0 || a > 2.6) continue;
    for (let j = 0; j < 8; j++) { const age = a - j * 0.085; if (age < 0) continue; const x0 = -0.22 + (from + j * 0.085 - FLIGHT[who][0]) * 0.15; shots.push({ a: { x: x0 + 0.01, y: h.y - 0.3 }, b: { x: x0 + 0.17 + 0.035 * hash(j, who), y: 0.7 }, q: age / 0.34 }); }
    if (a > 0.36) blasts.push({ x: -0.22 + (from + 0.3 - FLIGHT[who][0]) * 0.15 + 0.19, age: a - 0.36, seed: from });
  }
  return { list, shots, blasts, sway: Math.sin(s.at * 1.3) + 0.4 * Math.sin(s.at * 3.1) };
});
function hueyPixel(s, x, y) {
  const horizon = 1.45, sunX = 0.47, up = clamp((y - horizon) / (s.top - horizon + 0.3));
  // Ég: a láthatárnál izzik, fölfelé lilába hűl; vékony felhősávok
  const sky = (yy) => { const u = clamp((yy - horizon) / (s.top - horizon + 0.3)); return mul(s.ramp(1 - u ** 0.8), 0.8 + 0.3 * turbulence(x * 5 + s.at * 0.05, yy * 1.9, 2)); };
  const sun = clamp(2.2 - Math.hypot(x - sunX, (y - 2.05) * s.r) / 0.032);
  let c = y >= horizon ? add(sky(y), mul(s.ramp(1), 0.55 * bell(Math.hypot(x - sunX, (y - 2) * s.r), 0.12))) : null;
  if (c) c = mix(c, [255, 240, 170], clamp(sun));
  else { // folyó: a visszatükröződő ég, a nap alatt csillogó híd
    const ripple = 0.5 + 0.5 * Math.sin(x * 95 + Math.sin(s.at * 1.8 + y * 5) * 3 + s.at * 2.4), glitter = bell(x - sunX, 0.055 + 0.05 * (horizon - y)) * (0.35 + 0.65 * ripple);
    c = add(mul(sky(2 * horizon - y), 0.22 + 0.2 * ripple), mul([255, 190, 90], glitter));
  }
  // Túlparti fák sötét sávja, benne a becsapódások
  if (y > 0.95 && y < 1.75 + 0.35 * turbulence(x * 24, 1, 4)) c = mul(c, 0.12);
  for (const b of s.blasts) { const g = bell(x - b.x, 0.03 + 0.03 * b.age) * bell(y - 1.1 - b.age * 0.9, 0.6 + 0.6 * b.age) * clamp(1.6 - b.age); c = mix(c, fire(0.95 - b.age * 0.5), clamp(g * 1.3)); }
  // Helikopterek: fekete sziluettek, a rotor villódzó csíkja, helyzetjelzők
  for (const h of s.list) {
    const u = (x - h.x) / h.size, w = (y - h.y) / (0.6 + h.size * 0.32) + u * h.tilt * 1.2, far = Math.abs(u) > 0.13 || Math.abs(w) > 1.4; if (far) continue;
    const cabin = (u / 0.037) ** 2 + (w / 0.58) ** 2 < 1, boom = u > -0.105 && u < 0 && Math.abs(w - 0.05) < 0.3, fin = u > -0.112 && u < -0.09 && w > 0 && w < 0.85, skid = Math.abs(u) < 0.034 && Math.abs(w + 0.8) < 0.16;
    if (cabin || boom || fin || skid) c = [2, 1, 3];
    const spin = Math.sin(s.t * 17 + h.i * 2), reach = 0.014 + 0.07 * Math.abs(spin); // a két lapát látszó hossza lüktet
    if (Math.abs(w - 0.95) < 0.4 && Math.abs(u) < 0.085) c = Math.abs(u) < reach ? mix(c, [10, 6, 12], 0.9) : mix(c, [255, 225, 190], 0.45);
    if (Math.hypot(u + 0.1, w * s.r - 0.02) < 0.014 && fract(s.at * 1.4 + h.i * 0.3) < 0.35) c = [255, 20, 20];
    if (Math.hypot(u - 0.03, w * s.r) < 0.012) c = add(c, [30, 120, 60]);
  }
  for (const m of s.shots) { const g = streak(s, x, y, m.a, m.b, m.q, 0.3); if (g > 0) c = mix(c, g > 0.75 ? [255, 235, 190] : [255, 40, 10], g); }
  if (palm(x, y, 0.05, 3.5, s.sway) || palm(x, y, 0.135, 2.5, s.sway * 0.8) || palm(x, y, 0.955, 3.1, s.sway * 1.1)) c = [3, 4, 3];
  return c;
}
export function hueyScene(k, t, p, input) {
  const s = hueys(k, t, p, input, HUEY_LENGTH); let c = sampled(k, s, hueyPixel);
  for (const h of s.typed) c = over(c, explosion(k, h.x, h.v, h.age - 0.12, fire, 0.5 * s.size, h.tone * 9)); // a fedélzeti lövész odacsap
  return mul(c, s.fade);
}

/* ---------- Dzsungelharc: monszun, éjszaka ---------- */
export const JUNGLE_LENGTH = 16;
const VOLLEYS = [[1.4, 0], [2.5, 1], [3.5, 0], [4.3, 1], [5.2, 0], [7.4, 1], [8.3, 0], [8.7, 1], [9.9, 0], [10.6, 1], [11.6, 0], [12.7, 1], [13.6, 0]], STRIKES = [0.7, 6.1, 12.1], FLARE = 6.6;
export const JUNGLE_CUES = [...Array.from({ length: 15 }, (_, i) => [i, 'rain']), ...STRIKES.map((t) => [t + 0.25, 'thunder']), ...VOLLEYS.map(([t]) => [t, 'burst']), [FLARE - 0.4, 'flare']];
const jungle = memo((s) => {
  const shots = [], muzzles = [];
  VOLLEYS.forEach(([from, side], n) => {
    const a = s.at - from; if (a < 0 || a > 1.5) return;
    const y0 = 1.15 + 1.5 * hash(n, 3), x0 = 0.03 + 0.1 * hash(n, 5), start = { x: side ? 1 - x0 : x0, y: y0 };
    for (let j = 0; j < 6; j++) {
      const age = a - j * 0.105; if (age < 0) continue;
      shots.push({ a: start, b: { x: side ? -0.05 : 1.05, y: y0 + (hash(n, j + 20) - 0.4) * 2.6 }, q: age / 0.5, side });
      if (age < 0.06) muzzles.push({ ...start, side });
    }
  });
  let storm = 0; for (const b of STRIKES) { const a = s.at - b; if (a >= 0 && a < 0.75) storm = Math.max(storm, a < 0.09 ? 1 : a < 0.2 ? 0.25 : 0.85 * Math.exp(-(a - 0.2) * 6)); }
  const f = s.at - FLARE, flare = f >= 0 && f < 8 ? { x: 0.52 + 0.05 * Math.sin(f * 1.1) - 0.012 * f, y: s.top + 0.7 - f * 0.52, power: clamp(f / 0.5) * clamp((8 - f) / 1.6) * (0.85 + 0.15 * Math.sin(f * 23) * Math.sin(f * 9)) } : null;
  return { shots, muzzles, storm, flare, wind: s.at * 0.35 + 0.5 * Math.sin(s.at * 0.7) };
});
function junglePixel(s, x, y) {
  // Lombozat három rétegben; a szél mozgatja, a fényforrások elölről világítják meg
  const leaf = turbulence(x * 13 + s.wind, y * 0.95, 1 + s.at * 0.12), near = turbulence(x * 27 - s.wind * 0.6, y * 1.7 + 4, 5), depth = clamp(leaf * 0.75 + near * 0.55 - 0.18);
  let c = mul(s.ramp(0.05 + 0.5 * depth), 0.05 + 0.34 * depth ** 1.4), lit = [0, 0, 0];
  if (s.flare) { const d = Math.hypot(x - s.flare.x, (y - s.flare.y) * s.r); lit = add(lit, mul([255, 226, 150], s.flare.power * (0.95 * bell(d, 0.17) + 0.4 * bell(d, 0.42)))); }
  for (const m of s.muzzles) lit = add(lit, mul(m.side ? [150, 255, 130] : [255, 190, 90], 0.8 * bell(Math.hypot(x - m.x, (y - m.y) * s.r), 0.085)));
  c = add(c, lit.map((v, i) => v * (0.12 + 0.75 * depth) * [0.75, 1, 0.55][i]));
  // Pálmatörzsek és nagy levelek feketén az előtérben
  const wind = Math.sin(s.at * 1.5) * 1.3;
  if (palm(x, y, 0.26, 4, wind) || palm(x, y, 0.79, 3.4, wind * 0.8)) c = add(mul(c, 0.1), mul(lit, 0.07));
  // Eső: ferde csíkok két távolságban
  for (const [cols, speed, power] of [[46, 9, 0.34], [71, 13, 0.2]]) { const u = x * cols + y * 0.55, n = Math.floor(u), drop = fract(y * 0.24 + s.at * speed * 0.13 + hash(n, cols) * 7); if (hash(n, cols + 3) > 0.35 && drop < 0.16) c = add(c, mul([110, 150, 200], power * (1 - drop / 0.16) * (1 + s.storm))); }
  // Szentjánosbogarak a csendesebb sarkokban
  const cell = Math.floor(x * 19) + Math.floor(y) * 31; if (y < 2.5 && hash(cell, 8) > 0.86) c = add(c, mul([190, 255, 60], 0.5 * Math.max(0, Math.sin(s.at * 1.6 + cell)) ** 6));
  if (s.storm) c = mix(c, add(mul([150, 175, 255], 0.35 + 0.65 * (y / s.top)), mul(c, 0.4)), s.storm * (0.8 - 0.35 * depth)); // villám: a lomb sziluettje kirajzolódik
  for (const m of s.shots) { const g = streak(s, x, y, m.a, m.b, m.q, 0.17, 0.017); if (g > 0) c = mix(c, g > 0.9 ? [255, 255, 225] : s.ramp(m.side ? 1 : 0.75), g); }
  for (const m of s.muzzles) { const g = bell(Math.hypot(x - m.x, (y - m.y) * s.r), 0.026); c = mix(c, [255, 250, 210], clamp(g * 1.3)); }
  if (s.flare) { const d = Math.hypot(x - s.flare.x, (y - s.flare.y) * s.r); c = mix(c, [255, 252, 225], clamp(1.7 - d / 0.02) * s.flare.power); if (y > s.flare.y && y < s.flare.y + 2.4) c = add(c, mul([120, 110, 95], s.flare.power * bell(x - s.flare.x - 0.012 * (y - s.flare.y), 0.013) * (1 - (y - s.flare.y) / 2.4))); }
  // Leütés: torkolattűz a billentyűnél, és nyomjelző indul onnan a távolabbi szél felé
  for (const h of s.typed) { if (h.age < 0.9) { const right = h.x < 0.5, g = streak(s, x, y, h, { x: right ? 1.05 : -0.05, y: h.y + (h.tone - 0.4) * 1.6 }, h.age / 0.4, 0.2, 0.016); c = mix(c, right ? s.ramp(0.75) : s.ramp(1), g); c = mix(c, [255, 240, 190], clamp(1.4 * bell(Math.hypot(x - h.x, (y - h.y) * s.r), 0.03) * Math.exp(-h.age * 11))); } }
  return c;
}
export function jungleScene(k, t, p, input) { const s = jungle(k, t, p, input, JUNGLE_LENGTH); return mul(sampled(k, s, junglePixel), s.fade); }

/* ---------- Napalm hajnalban ---------- */
export const NAPALM_LENGTH = 14;
const DROP = 2.7, RUN = 1.5, JETS = [[1.1, 4.7], [1.55, 3.9]];
export const NAPALM_CUES = [[0, 'crickets'], [0.45, 'jet'], [0.95, 'jet'], [DROP, 'napalm'], [DROP + 0.45, 'napalm'], [DROP + 0.95, 'napalm'], [DROP + 2.4, 'burning'], [DROP + 4.4, 'burning'], [DROP + 6.4, 'burning']];
const napalm = memo((s) => {
  const jets = JETS.map(([from, y]) => ({ q: (s.at - from) / 0.95, y: Math.min(s.top - 0.2, y) })).map((j) => ({ ...j, x: -0.15 + j.q * 1.45 })), front = (s.at - DROP) / RUN;
  const cans = [0, 1, 2, 3].map((i) => { const a = s.at - 1.75 - i * 0.17; return { x: 0.14 + i * 0.21 + a * 0.12, y: 3.9 - a * a * 3.3, turn: a * 11, on: a > 0 && a < 0.95 }; });
  const glow = clamp((s.at - DROP) / 0.8) * (1 - 0.8 * ease((s.at - DROP - 3.5) / 7));
  const embers = []; if (s.at > DROP) for (let i = 0; i < 26; i++) { const life = 2.2 + hash(i, 4) * 1.6, a = (s.at - DROP + hash(i, 1) * life) % life, x = 0.08 + 0.88 * hash(i, 2 + Math.floor((s.at - DROP) / life)); if ((s.at - DROP) > a) embers.push({ x: x + 0.02 * Math.sin(a * 4 + i), y: 0.9 + a * 1.9, power: (1 - a / life) * glow }); }
  return { jets, cans, front, glow, embers, sway: Math.sin(s.at * 1.1) + (s.glow ?? 0) };
});
function napalmPixel(s, x, y) {
  const up = clamp((y - 1.2) / (s.top - 1)), { at } = s;
  // Hajnali ég a saját színeivel; a tűz alulról átfesti
  let c = mul(s.ramp(0.75 * (1 - up)), 0.42 + 0.2 * turbulence(x * 4 + at * 0.04, y * 1.4, 3));
  c = add(c, mul([255, 88, 12], s.glow * (0.5 - 0.35 * up)));
  // Reggeli pára a fák között
  if (y < 2.6) c = add(c, mul(s.ramp(0.85), 0.16 * bell(y - 1.7, 0.6) * turbulence(x * 9 + at * 0.25, y, 7) * (1 - s.glow)));
  // Fekete füst: a tűzfal mögött gomolyog fel, jobbra dől
  const born = at - DROP - x * RUN * 0.85; // ennyi ideje ég ez az oszlop
  if (born > 0.35) { const d = clamp((born - 0.35) * 0.8) * clamp((y - 1.7) / 1.3) * clamp((born * 2.6 + 1.6 - y) / 1.4) * clamp(1.5 * turbulence(x * 11 - at * 0.5, y * 0.9 - at * 1.15, at * 0.45) - 0.18) * (1 - 0.6 * ease((born - 5) / 4)); c = mix(c, add([13, 9, 11], mul([190, 62, 6], s.glow * clamp((4.2 - y) / 3) * 0.55)), clamp(d * 1.5)); }
  // Dzsungel sávja és a pálmák
  const canopy = 1.35 + 0.65 * turbulence(x * 19, 2, 6), tree = y < canopy || palm(x, y, 0.2, 3, s.sway) || palm(x, y, 0.45, 2.6, s.sway * 0.8) || palm(x, y, 0.7, 3.2, s.sway * 1.1) || palm(x, y, 0.93, 2.5, s.sway);
  if (tree) c = add(mul(s.ramp(1), 0.05 + 0.13 * turbulence(x * 28, y * 2, 1) * (1 - s.glow)), mul([90, 26, 2], s.glow * 0.7));
  // Tűzfal: gyújtáskor magasra csap, aztán gomolyogva ég tovább
  if (born > 0) {
    const height = 1.2 + 4.8 * Math.sin(Math.PI * clamp(born / 1.5) ** 0.6) * clamp(1.5 - born) ** 0.4 + 2.1 * clamp(born / 0.8) * (1 - 0.72 * ease((born - 2.5) / 7)), lick = turbulence(x * 15 + 2, y * 0.75 - at * 3.1, at * 1.25), curl = turbulence(x * 31, y * 1.5 - at * 4.6, at * 2);
    const body = clamp((height * (0.55 + 0.75 * lick) - y) * 0.95) * clamp(1.12 - born / 11), heat = clamp(0.3 + 0.3 * body + 0.5 * (curl - 0.45) - 0.045 * y + 0.4 * Math.exp(-born * 3.2) + 0.12 * lick);
    if (body > 0.02) c = mix(c, fire(heat), clamp(body * 1.7));
    if (born < 0.22) c = mix(c, [255, 250, 220], clamp(1 - born / 0.22) * bell(y - 1.2, 2.2) * 0.75); // a haladó gyújtás éle
  }
  // Gépek: villámgyors sziluett, két utánégető csóvával; a tartályok pörögve hullanak
  for (const j of s.jets) if (j.q > -0.1 && j.q < 1.3) {
    const u = x - j.x, w = (y - j.y) * s.r, trail = u < -0.03 && u > -0.42 ? clamp(1.5 - Math.abs(w) / (0.011 + 0.02 * -u)) * (1 + u / 0.42) : 0;
    if (trail > 0) c = add(c, mul(u > -0.13 ? [255, 170, 80] : [120, 110, 130], trail * (u > -0.13 ? 1 : 0.5)));
    if (u > -0.05 && u < 0.045 && Math.abs(w) < 0.011 + 0.016 * clamp((0.02 - u) / 0.05)) c = [190, 205, 215];
    if (Math.hypot(u + 0.045, w) < 0.016) c = [255, 245, 215];
  }
  for (const q of s.cans) if (q.on) { const dx = x - q.x, dy = (y - q.y) * s.r, l = dx * Math.cos(q.turn) + dy * Math.sin(q.turn), m = -dx * Math.sin(q.turn) + dy * Math.cos(q.turn); if (Math.abs(l) < 0.024 && Math.abs(m) < 0.012) c = [225, 230, 235]; }
  for (const e of s.embers) { const d = Math.hypot(x - e.x, (y - e.y) * s.r); if (d < 0.02) c = add(c, mul([255, 150, 40], e.power * clamp(1.4 - d / 0.0125))); }
  return c;
}
export function napalmScene(k, t, p, input) {
  const s = napalm(k, t, p, input, NAPALM_LENGTH); let c = sampled(k, s, napalmPixel);
  for (const h of s.typed) c = over(c, explosion(k, h.x, h.v, h.age, fire, 0.75 * s.size, h.tone * 9));
  return mul(c, p.once ? s.fade : clamp(s.at / 0.8) * clamp((NAPALM_LENGTH - s.at) / 1.2));
}
