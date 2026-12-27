// Nagyobb jelenetek: tankpárbaj, légicsapás, aknamező és atombomba. Az időzítések mp-ben értendők.
import { add, clamp, fract, hash, mix, mul } from './color.js';
import { BOOM_LENGTH, explosion, muzzleFlash, shell, tank, turbulence, MUZZLE } from './animations.js';

const ease = (q) => { const s = clamp(q); return s * s * (3 - 2 * s); };
const scale = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
// Robbanást tesz a kép fölé úgy, hogy a fényes tűz eltakarja, ami mögötte van
function over(c, boom) {
  const w = clamp(Math.max(boom[0], boom[1], boom[2]) / 160);
  return [Math.min(255, c[0] * (1 - w) + boom[0]), Math.min(255, c[1] * (1 - w) + boom[1]), Math.min(255, c[2] * (1 - w) + boom[2])];
}
const typed = (c, k, p, input, size = 0.55) => input.hits.reduce((sum, h) => over(sum, explosion(k, h.x, h.v, (input.now - h.at) * p.speed, p.heat, size * p.scale, h.tone * 9)), c);
const ground = (k) => ((k.fromBottom ?? 1) === 0 ? [26, 15, 5] : [0, 0, 0]);

/* ---------- Tankpárbaj ---------- */
const DUEL_SHOTS = [1.4, 2.4, 3.4, 4.4, 5.4], DUEL_FLIGHT = 0.42, DUEL_CYCLE = 9.5;
export const DUEL_LENGTH = 8.6;
export const DUEL_CUES = DUEL_SHOTS.flatMap((t) => [[t, 'shot'], [t + DUEL_FLIGHT, t === 5.4 ? 'boom' : 'hit']]);
export function duelScene(k, t, p, input) {
  const run = p.once ? 1 : Math.floor(t / DUEL_CYCLE), at = p.once ? t : t - run * DUEL_CYCLE, gunV = k.gunV ?? k.aspect * 0.45;
  const leftWins = hash(run, 21) < 0.5, killed = DUEL_SHOTS[4] + DUEL_FLIGHT, colors = [p.body, [45, 120, 255]];
  const shooter = (i) => (i === 4 ? (leftWins ? 0 : 1) : i % 2);
  const place = (side) => { // előregördülés, a végén a győztes kihajt
    const winner = (side === 0) === leftWins;
    return -0.4 + 0.43 * ease(at / 1.15) - (winner && at > 7.2 ? 0.45 * ease((at - 7.2) / 1.3) : 0);
  };
  let c = ground(k), hull = false;
  for (const side of [0, 1]) {
    if ((side === 0) !== leftWins && at > killed + 0.12) { // a vesztes füstölgő roncsa
      const x = side ? 1 - k.x : k.x, row = k.fromBottom ?? 0;
      if ((row === 1 || row === 2) && x > 0.03 && x < 0.27) { c = scale(p.heat(0.15 + 0.3 * turbulence(k.x * 14, k.v * 14, at * 2)), 0.5 * clamp((DUEL_LENGTH - at) / 1.5)); hull = true; }
      continue;
    }
    const mirror = side ? { ...k, x: 1 - k.x } : k;
    const own = DUEL_SHOTS.filter((s, i) => shooter(i) === side && at >= s).at(-1), since = own === undefined ? 9 : at - own, recoil = since < 0.4 ? 0.07 * (1 - since / 0.4) : 0;
    const hurt = DUEL_SHOTS.some((s, i) => shooter(i) !== side && at >= s + DUEL_FLIGHT && at < s + DUEL_FLIGHT + 0.16);
    const body = tank(mirror, place(side) - recoil * 0.25, recoil, colors[side], at);
    if (body) { c = hurt ? mix(body, [255, 255, 255], 0.75) : body; hull = true; }
  }
  DUEL_SHOTS.forEach((s, i) => {
    if (at < s) return;
    const side = shooter(i), last = i === 4, from = { x: 0.03 + MUZZLE, v: gunV }, to = { x: last ? 0.85 : 0.8, v: gunV + 0.02 }, flip = (q) => (side ? 1 - q : q);
    const view = side ? { ...k, x: 1 - k.x } : k;
    if (!hull) c = add(c, shell(view, from, to, (at - s) / DUEL_FLIGHT, p.heat));
    c = add(c, muzzleFlash(view, from, at - s, p.heat));
    const boom = explosion(k, flip(to.x), to.v, at - s - DUEL_FLIGHT, p.heat, (last ? 1.5 : 0.42) * p.scale, run + i);
    c = over(c, last || !hull ? boom : scale(boom, 0.5));
  });
  return typed(c, k, p, input);
}

