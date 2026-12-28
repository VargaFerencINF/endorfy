// Tanklövés 2: éjszakai ütközet két felvonásban. A bal oldali tank előregördül, céloz és lő; az első lövés lepattan,
// az ellenfél visszalő, a második átüti, az ellenfél kiég, majd felrobban, és elrepül a tornya.
// A kép folytonos térben készül (x: 0..1, y: billentyűsor alulról), minden billentyű több pontból átlagol:
// ettől siklik simán a mozgás, nem ugrik billentyűről billentyűre.
import { add, clamp, fract, hash, mix, mul } from './color.js';
import { BOOM_LENGTH, explosion, turbulence } from './animations.js';

const T = { stop: 2.6, aim: 2.9, fire: 4.1, bounce: 4.55, reply: 5.7, dirt: 6.1, lower: 6.6, fire2: 7.9, hit2: 8.2, boom: 9.1, go: 11.6 };
export const TANK2_LENGTH = 14.4;
export const TANK2_CUES = [[0, 'engine'], [2.45, 'brake'], [T.aim, 'turret'], [T.fire, 'cannon'], [T.bounce, 'ricochet'], [T.reply, 'shot'], [T.dirt, 'hit'], [T.lower, 'turret'], [T.fire2, 'cannon'], [T.hit2, 'pierce'], [T.boom, 'blast'], [T.boom + 1.55, 'clank'], [T.go - 0.2, 'engine']];

const ease = (q) => { const s = clamp(q); return s * s * (3 - 2 * s); };
const bell = (d, w) => Math.exp(-((d / w) ** 2));
const spring = (a, size) => (a < 0 || a > 2 ? 0 : size * Math.exp(-3.6 * a) * Math.sin(13 * a));
const kick = (a) => (a < 0 || a > 0.95 ? 0 : a < 0.05 ? a / 0.05 : 1 - ease((a - 0.05) / 0.9));
const HULL = 0.3, BARREL = 0.205, FOE_X = 1.015, FOE_SIZE = 0.68;
const DUST = [150, 108, 58], SMOKE = [74, 66, 84];

