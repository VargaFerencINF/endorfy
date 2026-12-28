// Az egér három fényzónája (bal, közép, jobb).
import { boost } from '../lights/color.js';
import { LIVE_EFFECTS, hexToRgb, hsl, palette, ramp } from '../lights/effects.js';

// A billentyűzet három harmadának uralkodó színe. Így minden effekt, jelenet és játék átmegy az egérre is.
export function mouseZones(colors, keys) {
  return [0, 1, 2].map((zone) => {
    let sum = [0, 0, 0], weight = 0, light = 0, n = 0;
    for (const k of keys) {
      if (Math.min(2, Math.floor(k.x * 3)) !== zone) continue;
      const c = colors.get(k.id) ?? [0, 0, 0], m = Math.max(c[0], c[1], c[2]), w = m * m;
      sum = sum.map((v, i) => v + c[i] * w); weight += w; light += m; n++;
    }
    if (!weight) return [0, 0, 0];
    const gain = Math.min(1, (light / n / 255) * 2.6); // kevés világító billentyű: halványabb egér
    return sum.map((v) => Math.round((v / weight) * gain));
  });
}
export const OWN_EFFECTS = { static: 'Három szín', spectrum: 'Színkör', wave: 'Hullám', aurora: 'Sarki fény', breathe: 'Lélegzés', heart: 'Szívverés', stars: 'Csillagok', disco: 'Diszkó', flash: 'Zenevillogás' };
export function ownZones(m, t, input) {
  const k = m.bright / 100;
  return [0, 1, 2].map((i) => {
    const key = { id: 200 + i, x: 0.2 + i * 0.3, y: 0.5, v: 0.14, aspect: 0.28, fromBottom: 2, top: 5 }, set = { stops: m.stops, pal: palette(m.stops), ramp: ramp(m.stops), count: m.stops.length, speed: 1, scale: 1, angle: 0 };
    const c = m.effect === 'static' ? hexToRgb(m.zones[i]) : m.effect === 'spectrum' ? hsl(t * 0.1 + i * 0.08) : m.effect === 'flash' ? set.pal(input.music.count * 0.381 + i * 0.1).map((v) => v * Math.min(1, input.music.beat + 0.5 * input.bands[[1, 6, 11][i]])) : LIVE_EFFECTS[m.effect].fn(key, t, set, input);
    return boost(c.map((v) => Math.max(0, Math.min(255, v))), k).map(Math.round);
  });
}
