// Pillanatnyi fények az effekt fölött: egérkattintás és DPI-váltás.
import { add, clamp, mix, mul } from './color.js';
import { BOOM_LENGTH, explosion, shell } from './animations.js';
import { ramp } from './effects.js';

export const FIRE = ramp(['#2a0400', '#ff3000', '#ff9a00', '#ffe9a0', '#ffffff']);
export const CLICK_EFFECTS = { shot: 'Lövés', boom: 'Robbanás', wave: 'Hullám', none: 'Semmi' };
export const DPI_COLORS = [[255, 40, 60], [40, 130, 255], [30, 230, 110], [255, 190, 20], [180, 70, 255]];
const LENGTH = { shot: 0.75, boom: 0.22 + BOOM_LENGTH, wave: 1.1, none: 0 }, FLY = 0.22;
export const clickAlive = (c, now) => now - c.at < LENGTH[c.kind];
// Egy villanást tesz a kép fölé úgy, hogy a fényes része eltakarja, ami mögötte van
export function cover(c, top) { const w = clamp(Math.max(...top) / 160); return c.map((v, i) => Math.min(255, v * (1 - w) + top[i])); }

// Az egér a billentyűzet jobb oldalán van, ezért minden onnan indul
export function clickLight(k, click, now) {
  const age = now - click.at, mid = k.aspect * (0.3 + 0.4 * click.tone);
  if (age < 0) return [0, 0, 0];
  if (click.kind === 'wave') { const d = Math.abs(Math.hypot(k.x - 1.05, k.v - k.aspect / 2) - age * 1.1); return d < 0.09 ? mul([90, 190, 255], (1 - d / 0.09) * (1 - age / LENGTH.wave * 0.6)) : [0, 0, 0]; }
  const target = click.kind === 'shot' ? -0.12 : 0.2 + click.tone * 0.5, q = (age - 0.04) / (click.kind === 'shot' ? 0.55 : FLY - 0.04);
  let c = q >= 0 && q <= 1 ? shell(k, { x: 1.05, v: mid }, { x: target, v: mid }, q, FIRE) : [0, 0, 0];
  if (age < 0.18) c = add(c, mul(FIRE(0.8), clamp(1 - (1.02 - k.x) / 0.16) * (1 - age / 0.18))); // torkolattűz a jobb szélen
  return click.kind === 'boom' ? add(c, explosion(k, target, mid, age - FLY, FIRE, 0.85, click.tone * 9)) : c;
}
export function clickMouse(zones, clicks, now) {
  for (const c of clicks) { const age = now - c.at, power = clamp(1 - age / 0.35); if (c.kind !== 'none' && power > 0) zones = zones.map((z) => cover(z, mul(c.kind === 'wave' ? [90, 190, 255] : mix(FIRE(0.55), [255, 255, 255], power * 0.7), power))); }
  return zones;
}
// DPI-váltás: a számsoron annyi fokozat világít, ahány van, az aktív a legerősebb
export function dpiLight(colors, digits, show) {
  const tone = DPI_COLORS[show.level % DPI_COLORS.length], out = new Map([...colors].map(([id, c]) => [id, mul(c, 0.18)]));
  digits.slice(0, show.count).forEach((id, i) => { if (out.has(id)) out.set(id, i === show.level ? tone : i < show.level ? mul(tone, 0.35) : [22, 22, 26]); });
  return out;
}