/* ---------- A pillanat állása: minden képhez egyszer számolja ki ---------- */
let memo = null;
function state(k, t, p, input) {
  const aspect = k.aspect, top = k.top ?? 5;
  if (memo && memo.t === t && memo.p === p.ramp && memo.aspect === aspect && memo.hits === input.hits && memo.now === input.now) return memo;
  const at = p.once ? t : t % TANK2_LENGTH, r = aspect / (top + 1), since = (x) => at - x;
  const typed = input.hits.map((h) => ({ x: h.x, y: (1 - h.v / aspect) * (top + 1) - 0.5, v: h.v, tone: h.tone, age: (input.now - h.at) * p.speed })).filter((h) => h.age >= 0 && h.age < BOOM_LENGTH + 0.3);
  const lastTyped = Math.min(9, ...typed.map((h) => h.age));
  const s = { t, at, p: p.ramp, hits: input.hits, now: input.now, aspect, r, top, heat: p.heat, body: p.body, size: p.scale, typed, lights: [], sparks: [] };
  s.x = -0.4 + 0.43 * ease(at / T.stop) + 0.2 * ease((at - T.go) / 2.6);
  s.speed = at < T.stop ? Math.sin(Math.PI * clamp(at / T.stop)) : at > T.go ? Math.sin(Math.PI * clamp((at - T.go) / 2.6)) : 0;
  s.raise = 2.6 * ease((at - T.aim) / 0.85) - 2.75 * ease((at - T.lower) / 0.9) + 0.15 * ease((at - T.go) / 1); // a cső emelkedése: sor / szélesség
  // Leütésre vagy kattintásra a cső a célpont felé fordul
  const aim = typed.filter((h) => h.age < 0.75).at(-1);
  if (aim) { const gx = s.x + 0.17, run = Math.max(0.08, aim.x - gx), want = Math.max(-1.6, Math.min(4.2, (aim.y - 3.05) / run / 1.35)); s.raise += (want - s.raise) * (1 - ease((aim.age - 0.4) / 0.35)); }
  s.recoil = 0.085 * Math.max(kick(since(T.fire)), kick(since(T.fire2)), 0.7 * kick(lastTyped));
  s.pitch = -spring(since(T.stop - 0.35), 1.5) + spring(since(T.fire), 2.6) + spring(since(T.fire2), 2.6) + spring(since(T.dirt), 1.8) + spring(since(T.boom + 0.12), 2.2) + s.speed * Math.sin(at * 9) * 0.22;
  s.nudge = -0.02 * (kick(since(T.fire)) + kick(since(T.fire2)));
  s.gun = { x: s.x + s.nudge + 0.17, y: 3.05 + s.pitch * 0.02 };
  s.muzzle = { x: s.gun.x + BARREL - s.recoil, y: s.gun.y + s.raise * (BARREL - s.recoil) * 1.35 };
  const out = { x: s.gun.x + BARREL + 0.015, y: s.gun.y + s.raise * BARREL * 1.35 }; s.out = out;
  s.foe = { alive: at < T.boom, glow: ease((at - T.hit2) / 0.85) * (at < T.boom ? 1 : 0), raise: 1.6 * ease((at - 4.9) / 0.6) - 1.6 * ease((at - 6.4) / 1), recoil: 0.05 * kick(since(T.reply)), rock: spring(since(T.bounce), 1.6) + spring(since(T.hit2), 2.2) + spring(since(T.reply), -1.4) };
  s.foeMuzzle = { x: FOE_X - FOE_SIZE * (0.17 + BARREL) - 0.01, y: 1 + FOE_SIZE * 2.55 + 0.3 };
  // Lövedékek: honnan, hová, mikor, meddig, ív
  const plate = { x: FOE_X - FOE_SIZE * 0.27, y: 2.9 }, side = { x: FOE_X - FOE_SIZE * 0.24, y: 1.9 }, soil = { x: 0.47, y: 0.6 };
  s.plate = plate; s.side = side; s.soil = soil;
  s.shells = [[out, plate, T.fire, T.bounce - T.fire, 0.5, 1], [plate, { x: 0.62, y: top + 1.6 }, T.bounce, 0.42, 0, 0.8], [s.foeMuzzle, soil, T.reply, T.dirt - T.reply, 0.7, 0.8], [out, side, T.fire2, T.hit2 - T.fire2, 0.1, 1.2]]
    .map(([a, b, from, length, arc, power]) => ({ a, b, q: (at - from) / length, arc, power })).concat(typed.map((h) => ({ a: out, b: h, q: h.age / 0.32, arc: 0.4, power: 0.8 }))).filter((m) => m.q >= 0 && m.q < 1.25);
  // Fényforrások: a torkolattűz és a robbanás megvilágítja a tájat és a tankokat
  const light = (x, y, color, power, reach) => { if (power > 0.02) s.lights.push({ x, y, color, power, reach }); };
  for (const a of [since(T.fire), since(T.fire2)]) if (a >= 0) light(out.x, out.y, [255, 214, 150], 2.2 * Math.exp(-a * 9), 0.5);
  if (lastTyped < 1) light(out.x, out.y, [255, 214, 150], 1.5 * Math.exp(-lastTyped * 9), 0.4);
  if (since(T.reply) >= 0) light(s.foeMuzzle.x, s.foeMuzzle.y, [255, 200, 140], 1.5 * Math.exp(-since(T.reply) * 10), 0.3);
  if (since(T.bounce) >= 0) light(plate.x, plate.y, [255, 240, 200], 1.3 * Math.exp(-since(T.bounce) * 8), 0.22);
  if (since(T.hit2) >= 0 && s.foe.alive) light(side.x, 2.5, [255, 130, 30], 0.6 * s.foe.glow + 1.2 * Math.exp(-since(T.hit2) * 8), 0.25 + 0.15 * s.foe.glow);
  for (const m of s.shells) if (m.q < 1) { const q = place(m, m.q); light(q.x, q.y, [255, 190, 110], 0.7 * m.power, 0.13); }
  const b = since(T.boom); s.fade = clamp((TANK2_LENGTH - at) / 1.5) * clamp(at / 0.5);
  s.burn = b < 0 ? 0 : clamp(b / 0.5) * (1 - 0.35 * ease((b - 2.5) / 2.5));
  if (b >= 0) light(0.88, 2.4, [255, 150, 60], 2.6 * Math.exp(-b * 1.7) + 0.75 * s.burn * (0.8 + 0.2 * Math.sin(at * 17) * Math.sin(at * 7.3)), 0.34 + 0.5 * Math.exp(-b * 1.5));
  s.flash = Math.max(0, 1 - since(T.fire) / 0.09) * (since(T.fire) >= 0 ? 0.5 : 0) + Math.max(0, 1 - since(T.fire2) / 0.09) * (since(T.fire2) >= 0 ? 0.5 : 0) + Math.max(0, 1 - b / 0.16) * (b >= 0 ? 0.95 : 0);
  // Szikrák és repeszek: valódi hajításpályák
  const spray = (from, x, y, count, seed, life, reach, lift, tilt, color) => {
    const a = since(from); if (a < 0 || a > life) return;
    for (let i = 0; i < count; i++) {
      const u = hash(i, seed), w = hash(i, seed + 7), px = x + (tilt + (u - 0.5) * 2) * reach * a * (1 - a * 0.25 / life), py = y + lift * (0.45 + 0.8 * w) * a - 6.2 * a * a;
      const bounce = py < 0.6 ? 0.6 + Math.abs(Math.sin(a * 9 + i)) * 0.5 * (1 - a / life) : py;
      s.sparks.push({ x: px, y: bounce, power: (1 - a / life) * (0.6 + 0.4 * w), color: color ?? p.heat(0.95 - 0.55 * (a / life)) });
    }
  };
  spray(T.bounce, plate.x, plate.y, 14, 3, 0.75, 0.42, 5.5, -0.7);
  spray(T.hit2, side.x, side.y, 12, 11, 0.6, 0.36, 4, -0.9);
  spray(T.dirt, soil.x, soil.y, 16, 23, 1.15, 0.13, 8.2, -0.15, DUST);
  spray(T.boom, 0.88, 2.6, 20, 31, 1.6, 0.42, 8.5, -0.45);
  s.turret = b >= 0.05 && b < 5.4 ? toss(b) : null;
  return (memo = s);
}
const place = (m, q) => ({ x: m.a.x + (m.b.x - m.a.x) * q, y: m.a.y + (m.b.y - m.a.y) * q + Math.sin(Math.PI * clamp(q)) * m.arc });
// Az elrepülő torony pályája; a végén a földön marad
function toss(b) { const a = Math.min(b, 1.55); return { x: 0.86 - 0.115 * a, y: Math.max(1.05, 3 + 6.3 * a - 4.85 * a * a), turn: a * 7.5, heat: Math.exp(-b * 0.55) }; }

