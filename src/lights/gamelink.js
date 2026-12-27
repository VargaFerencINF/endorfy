// Játékhoz kötött fények: a játék hivatalosan kiadott adataiból rajzol a billentyűzetre.
import { add, clamp, mix, mul } from './color.js';
import { BOOM_LENGTH, MUZZLE, explosion, muzzleFlash, shell, tank } from './animations.js';
import { FIRE, cover } from './reactions.js';

const F_ROW = Array.from({ length: 12 }, (_, i) => 1 + i), N_ROW = Array.from({ length: 10 }, (_, i) => 22 + i), LETTERS = Array.from({ length: 10 }, (_, i) => 43 + i), WASD = [44, 64, 65, 66], SPACE = 108;
const BOMB_TIME = 40, STALE = { cs2: 25, wrc: 1.5, wot: 2 };

export function parseCs2(raw) {
  const p = raw?.player, s = p?.state;
  if (!s || p.activity === 'menu') return null;
  const gun = Object.values(p.weapons ?? {}).find((w) => w?.state === 'active' || w?.state === 'reloading'), n = (v) => (Number.isFinite(v) ? v : 0);
  return { own: !raw.provider?.steamid || raw.provider.steamid === p.steamid, id: p.steamid, team: p.team === 'T' ? 'T' : 'CT', health: n(s.health), flashed: n(s.flashed), burning: n(s.burning), kills: n(s.round_kills), gun: gun?.name ?? '', clip: Number.isFinite(gun?.ammo_clip) ? gun.ammo_clip : null, clipMax: n(gun?.ammo_clip_max), reloading: gun?.state === 'reloading', bomb: raw.round?.bomb ?? '' };
}
export class GameLink {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { game: null, state: null, at: -99, shots: [], booms: [], bombAt: 0, blast: -99, defused: -99, died: -99, road: 0, readyAt: -99, hurt: -99, blocked: -99, seen: -99, ended: -99, fresh: true }); }
  update(game, data, now) {
    if (game !== this.game) { this.reset(); this.game = game; }
    const before = this.at; this.at = now;
    if (game === 'wrc') { this.state = data; return; }
    if (game === 'wot') { this.#wot(data, now, before); return; }
    const next = parseCs2(data), old = this.state;
    this.state = next;
    if (!next) { this.bombAt = 0; return; }
    if (next.bomb === 'planted' && !this.bombAt) this.bombAt = now;
    if (next.bomb !== 'planted') this.bombAt = 0;
    if (!old || old.id !== next.id) return;
    if (next.bomb === 'exploded' && old.bomb === 'planted') this.blast = now;
    if (next.bomb === 'defused' && old.bomb === 'planted') this.defused = now;
    if (old.health > 0 && next.health === 0) this.died = now;
    if (!next.own) return;
    if (next.gun === old.gun && next.clip !== null && next.clip < old.clip) this.shots = [...this.shots.slice(-5), { at: now, tone: (now * 7.3) % 1 }];
    if (next.kills > old.kills) this.booms = [...this.booms.slice(-2), { at: now, tone: (now * 3.7) % 1 }];
  }
  active(now) { return !!this.state && now - this.at < STALE[this.game]; }
  colors(keys, now) { return this.game === 'wrc' ? wrcColors(this.state, keys, now) : this.game === 'wot' ? wotColors(this, keys, now) : this.#cs2(keys, now); }
  // Az egér külön jelzése: World of Tanksban a töltés. Máskor a billentyűzetet követi.
  mouse(now) {
    const s = this.state;
    if (this.game !== 'wot' || !s.health) return null;
    if (now - this.hurt < 0.3) return [0, 1, 2].map(() => [255, 0, 0]);
    if (now - this.readyAt < 0.35) return [0, 1, 2].map(() => [255, 255, 255]);
    const left = this.reloadLeft(now);
    if (left <= 0) return [0, 1, 2].map(() => [20, 255, 70]);
    const done = 1 - left / Math.max(s.reloadBase, left);
    return [0, 1, 2].map((i) => mix([90, 0, 0], [255, 120, 0], clamp(done * 3 - i)));
  }
  reloadLeft(now) { return Math.max(0, (this.state.reload ?? 0) - (this.state.reload > 0 ? now - this.at : 0)); }
  #wot(data, now, before) {
    const old = this.state, n = (v) => (Number.isFinite(v) ? v : 0);
    if (data.state !== 'battle') { this.reset(); this.game = 'wot'; this.at = now; return; }
    const c = data.count ?? {}, next = { period: n(data.period), left: n(data.left), win: data.win ?? null, health: 'health' in data ? n(data.health) : old?.health ?? 0, maxHealth: n(data.maxHealth) || old?.maxHealth || 0, speed: n(data.speed), reload: n(data.reload), reloadBase: n(data.reloadBase), clip: n(data.clip), clipSize: n(data.clipSize), ammo: n(data.ammo), fire: data.fire === true, count: { shot: n(c.shot), hit: n(c.hit), kill: n(c.kill), block: n(c.block), seen: n(c.seen) } };
    this.state = next;
    if (now - before < 2) this.road += next.speed * (now - before);
    if (!old || next.count.shot < old.count.shot) return; // új csata
    const more = (k) => next.count[k] > old.count[k], tone = (now * 5.3) % 1;
    if (more('shot')) this.shots = [...this.shots.slice(-5), { at: now, tone }];
    if (more('kill')) this.booms = [...this.booms.slice(-2), { at: now, tone, size: 1.5 }]; else if (more('hit')) this.booms = [...this.booms.slice(-2), { at: now, tone, size: 0.6 }];
    if (more('block')) this.blocked = now;
    if (more('seen')) this.seen = now;
    if (old.reload > 0 && next.reload === 0) this.readyAt = now;
    if (next.health < old.health) { if (next.health <= 0) this.died = now; else this.hurt = now; }
    if (next.win && !old.win) this.ended = now;
  }
  #cs2(keys, now) {
    const s = this.state, has = new Set(keys.map((k) => k.id)), out = new Map(), aspect = keys[0]?.aspect ?? 0.3;
    const team = s.team === 'T' ? [255, 120, 10] : [30, 100, 255], low = s.health > 0 && s.health <= 25, beat = 0.5 + 0.5 * Math.sin(now * 9);
    // Az élesített bomba egyre gyorsabban villog
    const since = this.bombAt ? now - this.bombAt : 0, beep = this.bombAt && (since * (1 + (since / BOMB_TIME) * 2.2)) % 1 < 0.28;
    for (const k of keys) {
      let c = s.health === 0 ? [28, 0, 0] : low ? mul([255, 0, 0], 0.08 + 0.4 * beat) : mul(team, WASD.includes(k.id) ? 0.9 : 0.16);
      if (this.bombAt) c = beep ? [255, 20, 0] : mix(c, [50, 0, 0], 0.5);
      if (s.burning) c = add(c, mul(FIRE(clamp(k.y * 0.7 + 0.25 * Math.sin(now * 13 + k.id * 2.4))), (s.burning / 255) * 0.9));
      out.set(k.id, c);
    }
    if (s.health > 0) {
      const rows = has.has(F_ROW[0]) ? [F_ROW, N_ROW] : [N_ROW, LETTERS], life = s.health / 100;
      bar(out, rows[0], life, () => mix([255, 20, 0], [20, 255, 60], clamp(life * 1.3 - 0.2)));
      if (s.clip !== null && s.clipMax) { const full = s.clip / s.clipMax; bar(out, rows[1], full, () => (full <= 0.25 ? [255, 40, 0] : [255, 215, 120])); if (s.reloading) for (const id of rows[1]) if (out.has(id)) out.set(id, mul([255, 215, 120], 0.15 + 0.5 * beat)); }
    }
    for (const k of keys) {
      let c = out.get(k.id);
      for (const h of this.shots) { const age = now - h.at; if (age < 0.4) c = cover(c, shell(k, { x: 0.2, v: aspect * 0.55 }, { x: 1.1, v: aspect * (0.35 + 0.3 * h.tone) }, age / 0.4, FIRE)); }
      for (const h of this.booms) c = cover(c, explosion(k, 0.72, aspect * 0.5, now - h.at, FIRE, 0.8, h.tone * 9));
      const boom = now - this.blast; if (boom < BOOM_LENGTH) c = cover(c, explosion(k, 0.5, aspect * 0.5, boom, FIRE, 2, 3));
      const ok = now - this.defused; if (ok < 1.4 && Math.abs(k.x - ok) < 0.14) c = [60, 200, 255];
      const dead = now - this.died; if (dead < 0.6) c = mix([255, 0, 0], c, dead / 0.6);
      if (s.flashed) c = mix(c, [255, 255, 255], clamp(s.flashed / 255));
      out.set(k.id, c);
    }
    return out;
  }
}
function bar(out, ids, value, tone) {
  ids.filter((id) => out.has(id)).forEach((id, i, all) => { const fill = clamp(value * all.length - i); out.set(id, fill > 0 ? mul(tone(i / (all.length - 1)), 0.25 + 0.75 * fill) : [10, 10, 12]); });
}
function wrcColors(s, keys, now) {
  const out = new Map(), has = new Set(keys.map((k) => k.id)), speed = clamp(s.speed / 55); // 55 m/s: közel 200 km/h
  const revs = clamp(s.shift > 0 ? s.shift : s.rpmMax > 0 ? (s.rpm / s.rpmMax - 0.5) * 2 : 0), shift = s.shift >= 0.97 && (now * 12) % 1 < 0.5;
  for (const k of keys) { // az út csíkjai a sebességgel futnak
    const stripe = ((k.x * 3 + now * (0.2 + speed * 3)) % 1) < 0.22 && s.speed > 0.5;
    out.set(k.id, stripe ? mul([90, 150, 255], 0.25 + 0.5 * speed) : mul([10, 30, 90], 0.25 + 0.35 * speed));
  }
  const row = has.has(F_ROW[0]) ? F_ROW : N_ROW;
  bar(out, row, revs, (x) => (x < 0.5 ? [20, 255, 60] : x < 0.8 ? [255, 190, 0] : [255, 20, 0]));
  if (shift) for (const id of row) if (out.has(id)) out.set(id, [255, 255, 255]);
  const set = (id, c) => { if (out.has(id)) out.set(id, c); };
  set(44, mul([20, 255, 60], 0.12 + 0.88 * clamp(s.throttle))); set(65, mul([255, 20, 0], 0.12 + 0.88 * clamp(s.brake)));
  if (s.handbrake > 0.1) set(SPACE, [255, 60, 0]);
  if (row === F_ROW) { if (Number.isInteger(s.gear) && s.gear >= 1 && s.gear <= 9) set(N_ROW[s.gear - 1], [255, 255, 255]); if (s.gear === 'R') set(46, [255, 0, 0]); }
  return out;
}
// A billentyűzet a tank: alul a talaj, fölötte lánctalp, test, torony; a számsor a töltés, a felső sor az életerő
const ESC = 0, DEAD = [60, 24, 8];
function wotColors(l, keys, now) {
  const s = l.state, out = new Map(), aspect = keys[0]?.aspect ?? 0.3, life = s.maxHealth ? clamp(s.health / s.maxHealth) : 0, alive = s.health > 0;
  const shot = now - (l.shots.at(-1)?.at ?? -99), recoil = shot < 0.45 ? 0.09 * (1 - shot / 0.45) : 0, hurt = now - l.hurt, road = l.road * 0.006;
  const shake = hurt < 0.4 ? Math.sin(hurt * 70) * 0.03 * (1 - hurt / 0.4) : 0, place = 0.05 + shake - recoil * 0.3;
  const paint = mix([255, 50, 0], [40, 190, 60], clamp(life * 1.4 - 0.2)), gunRow = keys.find((k) => k.fromBottom === 3), from = { x: place + MUZZLE, v: gunRow?.v ?? aspect * 0.4 };
  const left = l.reloadLeft(now), done = left > 0 ? 1 - left / Math.max(s.reloadBase, left) : 1, ready = now - l.readyAt, sinceEnd = now - l.ended, sinceDeath = now - l.died;
  for (const k of keys) {
    const row = k.fromBottom ?? 0, ground = (((k.x * 6 + road * 6) % 1) + 1) % 1 < 0.3;
    let c = row === 0 ? (ground ? [80, 60, 22] : [26, 20, 8]) : [3, 8, 14];
    // A tank() a lánctalpat az eltolásból görgeti; itt a megtett út adja
    const body = row >= 1 && row <= 3 ? tank({ ...k, fromBottom: row }, place, recoil, alive ? paint : DEAD, now) : null;
    if (body) c = row === 1 ? (((k.x * 11 + road * 11) % 1 + 1) % 1 < 0.5 ? [255, 150, 30] : [38, 22, 6]) : body;
    if (body && !alive) c = mul(FIRE(0.12 + 0.2 * Math.abs(Math.sin(now * 2 + k.id * 1.7))), 0.7);
    if (body && hurt < 0.35) c = mix(c, [255, 0, 0], 1 - hurt / 0.35);
    if (alive && s.fire && row <= 4 && k.x < 0.36) { const heat = clamp(0.95 - row * 0.16 + 0.3 * Math.sin(now * 14 + k.id * 2.4)); c = cover(c, mul(FIRE(heat), heat)); }
    out.set(k.id, c);
  }
  const has = keys.some((k) => k.id === F_ROW[0]), lifeRow = has ? F_ROW : keys.filter((k) => k.fromBottom === 0).map((k) => k.id);
  if (alive) {
    bar(out, lifeRow, life, () => paint);
    if (s.period < 3 && s.left > 0 && s.left <= 10) N_ROW.forEach((id, i) => out.has(id) && out.set(id, i < Math.ceil(s.left) ? mul([255, 190, 20], 0.35 + 0.65 * (1 - (now % 1))) : [10, 10, 12]));
    else if (s.clipSize > 1 && s.clip > 0) N_ROW.forEach((id, i) => out.has(id) && out.set(id, i < s.clip ? (left > 0 ? [150, 90, 10] : [255, 225, 130]) : i < s.clipSize ? [40, 10, 0] : [6, 6, 8]));
    else bar(out, N_ROW, done, () => (ready < 0.35 ? [255, 255, 255] : left > 0 ? mix([255, 30, 0], [255, 190, 0], done) : [20, 255, 70]));
  }
  const seen = now - l.seen;
  if (alive && seen < 10 && out.has(ESC)) out.set(ESC, (seen * 2.5) % 1 < 0.5 ? [255, 190, 0] : [40, 25, 0]);
  for (const k of keys) {
    let c = out.get(k.id);
    for (const h of l.shots) { const age = now - h.at; c = add(cover(c, shell(k, from, { x: 1.1, v: aspect * (0.3 + 0.3 * h.tone) }, age / 0.45, FIRE)), muzzleFlash(k, from, age, FIRE)); }
    for (const h of l.booms) c = cover(c, explosion(k, 0.8, aspect * 0.45, now - h.at, FIRE, h.size, h.tone * 9));
    const spark = now - l.blocked; if (spark < 0.5) { const d = Math.abs(Math.hypot(k.x - 0.3, k.v - from.v) - spark * 0.9); if (d < 0.05) c = mix(c, [170, 220, 255], (1 - d / 0.05) * (1 - spark / 0.5)); }
    if (alive && seen < 0.5) c = mix(c, [255, 190, 0], 0.65 * (1 - seen / 0.5));
    if (sinceDeath < BOOM_LENGTH) c = cover(c, explosion(k, 0.2, aspect * 0.5, sinceDeath, FIRE, 1.9, 4));
    if (sinceEnd < 4) { const wave = 0.5 + 0.5 * Math.sin(k.x * 9 - now * 7), tone = s.win === 'win' ? mix([255, 190, 20], [40, 255, 80], wave) : s.win === 'loss' ? [150, 0, 0] : [120, 130, 150]; c = mix(c, mul(tone, 0.35 + 0.65 * wave), clamp(sinceEnd * 2) * clamp((4 - sinceEnd) * 2)); }
    out.set(k.id, c);
  }
  return out;
}
// Bemutató a játék elindítása nélkül: ugyanazt a feldolgozást járja végig
export const DEMO_LENGTH = 14;
const WOT_SHOTS = [2, 5.5, 9];
function demoWot(t) {
  const times = (list) => list.filter((x) => t >= x).length, last = WOT_SHOTS.filter((x) => t >= x).at(-1), reload = last === undefined ? 0 : Math.max(0, 3 - (t - last));
  return { state: 'battle', period: t < 1.2 ? 2 : 3, left: t < 1.2 ? 3 - t : 600, win: t > 11.5 ? 'win' : null, health: t < 4 ? 1500 : t < 7.6 ? 900 : 420, maxHealth: 1500, speed: t < 1.2 ? 0 : t < 5 ? 9 : t < 8 ? 3 : 14, reload, reloadBase: 3, clip: 1, clipSize: 1, ammo: 30, fire: t > 7.6 && t < 9.6, count: { shot: times(WOT_SHOTS), hit: times([2.4]), kill: times([5.9, 9.4]), block: times([6.7]), seen: times([3.4]) } };
}
export function demoState(game, t) {
  if (game === 'wot') return demoWot(t);
  if (game === 'wrc') {
    const cycle = t % 2.4, gear = 1 + (Math.floor(t / 2.4) % 5), braking = t > 11;
    return { shift: braking ? 0.2 : Math.min(1, cycle / 2.1), rpm: 4000, rpmMax: 8000, speed: braking ? Math.max(0, 45 - (t - 11) * 16) : 8 + t * 3.4, throttle: braking ? 0 : 1, brake: braking ? 1 : 0, handbrake: t > 12.4 ? 1 : 0, gear };
  }
  const fired = Math.min(24, Math.max(0, Math.floor((t - 1) * 5)));
  return { provider: { steamid: '1' }, round: { bomb: t < 5.5 ? undefined : t < 11.5 ? 'planted' : 'exploded' }, player: { steamid: '1', team: 'CT', activity: 'playing', state: { health: t < 3 ? 100 : t < 7 ? 62 : 18, flashed: t > 7 && t < 8 ? Math.round(255 * (8 - t)) : 0, burning: t > 8.5 && t < 9.8 ? 200 : 0, round_kills: t < 3.5 ? 0 : t < 9 ? 1 : 2 }, weapons: { weapon_1: { name: 'weapon_m4a1', ammo_clip: 30 - fired, ammo_clip_max: 30, state: 'active' } } } };
}