/* ---------- Légicsapás ---------- */
const AIR_CYCLE = 6.2, PASS = 3.2, FALL = 0.5, BOMBS = 7;
const dropAt = (i) => 0.5 + i * 0.36;
export const AIR_LENGTH = 5.6;
export const AIR_CUES = [[0, 'plane'], ...Array.from({ length: BOMBS }, (_, i) => [dropAt(i) + FALL, i % 3 === 2 ? 'boom' : 'hit'])];
export function airScene(k, t, p, input) {
  const run = p.once ? 0 : Math.floor(t / AIR_CYCLE), at = p.once ? t : t - run * AIR_CYCLE, row = k.fromBottom ?? 0, top = k.top ?? 5;
  const planeX = (q) => -0.24 + (q / PASS) * 1.5, x = k.x - planeX(at), skyV = k.aspect * (1 - (top - 0.5) / (top + 1));
  // Keresőfények pásztázzák az eget
  let c = row === 0 ? [20, 18, 10] : [0, 0, 6];
  for (const [base, phase] of [[0.22, 0], [0.74, 2.1]]) {
    const beam = base + Math.sin(t * 0.8 + phase) * 0.8 * (k.aspect - k.v), near = clamp(1 - Math.abs(k.x - beam) / (0.016 + (k.aspect - k.v) * 0.12));
    if (row > 0) c = add(c, mul([60, 75, 110], near * 0.75));
  }
  // Repülő: törzs, pilótafülke, függőleges vezérsík, villogó fények
  if (row === top - 1 && x > 0 && x < 0.21) c = x > 0.17 ? [255, 255, 255] : x > 0.12 ? [90, 200, 255] : p.body;
  else if (row === top && x > -0.01 && x < 0.045) c = mix(p.body, [255, 255, 255], 0.3);
  else if (row === top && x > 0.09 && x < 0.13) c = fract(at * 3) < 0.5 ? [255, 20, 20] : [50, 5, 5];
  else if (row === top - 1 && x > -0.14 && x <= 0) c = add(c, mul(p.heat(0.6), clamp(1 + x / 0.14) * (0.5 + 0.5 * turbulence(k.x * 20, 0, at * 14)))); // hajtómű lángja
  for (let i = 0; i < BOMBS; i++) {
    const age = at - dropAt(i);
    if (age < 0 || age > FALL + BOOM_LENGTH) continue;
    const bx = planeX(dropAt(i)) + 0.08 + age * 0.12, tx = planeX(dropAt(i)) + 0.08 + FALL * 0.12, tv = k.aspect * (0.72 + 0.2 * hash(i, run + 3));
    if (age < FALL) { const v = skyV + (tv - skyV) * (age / FALL) ** 1.7, d = Math.hypot(k.x - bx, (k.v - v) * 0.8); c = add(c, mul([255, 240, 200], clamp(1.4 - d / 0.024))); } else c = over(c, explosion(k, tx, tv, age - FALL, p.heat, (i % 3 === 2 ? 0.95 : 0.62) * p.scale, i + run * 7));
  }
  for (const h of input.hits) { // leütésre is hull egy bomba
    const age = (input.now - h.at) * p.speed;
    if (age < 0.25) c = add(c, mul([255, 240, 200], clamp(1.4 - Math.hypot(k.x - h.x, k.v - h.v * (age / 0.25) ** 1.6) / 0.026)));
    else c = over(c, explosion(k, h.x, h.v, age - 0.25, p.heat, 0.7 * p.scale, h.tone * 9));
  }
  return c;
}