/* ---------- Rajzelemek ---------- */
// Tank a saját terében: u hátulról előre (0..0.3), y sorokban. Visszaadja a színt, vagy nullát.
function vehicle(u, y, o) {
  const track = y > 0.55 && y < 1.5, end = track ? 0.02 * (1 - Math.sqrt(clamp(1 - ((y - 1.02) / 0.5) ** 2))) * 2.2 : 0;
  if (track && u > end && u < HULL - 0.01 - end) { // lánctalp: gördülő tagok, mögöttük a futógörgők
    const link = fract(u * 15 - o.roll), wheel = bell(fract((u - 0.012) / 0.047) - 0.5, 0.3);
    return link < 0.42 ? mul(o.track, 0.75 + 0.25 * wheel) : mul(o.track, 0.12 + 0.2 * wheel);
  }
  const yy = y - o.tilt * (u - 0.15); // a páncéltest a rugózáson billen
  if (yy >= 1.5 && yy < 2.5 && u > -0.006 + (yy - 1.5) * 0.012 && u < HULL + 0.02 - (yy - 1.5) * 0.045) {
    if (u > HULL - 0.018) return mix(o.lamp, o.paint, 1 - o.beam);
    const camo = turbulence(u * 34, yy * 2.1, 3) > 0.52 ? 0.45 : 1.05;
    return mul(o.paint, camo * (0.78 + 0.32 * (yy - 1.5)));
  }
  if (!o.turret) return null;
  if (yy >= 2.5 && yy < 3.55 && u > 0.062 + (yy - 2.5) * 0.012 && u < 0.188 - (yy - 2.5) * 0.028) return mul(mix(o.paint, [255, 255, 255], 0.2), 0.8 + 0.3 * (yy - 2.5));
  if (yy >= 3.55 && yy < 4.05 && u > 0.09 && u < 0.128) return mul(o.paint, 0.7); // parancsnoki kupola
  // Cső: a toronyból indul, emelhető, lövéskor hátracsúszik, a végén csőszájfék
  const g = u - 0.17, len = BARREL - o.recoil;
  if (g > 0 && g < len && Math.abs(yy - 3.05 - o.raise * g * 1.35) < (g > len - 0.028 ? 0.52 : 0.4)) return g > len - 0.028 ? mix(o.steel, [255, 170, 80], o.hot) : mix(o.steel, [255, 90, 20], o.hot * clamp((g / len - 0.5) * 2));
  return null;
}
const flame = (s, x, y, cx, width, height, seed) => {
  const up = (y - 0.7) / height; if (up < -0.1 || up > 1.25 || Math.abs(x - cx) > width * 1.6) return 0;
  const lick = turbulence(x * 26 + seed, y * 1.1 - s.at * 4.2, s.at * 1.7), body = clamp(1.2 - Math.abs(x - cx + (lick - 0.5) * 0.05) / (width * (1.15 - 0.75 * clamp(up))));
  return clamp(body * (1.25 - up) * (0.45 + 0.9 * lick));
};
function pixel(s, x, y) {
  const { at, r, top } = s, sky = clamp((y - 1) / top), far = (px, py) => Math.hypot(x - px, (y - py) * r);
  // Ég: sötétkék, a láthatáron vöröses derengés, távoli tüzérség villanásai
  let c = mix([17, 4, 7], [1, 3, 20], sky ** 0.6);
  const n = Math.floor(at * 1.6), a = fract(at * 1.6), flashX = hash(n, 5);
  if (hash(n, 9) > 0.45) c = add(c, mul([70, 44, 40], bell(x - flashX, 0.13) * Math.exp(-a * 5) * (1 - sky)));
  if (y > top - 1.4 && hash(Math.round(x * 24), Math.round(y)) > 0.9) c = add(c, mul([70, 80, 120], 0.35 + 0.3 * Math.sin(at * 2.3 + x * 60)));
  // Talaj
  const ground = y < 0.62;
  if (ground) c = mul([52, 34, 13], 0.4 + 0.6 * turbulence(x * 30, 2, 5));
  let lit = 0, glow = [0, 0, 0];
  for (const l of s.lights) { const w = l.power * Math.exp(-((far(l.x, l.y) / l.reach) ** 2)); lit += w; glow = add(glow, mul(l.color, Math.min(1, w))); }
  c = ground ? add(mul(c, 1 + lit * 1.4), mul(glow, 0.28)) : add(c, mul(glow, 0.15));
  // Füst: a kipufogó, a csőtorkolat és az égő roncs füstje
  const smoke = (density, tint = 0) => { const d = clamp(density); if (d > 0.01) c = mix(c, add(mul(SMOKE, 0.5 + Math.min(1, lit) * 0.7), mul([150, 60, 15], tint)), d); };
  if (s.x < 0.3 && x < s.x + 0.05) smoke(bell(x - s.x + 0.035 + (y - 2) * 0.012, 0.045) * bell(y - 2.5, 1.1) * turbulence(x * 26 + at * 3, y * 1.3 - at * 1.6, at) * (0.35 + 0.8 * s.speed));
  for (const f of [T.fire, T.fire2]) { const g = at - f; if (g > 0.05 && g < 2.6) smoke((1 - g / 2.6) * 1.1 * bell(x - s.out.x - 0.05 - 0.05 * g, 0.05 + 0.035 * g) * bell(y - s.out.y - 0.45 * g, 0.7 + 0.5 * g) * (0.35 + turbulence(x * 20, y * 1.2 - g * 1.4, g))); }
  if (s.burn) smoke(s.burn * clamp((y - 1.6) / 1.2) * bell(x - 0.88 + (y - 2) * 0.028 + 0.02 * Math.sin(at + y), 0.06 + 0.02 * y) * (0.3 + 1.1 * turbulence(x * 15 + at * 0.5, y * 0.95 - at * 1.5, at * 0.7)), 0.8 * clamp((3.6 - y) / 2.4));
  // Lövedékek: fehéren izzó hegy, hosszú, halványuló csóva
  for (const m of s.shells) {
    for (let i = 0; i < 9; i++) { const q = m.q - i * 0.035; if (q < 0 || q > 1) continue; const h = place(m, q), d = far(h.x, h.y); if (d < 0.06) c = add(c, mul(i ? s.heat(0.9 - i * 0.07) : [255, 255, 255], clamp(1.45 - d / 0.019) * (1 - i * 0.105) * m.power)); }
  }
  // Az ellenfél (tükrözve, kisebb); a robbanás után kiégett roncs
  const shade = (color, own) => add(mul(color, Math.min(1.7, own + lit * 0.75)), mul(glow, 0.16));
  const fu = (FOE_X - x) / FOE_SIZE, fy = 0.55 + (y - 0.55) / (FOE_SIZE * 1.18), foe = vehicle(fu, fy, { roll: 0, tilt: s.foe.rock, raise: s.foe.raise, recoil: s.foe.recoil / FOE_SIZE, turret: s.foe.alive, beam: 0, lamp: [0, 0, 0], hot: s.foe.glow, paint: s.foe.alive ? [40, 105, 255] : [34, 18, 14], steel: [150, 175, 255], track: s.foe.alive ? [235, 95, 40] : [48, 24, 14] });
  if (foe) {
    c = shade(foe, 0.9);
    // Átütés után belülről izzik fel, a résein tör ki a tűz
    if (s.foe.glow) c = mix(c, s.heat(clamp(s.foe.glow * (0.55 + 0.6 * turbulence(x * 40, y * 2, at * 5)))), clamp(s.foe.glow * 1.1 - Math.abs(fu - 0.14) * 1.5));
    if (!s.foe.alive) c = add(c, mul(s.heat(0.35), s.burn * clamp(turbulence(x * 38, y * 2.4, at * 1.1) * 2.2 - 1.05)));
  }
  if (s.foe.glow > 0.35) { const j = flame(s, x, y - 2, FOE_X - FOE_SIZE * 0.12, 0.022, 3.2 * s.foe.glow, 4); c = mix(c, s.heat(0.45 + 0.55 * j), j); }
  if (s.burn) { const j = flame(s, x, y, 0.89, 0.085, 3.1 * s.burn, 9) * s.burn; c = mix(c, s.heat(0.2 + 0.75 * j), clamp(j * 1.4)); }
  // A mi tankunk
  const u = x - s.x - s.nudge, own = vehicle(u, y, { roll: s.x * 34, tilt: s.pitch, raise: s.raise, recoil: s.recoil, turret: true, beam: 1, lamp: [255, 250, 215], hot: 0.85 * Math.max(Math.exp(-Math.max(0, at - T.fire) * 1.6) * (at > T.fire ? 1 : 0), Math.exp(-Math.max(0, at - T.fire2) * 1.6) * (at > T.fire2 ? 1 : 0)), paint: s.body, steel: [176, 196, 214], track: [255, 158, 52] });
  if (own) c = shade(own, 0.95);
  // Fényszóró: kúpban világít előre, a talajon hosszan elnyúlik
  const ahead = u - HULL - 0.012;
  if (!own && ahead > 0 && ahead < 0.42) { const beam = bell(y - 2 + ahead * 3.4, 0.35 + ahead * 3.1) * (1 - ahead / 0.42) ** 1.5 * clamp(at / 0.6); c = add(c, mul([255, 236, 170], beam * (foe ? 0.25 : ground ? 0.7 : 0.5))); }
  // Antenna: hajlik a mozgásra, a hegyén lámpa
  const ax = 0.078 + (y - 3.6) * (0.004 - 0.012 * s.speed - 0.0035 * s.pitch);
  if (y > 3.5 && y < 5.1 && Math.abs(u - ax) < 0.013) { if (y > 4.3) c = add(c, mul(at > T.boom + 1 ? [40, 255, 90] : [255, 30, 30], fract(at * 1.3) < 0.5 ? 1 : 0.12)); else if (!own) c = add(c, [36, 40, 40]); }
  // Célkereszt: rászűkül a célpontra lövés előtt
  for (const [from, to, aim] of [[T.aim + 0.2, T.fire, s.plate], [T.lower + 0.35, T.fire2, s.side]]) if (at > from && at < to) {
    const q = (at - from) / (to - from), ring = 0.11 - 0.085 * ease(q), d = far(aim.x, aim.y), lock = q > 0.7 ? (fract(at * 8) < 0.5 ? 1 : 0.25) : 0.55;
    c = add(c, mul([255, 20, 40], lock * Math.max(bell(d - ring, 0.013), q > 0.7 ? bell(d, 0.02) : 0)));
  }
  // Torkolattűz: előretörő láng és a csőszájfék két oldalra kivágó lángja, alatta felvert por
  const blast = (g, m, dir, size) => {
    if (g < 0 || g > 0.6) return;
    const dx = (x - m.x) * dir, dy = (y - m.y) * r, hot = Math.exp(-g * 9), reach = (0.05 + 0.13 * (1 - Math.exp(-g * 20))) * size;
    const jet = dx > -0.02 ? clamp(1.25 - Math.hypot(Math.max(0, dx) / reach, dy / (0.03 + 0.05 * clamp(dx / reach)))) : 0, sides = bell(dx + 0.012, 0.02) * bell(dy, 0.075 * size) * Math.exp(-g * 16), w = clamp((jet + sides) * hot * 1.7);
    c = mix(c, mix(s.heat(0.55 + 0.45 * hot), [255, 255, 255], clamp(1 - g / 0.12)), w);
    if (y < 1) c = add(c, mul(DUST, 0.75 * bell(Math.abs(x - m.x) - g * 0.55, 0.05) * (1 - g / 0.6)));
  };
  blast(at - T.fire, s.out, 1, 1); blast(at - T.fire2, s.out, 1, 1.1); blast(at - T.reply, s.foeMuzzle, -1, 0.7);
  for (const h of s.typed) blast(h.age, s.out, 1, 0.8);
  // Földet ért lövedék: felcsapó, majd visszahulló földoszlop
  const d = at - T.dirt;
  if (d >= 0 && d < 1.3) { const rise = 3.8 * Math.sin(Math.PI * clamp(d / 1.25) ** 0.65), w = clamp(1.3 - Math.abs(x - s.soil.x) / (0.022 + 0.05 * d + 0.008 * y)) * clamp((rise - y) * 1.2 + 0.4) * (0.4 + 0.9 * turbulence(x * 40, y * 2 + d * 5, d * 4)); c = mix(c, d < 0.12 ? [255, 210, 130] : shade(DUST, 0.7), clamp(w) * (1 - d / 1.3) ** 0.5); }
  // Az elszálló torony: forog, izzik, parazsat hullat
  if (s.turret) {
    const q = s.turret, dx = x - q.x, dy = (y - q.y) * r, cs = Math.cos(q.turn), sn = Math.sin(q.turn), lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs;
    if ((Math.abs(lx) < 0.04 && Math.abs(ly) < 0.026) || (lx < 0 && lx > -0.115 && Math.abs(ly) < 0.013)) c = mix([80, 70, 78], s.heat(0.7), clamp(q.heat));
  }
  for (const q of s.sparks) { const e = far(q.x, q.y); if (e < 0.035) c = add(c, mul(q.color, q.power * clamp(1.5 - e / 0.0165))); }
  return c;
}

