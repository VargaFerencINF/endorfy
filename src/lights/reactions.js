// Pillanatnyi fények az effekt fölött: egérkattintás és DPI-váltás.
import { add, clamp, mix, mul } from './color.js';
import { BOOM_LENGTH, explosion, shell } from './animations.js';
import { ramp } from './effects.js';

export const FIRE = ramp(['#2a0400', '#ff3000', '#ff9a00', '#ffe9a0', '#ffffff']);
export const CLICK_EFFECTS = { shot: 'Lövés', boom: 'Robbanás', wave: 'Hullám', none: 'Semmi' };
export const DPI_COLORS = [[255, 40, 60], [40, 130, 255], [30, 230, 110], [255, 190, 20], [180, 70, 255]];
const LENGTH = { shot: 0.75, boom: 0.22 + BOOM_LENGTH, wave: 1.1, none: 0 }, FLY = 0.22;
// 'hit': egy jelenet lövedéke ér az egérhez; a billentyűzeten a jelenet maga rajzolja, itt csak az egér robban
LENGTH.hit = 1.7;
export const clickAlive = (c, now) => now - c.at < LENGTH[c.kind];
// Az egér helye a billentyűzethez képest: a jobb szélén túl, középmagasságban
export const MOUSE_AT = { x: 1.12, v: 0.46 };
// Egy villanást tesz a kép fölé úgy, hogy a fényes része eltakarja, ami mögötte van
export function cover(c, top) { const w = clamp(Math.max(...top) / 160); return c.map((v, i) => Math.min(255, v * (1 - w) + top[i])); }

// Az egér a billentyűzet jobb oldalán van, ezért minden onnan indul
export function clickLight(k, click, now) {
  const age = now - click.at, mid = k.aspect * (0.3 + 0.4 * click.tone);
  if (age < 0 || click.kind === 'hit') return [0, 0, 0];
  if (click.kind === 'wave') { const d = Math.abs(Math.hypot(k.x - 1.05, k.v - k.aspect / 2) - age * 1.1); return d < 0.09 ? mul(click.color ?? [90, 190, 255], (1 - d / 0.09) * (1 - age / LENGTH.wave * 0.6)) : [0, 0, 0]; }
  const target = click.kind === 'shot' ? -0.12 : 0.2 + click.tone * 0.5, q = (age - 0.04) / (click.kind === 'shot' ? 0.55 : FLY - 0.04);
  let c = q >= 0 && q <= 1 ? shell(k, { x: 1.05, v: mid }, { x: target, v: mid }, q, FIRE) : [0, 0, 0];
  if (age < 0.18) c = add(c, mul(FIRE(0.8), clamp(1 - (1.02 - k.x) / 0.16) * (1 - age / 0.18))); // torkolattűz a jobb szélen
  return click.kind === 'boom' ? add(c, explosion(k, target, mid, age - FLY, FIRE, 0.85, click.tone * 9)) : c;
}
export function clickMouse(zones, clicks, now) {
  for (const c of clicks) {
    const a = now - c.at; if (c.kind !== 'hit' || a < 0 || a >= LENGTH.hit) continue;
    // Fehér villanás, tűzgömb, majd zónánként máshogy pislákoló parázs
    zones = zones.map((z, i) => { const life = 1 - a / LENGTH.hit, flick = 0.75 + 0.25 * Math.sin(a * 31 + i * 2.3) * Math.sin(a * 13 + i), hot = clamp((life ** 1.3) * flick * (c.big ? 1.15 : 1)); return a < 0.09 ? [255, 255, 255] : cover(z.map((v) => v * (1 - life)), mul(FIRE(0.2 + 0.75 * hot), clamp(hot * 1.6))); });
  }
  for (const c of clicks) { if (c.kind === 'hit') continue; const age = now - c.at, power = clamp(1 - age / 0.35); if (c.kind !== 'none' && power > 0) zones = zones.map((z) => cover(z, mul(c.kind === 'wave' ? c.color ?? [90, 190, 255] : mix(FIRE(0.55), [255, 255, 255], power * 0.7), power))); }
  return zones;
}
// DPI-váltás: a számsoron annyi fokozat világít, ahány van, az aktív a legerősebb
export function dpiLight(colors, digits, show) {
  const tone = DPI_COLORS[show.level % DPI_COLORS.length], out = new Map([...colors].map(([id, c]) => [id, mul(c, 0.18)]));
  digits.slice(0, show.count).forEach((id, i) => { if (out.has(id)) out.set(id, i === show.level ? tone : i < show.level ? mul(tone, 0.35) : [22, 22, 26]); });
  return out;
}