/* ---------- Aknamező ---------- */
const MINE_CYCLE = 9, SWEEP = 2.2, BLAST = 3, CHAIN = 1.5; // CHAIN: mp a billentyűzet szélességére
export const MINES_LENGTH = 7.2;
export const MINES_CUES = [[0, 'beep'], [0.55, 'beep'], [1.1, 'beep'], [1.65, 'beep'], [BLAST, 'boom'], [BLAST + 0.35, 'hit'], [BLAST + 0.7, 'boom'], [BLAST + 1.05, 'hit']];
let field = { keys: null, epoch: null, mines: [] };
export const isMine = (id, epoch) => hash(id, epoch * 3 + 11) < 0.13;
function mineField(keys, epoch) {
  if (field.keys !== keys || field.epoch !== epoch) field = { keys, epoch, mines: keys.filter((k) => isMine(k.id, epoch)) };
  return field.mines;
}
export function minesScene(k, t, p, input) {
  const epoch = p.once ? 4 : Math.floor(t / MINE_CYCLE), at = p.once ? t : t - epoch * MINE_CYCLE, mines = mineField(input.keys ?? [], epoch);
  let c = scale([26, 38, 8], 0.35 + 0.65 * turbulence(k.x * 9, k.v * 9, epoch)), gone = false;
  const booms = [], first = mines[Math.floor(hash(epoch, 5) * mines.length)];
  if (first) for (const m of mines) { // egy akna felrobban, és láncban viszi a többit
    const d = Math.hypot(m.x - first.x, m.v - first.v);
    if (p.once || d < 0.3) booms.push([m, at - BLAST - d * CHAIN, m === first ? 1.1 : 0.7]);
  }
  for (const h of input.hits) {
    const age = (input.now - h.at) * p.speed, hit = mines.find((m) => m.id === h.id);
    if (hit) for (const m of mines) { const d = Math.hypot(m.x - hit.x, m.v - hit.v); if (d < 0.2) booms.push([m, age - d * CHAIN, m === hit ? 1.25 : 0.7]); }
    else if (age < 0.7) { const ring = clamp(1 - Math.abs(Math.hypot(k.x - h.x, k.v - h.v) - age * 0.16) / 0.03); c = add(c, mul([30, 255, 90], ring * (1 - age / 0.7))); } // tiszta terület
  }
  for (const [m, age] of booms) if (m.id === k.id && age > 0) gone = true;
  if (!gone && isMine(k.id, epoch)) { // élesített akna: a detektor elhaladtakor felfénylik, utána pislog
    const seen = at - k.x * SWEEP, blink = fract(t * 1.1 + hash(k.id, 2));
    if (seen > 0) c = mix(c, [255, 12, 8], clamp(Math.max(1 - seen / 0.8, blink < 0.22 ? 1 : 0.28)));
  }
  const scan = at / SWEEP - k.x;
  if (scan > -0.02 && scan < 0.13) c = add(c, mul([70, 255, 120], (1 - Math.max(0, scan) / 0.13) ** 2 * 0.8));
  for (const [m, age, size] of booms) if (age >= 0) c = over(c, explosion(k, m.x, m.v, age, p.heat, size * p.scale, m.id));
  return c;
}

