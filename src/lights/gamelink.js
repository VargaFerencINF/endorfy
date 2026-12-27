// Játékhoz kötött fények: a játék hivatalosan kiadott adataiból rajzol a billentyűzetre.
import { add, clamp, mix, mul } from './color.js';
import { BOOM_LENGTH, MUZZLE, explosion, muzzleFlash, shell, tank } from './animations.js';
import { FIRE, cover } from './reactions.js';

const F_ROW = Array.from({ length: 12 }, (_, i) => 1 + i), N_ROW = Array.from({ length: 10 }, (_, i) => 22 + i), LETTERS = Array.from({ length: 10 }, (_, i) => 43 + i), WASD = [44, 64, 65, 66], SPACE = 108;
const BOMB_TIME = 40, STALE = { cs2: 5, wrc: 1.5, wot: 7 };

export function parseCs2(raw) {
  const p = raw?.player, s = p?.state;
  if (!s || p.activity === 'menu') return null;
  const gun = Object.values(p.weapons ?? {}).find((w) => w?.state === 'active' || w?.state === 'reloading'), n = (v) => (Number.isFinite(v) ? v : 0);
  return { own: !raw.provider?.steamid || raw.provider.steamid === p.steamid, id: p.steamid, team: p.team === 'T' ? 'T' : 'CT', health: n(s.health), flashed: n(s.flashed), burning: n(s.burning), kills: n(s.round_kills), gun: gun?.name ?? '', clip: Number.isFinite(gun?.ammo_clip) ? gun.ammo_clip : null, clipMax: n(gun?.ammo_clip_max), reloading: gun?.state === 'reloading', bomb: raw.round?.bomb ?? '' };
}
export class GameLink {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { game: null, state: null, at: -99, shots: [], booms: [], bombAt: 0, blast: -99, defused: -99, died: -99, road: 0, far: [], heard: null, heardAt: 0, engine: 0, bands: [] }); }
  update(game, data, now) {
    // Egy tétlen vagy csak a hangjával jelen lévő játék nem veszi el a fényeket attól, amelyik épp megy
    if (game !== this.game && this.active(now) && (game === 'wot' || (game === 'cs2' && !parseCs2(data)))) return;
    if (game !== this.game) { this.reset(); this.game = game; }
    const before = this.at; this.at = now;
    if (game === 'wrc') { if (now - before < 2) this.road += (now - before) * roadSpeed(this.state ?? data); this.state = data; return; }
    if (game === 'wot') { this.state = data.running ? data : null; return; }
    const next = parseCs2(data), old = this.state;
    this.state = next;
    if (!next) { this.bombAt = 0; return; }
    if (next.bomb === 'planted' && !this.bombAt) this.bombAt = now;
    if (next.bomb !== 'planted') this.bombAt = 0;
    if (!old) return;
    if (next.bomb === 'exploded' && old.bomb === 'planted') this.blast = now;
    if (next.bomb === 'defused' && old.bomb === 'planted') this.defused = now;
    if (old.id !== next.id) return; // néző módban másik játékosra váltott
    if (old.health > 0 && next.health === 0) this.died = now;
    if (!next.own) return;
    if (next.gun === old.gun && next.clip !== null && next.clip < old.clip) this.shots = [...this.shots.slice(-5), { at: now, tone: (now * 7.3) % 1 }];
    if (next.kills > old.kills) this.booms = [...this.booms.slice(-2), { at: now, tone: (now * 3.7) % 1 }];
  }
  active(now) { return !!this.state && now - this.at < STALE[this.game]; }
  colors(keys, now) { return this.game === 'wrc' ? wrcColors(this.state, keys, now, this.road + (now - this.at) * roadSpeed(this.state)) : this.game === 'wot' ? wotColors(this, keys, now) : this.#cs2(keys, now); }
  // World of Tanks: a játék hangjából dolgozik. Nagy dörrenésre a tank lő, kisebbre távolabb csapódik be valami.
  hear(music, now) {
    const dt = Math.min(0.2, Math.max(0, now - this.heardAt)); this.heardAt = now; this.bands = music.bands;
    this.engine += (Math.min(1, music.level * 1.6) - this.engine) * (1 - Math.exp(-dt / 0.6));
    this.road += this.engine * dt * 14;
    const before = this.heard; this.heard = music.count;
    if (before === null || music.count <= before) return;
    const bass = (music.bands[0] + music.bands[1] + music.bands[2] + music.bands[3]) / 4, tone = (now * 5.3) % 1;
    if (bass > 0.5) this.shots = [...this.shots.slice(-3), { at: now, tone }];
    else this.far = [...this.far.slice(-3), { at: now, tone, x: 0.48 + 0.5 * ((now * 3.1) % 1) }];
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
const roadSpeed = (s) => 0.2 + clamp(s.speed / 55) * 3;
function wrcColors(s, keys, now, road) {
  const out = new Map(), has = new Set(keys.map((k) => k.id)), speed = clamp(s.speed / 55); // 55 m/s: közel 200 km/h
  const revs = clamp(s.shift > 0 ? s.shift : s.rpmMax > 0 ? (s.rpm / s.rpmMax - 0.5) * 2 : 0), shift = s.shift >= 0.97 && (now * 12) % 1 < 0.5;
  for (const k of keys) { // az út csíkjai a sebességgel futnak
    const stripe = ((k.x * 3 + road) % 1) < 0.22 && s.speed > 0.5;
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
// Alul a talaj, fölötte a tank, mögötte a csatazaj: a számsor a hangsávok, a felső sor a hangerő
const CAMO = [70, 170, 60], FLIGHT = 0.42;
function wotColors(l, keys, now) {
  const out = new Map(), aspect = keys[0]?.aspect ?? 0.3, shot = now - (l.shots.at(-1)?.at ?? -99), recoil = shot < 0.45 ? 0.09 * (1 - shot / 0.45) : 0, place = 0.05 - recoil * 0.3, road = l.road * 0.006;
  const from = { x: place + MUZZLE, v: keys.find((k) => k.fromBottom === 3)?.v ?? aspect * 0.4 }, wrap = (v) => ((v % 1) + 1) % 1;
  for (const k of keys) {
    const row = k.fromBottom ?? 0, body = row >= 1 && row <= 3 ? tank(k, place, recoil, CAMO, now) : null;
    // A tank() a lánctalpat az eltolásból görgeti; itt a motorhang hajtja
    const c = body ? (row === 1 ? (wrap(k.x * 11 + road * 11) < 0.5 ? [255, 150, 30] : [38, 22, 6]) : body) : row === 0 ? (wrap(k.x * 6 + road * 6) < 0.3 ? [80, 60, 22] : [26, 20, 8]) : [3, 8, 14];
    out.set(k.id, c);
  }
  N_ROW.forEach((id, i) => { if (out.has(id)) out.set(id, mul(mix([255, 60, 0], [255, 220, 120], i / 9), 0.06 + 0.9 * clamp(l.bands[i + 1] ?? 0))); });
  if (out.has(F_ROW[0])) bar(out, F_ROW, l.engine, (x) => mix(CAMO, [255, 150, 0], x));
  for (const k of keys) {
    let c = out.get(k.id);
    for (const h of l.shots) { const age = now - h.at, v = aspect * (0.35 + 0.25 * h.tone); c = add(cover(c, shell(k, from, { x: 0.82, v }, age / FLIGHT, FIRE)), muzzleFlash(k, from, age, FIRE)); c = cover(c, explosion(k, 0.82, v, age - FLIGHT, FIRE, 0.8, h.tone * 9)); }
    for (const h of l.far) c = cover(c, explosion(k, h.x, aspect * (0.2 + 0.4 * h.tone), now - h.at, FIRE, 0.35, h.tone * 9));
    out.set(k.id, c);
  }
  return out;
}
// Bemutató a játék elindítása nélkül: ugyanazt a feldolgozást járja végig
export const DEMO_LENGTH = 14;
// A csatazaj utánzata a bemutatóhoz
export function demoSound(t) {
  const hits = [[1.5, 1], [3.4, 0.3], [4.6, 1], [6, 0.3], [6.8, 0.35], [8, 1], [9.6, 0.3], [10.6, 1], [11.4, 1]].filter(([at]) => t >= at), [at, power] = hits.at(-1) ?? [-9, 0], fade = power * Math.exp(-(t - at) * 4);
  return { count: hits.length, level: 0.3 + 0.12 * Math.sin(t * 0.9) + fade * 0.4, bands: Array.from({ length: 16 }, (_, i) => clamp(0.12 + 0.1 * Math.sin(t * 7 + i * 1.9) + fade * (1 - i * 0.05))) };
}
export function demoState(game, t) {
  if (game === 'wot') return { running: true };
  if (game === 'wrc') {
    const cycle = t % 2.4, gear = 1 + (Math.floor(t / 2.4) % 5), braking = t > 11;
    return { shift: braking ? 0.2 : Math.min(1, cycle / 2.1), rpm: 4000, rpmMax: 8000, speed: braking ? Math.max(0, 45 - (t - 11) * 16) : 8 + t * 3.4, throttle: braking ? 0 : 1, brake: braking ? 1 : 0, handbrake: t > 12.4 ? 1 : 0, gear };
  }
  const fired = Math.min(24, Math.max(0, Math.floor((t - 1) * 5)));
  return { provider: { steamid: '1' }, round: { bomb: t < 5.5 ? undefined : t < 11.5 ? 'planted' : 'exploded' }, player: { steamid: '1', team: 'CT', activity: 'playing', state: { health: t < 3 ? 100 : t < 7 ? 62 : 18, flashed: t > 7 && t < 8 ? Math.round(255 * (8 - t)) : 0, burning: t > 8.5 && t < 9.8 ? 200 : 0, round_kills: t < 3.5 ? 0 : t < 9 ? 1 : 2 }, weapons: { weapon_1: { name: 'weapon_m4a1', ammo_clip: 30 - fired, ammo_clip_max: 30, state: 'active' } } } };
}