/* ---------- Belépő ---------- */
export function tank2Scene(k, t, p, input) {
  const s = state(k, t, p, input), row = k.fromBottom ?? 0, width = k.w ?? 0.042, n = Math.max(2, Math.min(9, Math.round(width / 0.02)));
  let c = [0, 0, 0];
  for (let i = 0; i < n; i++) for (const dy of [-0.24, 0.24]) { const q = pixel(s, k.x + ((i + 0.5) / n - 0.5) * width * 0.9, row + dy + 0.0), w = 1 / (n * 2); c[0] += Math.min(255, q[0]) * w; c[1] += Math.min(255, q[1]) * w; c[2] += Math.min(255, q[2]) * w; }
  // A nagy robbanás a teljes képre kerül: tűzgömb, füst, lökéshullám, repeszek
  const b = s.at - T.boom, over = (boom) => { const w = clamp(Math.max(boom[0], boom[1], boom[2]) / 170); c = c.map((v, i) => Math.min(255, v * (1 - w) + boom[i])); }, vOf = (y) => k.aspect * (1 - (y + 0.5) / (s.top + 1));
  if (b >= 0 && b < BOOM_LENGTH) over(explosion(k, 0.87, vOf(2.3), b, s.heat, 1.65 * s.size, 5));
  for (const h of s.typed) over(explosion(k, h.x, h.v, h.age - 0.32, s.heat, 0.55 * s.size, h.tone * 9));
  if (s.flash) c = mix(c, [255, 246, 226], clamp(s.flash * (b >= 0 ? 1.15 - 0.4 * Math.abs(k.x - 0.87) : 0.9 - 4 * Math.abs(k.x - s.out.x))));
  return mul(c, s.fade);
}