/* ---------- Atombomba ---------- */
export const NUKE_HIT = 3.4, NUKE_LENGTH = 11;
export const NUKE_CUES = [[0, 'siren'], [1, 'siren'], [2, 'siren'], [3, 'whistle'], [NUKE_HIT, 'nuke']];
const DIGITS = { 3: ['111', '001', '011', '001', '111'], 2: ['111', '001', '111', '100', '111'], 1: ['010', '110', '010', '010', '111'] };
export function nukeScene(k, t, p, input) {
  const at = p.once ? t : t % 12, row = k.fromBottom ?? 0, x = k.x - 0.38, d = Math.hypot(x, k.v - k.aspect * 0.8), A = k.aspect;
  if (at < NUKE_HIT) { // sziréna, visszaszámlálás, zuhanó bomba
    const pulse = Math.sin(Math.PI * fract(at)) ** 2, side = clamp((Math.abs(k.x - 0.38) - 0.13) * 5);
    let c = mul([255, 0, 0], (0.05 + 0.7 * pulse) * side);
    const n = 3 - Math.floor(at), col = Math.floor((x + 0.085) / 0.0567), line = 4 - row;
    if (n >= 1 && col >= 0 && col < 3 && line >= 0 && DIGITS[n][line]?.[col] === '1') c = mix([255, 210, 60], [255, 255, 255], 1 - fract(at));
    if (at > 3) { const v = A * 0.8 * ((at - 3) / 0.4) ** 1.6; c = add(c, mul([255, 255, 255], clamp(1.5 - Math.hypot(x, (k.v - v) * 0.7) / 0.035))); }
    return typed(c, k, p, input, 0.4);
  }
  const a = at - NUKE_HIT, end = clamp((NUKE_LENGTH - at) / 1.6);
  // Izzó levegő: a vakítás után narancsba, vörösbe, majd sötétlilába hűl
  let c = add(mul(p.heat(clamp(0.75 - a * 0.22)), clamp(1.15 - a / 2.6) * 0.75), mul([46, 12, 40], end * 0.5));
  // Talajmenti tűzvihar
  if (row <= 1) c = add(c, mul(p.heat(0.3 + 0.45 * turbulence(k.x * 13, k.v * 13 + a * 1.5, a * 2)), clamp(a * 2) * clamp(1.25 - a / 6) * (row ? 0.45 : 0.9)));
  // Gombafelhő: törzs, majd széjjelterülő, gomolygó kalap
  const grow = 1 - Math.exp(-a * 0.95), capV = A * (0.8 - 0.54 * grow), rx = 0.06 + 0.2 * grow * p.scale ** 0.5, rv = A * (0.12 + 0.17 * grow), heat = clamp(1.05 - a / 5.2);
  const roll = turbulence(k.x * 12 + (x > 0 ? -a : a) * 0.7, k.v * 14 + a * 0.6, a * 0.8), cap = Math.hypot(x / rx, (k.v - capV) / rv) + (roll - 0.5) * 0.5;
  const stemWidth = 0.034 + 0.022 * grow + 0.05 * clamp((k.v / A - 0.75) * 4), stem = k.v > capV ? Math.abs(x) / stemWidth + (roll - 0.5) * 0.3 : 9;
  const inside = clamp((1.12 - Math.min(cap, stem)) * 4) * clamp(a * 2.5 - 0.4);
  if (inside > 0) {
    const hot = p.heat(clamp(heat * (0.55 + 0.75 * roll) - (cap < 1.1 ? 0.12 * Math.min(cap, 1) : 0))), ash = scale([120, 78, 110], 0.35 + 0.75 * roll);
    c = mix(c, scale(mix(ash, hot, clamp(heat * 1.5)), end), inside);
  }
  // Lökéshullám, kettő egymás után
  for (const [delay, power] of [[0.25, 1], [0.7, 0.55]]) { const w = (a - delay) * 0.62; if (w > 0 && w < 1) c = add(c, mul([255, 235, 200], clamp(1 - Math.abs(d - w) / 0.045) * (1 - w) * power)); }
  // Szállingózó hamu
  if (a > 3) { const s = a * 0.7 + hash(k.id, 8) * 5; if (hash(k.id, Math.floor(s)) < 0.16) c = add(c, mul([150, 190, 90], Math.sin(Math.PI * fract(s)) ** 2 * 0.55 * end * clamp(a - 3))); }
  return typed(a < 1.1 ? mix(c, [255, 255, 255], clamp(1.25 - a * 1.15 - d * 0.25)) : c, k, p, input, 0.4);
}
