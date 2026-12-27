// Színek, átmenetek és effektek. Minden effekt: (billentyű, idő, beállítások, bemenet) => [r, g, b]
// A billentyű x és y koordinátája 0 és 1 közötti; az u a valódi arányt tartja (szélesség = 1).

import { add, clamp, fract, hash, hexToRgb, mix, mul, rgbToHex } from './color.js';
import { BOOM_LENGTH, FIRE_AT, HIT_AT, TANK_LENGTH, boomScene, tankScene } from './animations.js';

import { AIR_CUES, AIR_LENGTH, DUEL_CUES, DUEL_LENGTH, MINES_CUES, MINES_LENGTH, NUKE_CUES, NUKE_LENGTH, airScene, duelScene, minesScene, nukeScene } from './battle.js';
import { TANK2_CUES, TANK2_LENGTH, tank2Scene } from './tank2.js';

import { HUEY_CUES, HUEY_LENGTH, JUNGLE_CUES, JUNGLE_LENGTH, NAPALM_CUES, NAPALM_LENGTH, hueyScene, jungleScene, napalmScene } from './vietnam.js';

export { hexToRgb, rgbToHex };

export function hsl(h, s = 1, l = 0.5) {
  const f = (n) => {
    const k = (n + fract(h) * 12) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

export function noise(x, y, z = 0) {
  const s = (t) => t * t * (3 - 2 * t);
  const layer = (zi) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = s(x - xi), fy = s(y - yi);
    const h = (i, j) => hash(xi + i + zi * 57, yi + j + zi * 113);
    return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fy) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fy;
  };
  const zi = Math.floor(z), fz = s(z - zi);
  return layer(zi) * (1 - fz) + layer(zi + 1) * fz;
}

// Körbeérő átmenet: az utolsó szín visszasimul az elsőbe.
export function palette(stops) {
  const colors = stops.map(hexToRgb);
  return (u) => {
    const p = fract(u) * colors.length, i = Math.floor(p);
    return mix(colors[i % colors.length], colors[(i + 1) % colors.length], p - i);
  };
}
// Nyitott átmenet 0-tól 1-ig.
export function ramp(stops) {
  const colors = stops.map(hexToRgb);
  if (colors.length === 1) return () => colors[0];
  return (u) => {
    const p = clamp(u) * (colors.length - 1), i = Math.min(colors.length - 2, Math.floor(p));
    return mix(colors[i], colors[i + 1], p - i);
  };
}

const along = (k, angle) => {
  const a = (angle * Math.PI) / 180;
  return (k.x - 0.5) * Math.cos(a) + (k.v - k.aspect / 2) * Math.sin(a);
};

// 5 pont magas betűk a futó felirathoz; minden betű soronként, szóközzel elválasztva.
const FONT = Object.fromEntries(`A 010 101 111 101 101|B 110 101 110 101 110|C 011 100 100 100 011|D 110 101 101 101 110|E 111 100 110 100 111|F 111 100 110 100 100|G 011 100 101 101 011|H 101 101 111 101 101|I 111 010 010 010 111|J 001 001 001 101 010|K 101 101 110 101 101|L 100 100 100 100 111|M 10001 11011 10101 10001 10001|N 1001 1101 1011 1001 1001|O 010 101 101 101 010|P 110 101 110 100 100|Q 0110 1001 1001 1010 0101|R 110 101 110 101 101|S 011 100 010 001 110|T 111 010 010 010 010|U 101 101 101 101 111|V 101 101 101 101 010|W 10001 10001 10101 11011 10001|X 101 101 010 101 101|Y 101 101 010 010 010|Z 111 001 010 100 111|0 111 101 101 101 111|1 010 110 010 010 111|2 110 001 010 100 111|3 110 001 010 001 110|4 101 101 111 001 001|5 111 100 110 001 110|6 011 100 111 101 111|7 111 001 010 010 010|8 111 101 111 101 111|9 111 101 111 001 110|! 1 1 1 0 1|? 110 001 010 000 010|. 0 0 0 0 1|, 00 00 00 01 10|: 0 1 0 1 0|- 000 000 111 000 000|+ 000 010 111 010 000|♥ 01010 11111 11111 01110 00100`.split('|').map((g) => [g[0], g.slice(2).split(' ')]));
let textCache = { text: null, rows: [] };
function textPixel(text, k, t) {
  if (textCache.text !== text) {
    const rows = ['', '', '', '', ''];
    for (const c of text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()) {
      const g = FONT[c] ?? ['00', '00', '00', '00', '00'];
      rows.forEach((_, i) => { rows[i] += `${g[i]}0`; });
    }
    textCache = { text, rows };
  }
  const width = textCache.rows[0].length + 20, col = Math.floor((k.x * 20 + t * 5) % width) - 20 + 1;
  const row = 4 - (k.fromBottom ?? 0); // a számsortól a legalsó sorig
  return row >= 0 && col >= 0 && textCache.rows[row][col] === '1';
}

// Kész hangulatok: effekt, színek és finomhangolás egyben.
export const MOODS = [
  ['Északi éj', { effect: 'aurora', stops: ['#00ff9d', '#00b3ff', '#7a2bff'], speed: 0.8, scale: 1 }],
  ['Naplemente', { effect: 'wave', stops: ['#ff2e63', '#ff8a00', '#ffd23f', '#7a1fa2'], speed: 0.4, scale: 0.7, angle: 90 }],
  ['Mélytenger', { effect: 'ocean', stops: ['#020a3a', '#0061ff', '#3af0ff'], speed: 0.9, scale: 1 }],
  ['Tábortűz', { effect: 'ember', stops: ['#3a0000', '#ff3d00', '#ffb300', '#fff0b0'], speed: 1.3, scale: 1 }],
  ['Neonváros', { effect: 'plasma', stops: ['#ff00c8', '#00e5ff', '#3b00ff'], speed: 1.4, scale: 0.9 }],
  ['Hacker', { effect: 'matrix', stops: ['#00ff41'], speed: 1.2, scale: 1 }],
  ['Lávafolyam', { effect: 'lava', stops: ['#250000', '#ff2200', '#ffc400'], speed: 1.2, scale: 1.1 }],
  ['Szilveszter', { effect: 'fireworks', stops: ['#ffd700', '#ff2d55', '#2bd9ff', '#7dff5c'], speed: 1, scale: 1.2 }],
  ['Házibuli', { effect: 'disco', stops: ['#ff0055', '#ffee00', '#00ffcc', '#8800ff'], speed: 1, scale: 1 }],
  ['Csillagos ég', { effect: 'stars', stops: ['#3355ff', '#ffffff', '#99ccff'], speed: 0.6, scale: 1.2 }],
  ['Jégverés', { effect: 'rain', stops: ['#aef1ff', '#4aa8ff', '#ffffff'], speed: 2, scale: 1.4 }],
  ['Tankcsata', { effect: 'tank', stops: ['#2fbf1f', '#a01000', '#ff4a00', '#ffb000', '#fff6d0'], speed: 1, scale: 1 }],
  ['Plazmabomba', { effect: 'boom', stops: ['#1a0a5e', '#5b2bff', '#22c8ff', '#f0fbff'], speed: 1, scale: 1.2 }],
  ['Őrjárat', { effect: 'scanner', stops: ['#ff0000'], speed: 1.2, scale: 1 }],
];

// A jelenetek első színe a tanké, a többi a tűz skálája a parázstól a fehér izzásig.
function sceneColors(p, withBody) {
  if (p.quiet) return { ...p, heat: p.ramp, body: p.ramp(0) };
  const n = p.count ?? 2, from = withBody && n > 1 ? 1 / (n - 1) : 0;
  return { ...p, body: p.ramp(0), heat: (u) => p.ramp(from + clamp(u) * (1 - from)) };
}

export const LIVE_EFFECTS = {
  aurora: { name: 'Sarki fény', hint: 'Lassan áramló színfoltok.', uses: ['speed', 'scale'],
    stops: ['#00ff9d', '#00b3ff', '#7a2bff'],
    fn: (k, t, p) => {
      const n = noise(k.x * 3 * p.scale + t * 0.12, k.v * 4 * p.scale, t * 0.25);
      return mul(p.pal(n * 1.2 + k.x * 0.25 + t * 0.03), 0.25 + 0.75 * clamp(noise(k.x * 4 * p.scale - t * 0.2, k.v * 3, t * 0.4 + 9) * 1.5 - 0.2));
    } },
  wave: { name: 'Hullám', hint: 'Az átmenet a megadott irányba vonul.', uses: ['speed', 'scale', 'angle'],
    stops: ['#ff2d55', '#ffb000', '#00e59b', '#1677ff', '#b04dff'],
    fn: (k, t, p) => p.pal(along(k, p.angle) * p.scale - t * 0.2) },
  plasma: { name: 'Plazma', hint: 'Egymásba folyó hullámok.', uses: ['speed', 'scale'],
    stops: ['#3b00ff', '#ff00a8', '#ff8a00', '#00d5ff'],
    fn: (k, t, p) => {
      const s = 7 * p.scale;
      return p.pal((Math.sin(k.x * s + t) + Math.sin(k.v * s * 1.6 - t * 0.7) + Math.sin(Math.hypot(k.x - 0.5, k.v - 0.15) * s * 1.8 - t * 1.3)) / 6 + 0.5);
    } },
  breathe: { name: 'Lélegzés', hint: 'Az egész billentyűzet együtt lüktet, minden lélegzet új színnel.', uses: ['speed'],
    stops: ['#00c8ff', '#7a4dff', '#ff3d9a', '#00e5a0'],
    fn: (k, t, p) => mul(p.pal(Math.floor(t * 0.3) / p.count), 0.04 + 0.96 * Math.sin(Math.PI * fract(t * 0.3)) ** 2) },
  ember: { name: 'Parázs', hint: 'Alul izzik, felfelé elhal. Meleg palettával tűz, hideggel jég.', uses: ['speed', 'scale'],
    stops: ['#3a0000', '#ff3d00', '#ffb300', '#fff0b0'],
    fn: (k, t, p) => {
      const n = noise(k.x * 8 * p.scale, k.y * 2.5 + t * 1.4, t * 0.6);
      const heat = clamp(n * 1.3 - (1 - k.y) * 0.75 + 0.25);
      return mul(p.ramp(heat), 0.08 + 0.92 * heat);
    } },
  rain: { name: 'Eső', hint: 'Cseppek hullanak oszloponként.', uses: ['speed', 'scale'],
    stops: ['#0066ff', '#00c8ff', '#8fe3ff'],
    fn: (k, t, p) => {
      const cols = Math.round(20 * p.scale), c = Math.floor(k.x * cols), sp = 0.35 + hash(c) * 0.5;
      const run = t * sp + hash(c, 3), head = fract(run) * 1.7 - 0.2, d = head - k.y;
      return mul(p.pal(hash(c, Math.floor(run))), d >= -0.08 && d < 0.6 ? (1 - Math.max(0, d) / 0.6) ** 1.6 : 0.02);
    } },
  stars: { name: 'Csillagok', hint: 'Véletlenszerűen felizzó billentyűk.', uses: ['speed', 'scale'],
    stops: ['#3a5cff', '#a9c8ff', '#ffffff', '#ffd48a'],
    fn: (k, t, p) => {
      const run = t * 0.45 + hash(k.id) * 7, cycle = Math.floor(run);
      return hash(k.id, cycle) < 0.3 * p.scale ? mul(p.pal(hash(k.id, cycle + 5)), Math.sin(Math.PI * fract(run)) ** 2) : mul(p.pal(0), 0.03);
    } },
  rings: { name: 'Gyűrűk', hint: 'Gyűrűk futnak szét. Minden leütés is indít egyet.', uses: ['speed', 'scale'], reactive: true,
    stops: ['#00c8ff', '#b04dff', '#ff3d9a'],
    fn: (k, t, p, input) => {
      let c = mul(p.pal(0), 0.05);
      const hit = (x, v, age, tone) => {
        const d = Math.abs(Math.hypot(k.x - x, k.v - v) - age * 0.45);
        const w = 0.07 * p.scale;
        if (d < w && age < 2.2) c = add(c, mul(p.pal(tone), (1 - d / w) * (1 - age / 2.2)));
      };
      for (let i = 0; i < 3 && !p.quiet; i++) {
        const run = t * 0.4 + i / 3, n = Math.floor(run);
        hit(hash(n, i), hash(n, i + 9) * k.aspect, fract(run) * 2.5, hash(n, i + 4));
      }
      for (const h of input.hits) hit(h.x, h.v, (input.now - h.at) * p.speed, h.tone);
      return c;
    } },
  ocean: { name: 'Óceán', hint: 'Hullámzó víztükör, a felszín fölött sötét.', uses: ['speed', 'scale'],
    stops: ['#020a3a', '#0061ff', '#3af0ff'],
    fn: (k, t, p) => {
      const top = 0.35 + 0.22 * Math.sin(k.x * 5 * p.scale + t * 1.1) + 0.12 * Math.sin(k.x * 11 * p.scale - t * 0.8), d = k.y - top;
      return d < -0.12 ? mul(p.ramp(0), 0.06) : mul(p.ramp(clamp(1 - d * 1.4)), 0.35 + 0.65 * clamp(1 - Math.abs(d) * 1.6));
    } },
  lava: { name: 'Lávalámpa', hint: 'Lassan úszó, összeolvadó buborékok.', uses: ['speed', 'scale'],
    stops: ['#5a0080', '#ff1e56', '#ff8a00', '#ffe070'],
    fn: (k, t, p) => {
      let f = 0;
      for (let i = 0; i < 6; i++) {
        const x = 0.5 + 0.48 * Math.sin(t * (0.11 + i * 0.03) + i * 2.1), v = k.aspect * (0.5 + 0.55 * Math.sin(t * (0.17 + i * 0.025) + i * 4.7));
        f += (0.0075 * p.scale) / ((k.x - x) ** 2 + (k.v - v) ** 2 + 0.002);
      }
      return mul(p.ramp(clamp(f * 0.45 - 0.2)), 0.1 + 0.9 * clamp(f * 0.8 - 0.3));
    } },
  matrix: { name: 'Mátrix', hint: 'Lefelé futó kódsorok, világos fejjel.', uses: ['speed', 'scale'],
    stops: ['#00ff41'],
    fn: (k, t, p) => {
      const c = Math.floor(k.x * 22 * p.scale), run = t * (0.3 + hash(c, 2) * 0.6) + hash(c) * 9, d = fract(run) * 1.9 - k.y;
      if (d < 0 || d > 0.9) return mul(p.pal(0), 0.03);
      return d < 0.17 ? mix(p.pal(0), [255, 255, 255], 0.7) : mul(p.pal(0), (1 - d / 0.9) * (0.55 + 0.45 * hash(k.id, Math.floor(t * 8))));
    } },
  fireworks: { name: 'Tűzijáték', hint: 'Rakéták szállnak fel, és szétrobbannak.', uses: ['speed', 'scale'],
    stops: ['#ff2d55', '#ffd000', '#00e5ff', '#b04dff', '#35e06b'],
    fn: (k, t, p) => {
      let c = [0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const run = t * 0.55 + i * 0.27, n = Math.floor(run), age = fract(run), x = 0.1 + 0.8 * hash(n, i), y = 0.15 + 0.35 * hash(n, i + 8);
        if (age < 0.3) {
          const h = 1 - (age / 0.3) * (1 - y);
          if (Math.abs(k.x - x) < 0.03 && Math.abs(k.y - h) < 0.13) c = add(c, [255, 220, 170]);
        } else {
          const a = (age - 0.3) / 0.7, d = Math.hypot(k.x - x, k.v - y * k.aspect), edge = a ** 0.6 * 0.26 * p.scale;
          if (d < edge + 0.03) c = add(c, mul(p.pal(hash(n, i + 5)), (1 - a) ** 1.5 * (0.35 + 0.65 * clamp(1 - Math.abs(d - edge) / 0.07)) * (0.7 + 0.3 * hash(k.id, Math.floor(t * 14)))));
        }
      }
      return c;
    } },
  scanner: { name: 'Pásztázó', hint: 'Ide-oda futó fénysáv, hosszú csóvával.', uses: ['speed', 'scale'],
    stops: ['#ff1010'],
    fn: (k, t, p) => {
      const phase = fract(t * 0.35), forth = phase < 0.5, x = forth ? phase * 2 : 2 - phase * 2, d = forth ? x - k.x : k.x - x;
      return mul(p.pal(k.x), d < -0.03 ? 0.02 : clamp(1 - Math.max(0, d) / (0.35 * p.scale)) ** 2);
    } },
  heart: { name: 'Szívverés', hint: 'Dupla dobbanás a billentyűzet közepéből.', uses: ['speed'],
    stops: ['#ff0f3c', '#ff4f86'],
    fn: (k, t, p) => {
      const q = fract(t * 0.9), beat = Math.exp(-((q - 0.12) ** 2) / 0.003) + 0.7 * Math.exp(-((q - 0.36) ** 2) / 0.005);
      const d = Math.hypot((k.x - 0.5) * 0.7, k.v - k.aspect / 2);
      return mul(p.ramp(clamp(d * 2.4)), 0.05 + 0.95 * clamp(beat * (1.25 - d * 2.2)));
    } },
  disco: { name: 'Diszkó', hint: 'Ütemre váltakozó színes kockák.', uses: ['speed', 'scale'],
    stops: ['#ff00c8', '#00e5ff', '#ffe600', '#35ff5a', '#7a2bff'],
    fn: (k, t, p) => {
      const n = Math.floor(t * 2), a = fract(t * 2), cell = (m) => hash(Math.floor(k.x * 9 / p.scale) + m * 3, Math.floor(k.y * 3) + m * 7);
      return mul(p.pal(cell(n)), 0.25 + 0.75 * (1 - a * 0.6) * (cell(n + 40) > 0.35 ? 1 : 0.15));
    } },
  text: { name: 'Futó felirat', hint: 'A szöveged végigfut a billentyűzeten.', uses: ['speed'],
    stops: ['#ff3d9a', '#ffd000', '#00e5ff'],
    fn: (k, t, p) => (textPixel(p.text, k, t) ? p.ramp(k.x) : mul(p.ramp(1 - k.x), 0.03)) },
  tank: { name: 'Tanklövés', hint: 'Egy tank előregördül és tüzel. Ha gépelsz, a leütött billentyűt veszi célba.', uses: ['speed', 'scale'], reactive: true, scene: true, flight: 0.4, layer: true, length: TANK_LENGTH, cues: [[FIRE_AT, 'shot'], [HIT_AT, 'boom']],
    stops: ['#2fbf1f', '#a01000', '#ff4a00', '#ffb000', '#fff6d0'], fn: (k, t, p, input) => tankScene(k, t, sceneColors(p, true), input) },
  tank2: { name: 'Tanklövés 2', hint: 'Éjszakai ütközet: célzás, lepattanó lövés, válaszcsapás, átütés, és az ellenfél tornya elrepül. Ha gépelsz, a leütött billentyűt is lövi.', uses: ['speed', 'scale'], reactive: true, scene: true, flight: 0.32, length: TANK2_LENGTH, cues: TANK2_CUES,
    stops: ['#58b832', '#8a1000', '#ff4a00', '#ffb000', '#fff6d0'], fn: (k, t, p, input) => tank2Scene(k, t, sceneColors(p, true), input) },
  boom: { name: 'Robbanás', hint: 'Lökéshullám, tűzgömb és szétrepülő szilánkok. Minden leütés robban.', uses: ['speed', 'scale'], reactive: true, scene: true, layer: true, length: BOOM_LENGTH, cues: [[0, 'boom']],
    stops: ['#a01000', '#ff4a00', '#ffb000', '#fff6d0'], fn: (k, t, p, input) => boomScene(k, t, sceneColors(p, false), input) },
  duel: { name: 'Tankpárbaj', hint: 'Két tank lő egymásra a két szélről, a vesztes felrobban. Hogy melyik, az minden körben más.', uses: ['speed', 'scale'], reactive: true, scene: true, length: DUEL_LENGTH, cues: DUEL_CUES,
    stops: ['#2fbf1f', '#a01000', '#ff4a00', '#ffb000', '#fff6d0'], fn: (k, t, p, input) => duelScene(k, t, sceneColors(p, true), input) },
  air: { name: 'Légicsapás', hint: 'Egy bombázó végigrepül fölötted, és sorban ledobja a bombáit. Minden leütésre is hull egy.', uses: ['speed', 'scale'], reactive: true, scene: true, length: AIR_LENGTH, cues: AIR_CUES,
    stops: ['#6f8fb8', '#a01000', '#ff4a00', '#ffb000', '#fff6d0'], fn: (k, t, p, input) => airScene(k, t, sceneColors(p, true), input) },
  mines: { name: 'Aknamező', hint: 'A pirosan pislogó billentyűk aknák. Ha gépelés közben rálépsz egyre, robban, és viszi a szomszédait is.', uses: ['speed', 'scale'], reactive: true, scene: true, length: MINES_LENGTH, cues: MINES_CUES,
    stops: ['#a01000', '#ff4a00', '#ffb000', '#fff6d0'], fn: (k, t, p, input) => minesScene(k, t, sceneColors(p, false), input) },
  nuke: { name: 'Atombomba', hint: 'Sziréna, visszaszámlálás, vakító villanás, aztán a gombafelhő.', uses: ['speed', 'scale'], reactive: true, scene: true, length: NUKE_LENGTH, cues: NUKE_CUES,
    stops: ['#8a0c00', '#ff3c00', '#ffa200', '#fff3c4'], fn: (k, t, p, input) => nukeScene(k, t, sceneColors(p, false), input) },
  huey: { name: 'Helikopterek alkonyatkor', hint: 'UH-1-esek köteléke húz át a naplementében a folyó fölött. A fedélzeti lövész nyomjelzőkkel lő, leütésre oda is odacsap.', uses: ['speed', 'scale'], reactive: true, scene: true, flight: 0.12, war: true, length: HUEY_LENGTH, cues: HUEY_CUES,
    stops: ['#1a0a40', '#8c1050', '#f03a10', '#ffb030'], fn: hueyScene },
  jungle: { name: 'Dzsungelharc', hint: 'Éjszaka, monszuneső. Piros és zöld nyomjelzők cikáznak a lombok közt, villámlik, majd világítórakéta ereszkedik le. Leütésre te is lősz.', uses: ['speed'], reactive: true, scene: true, war: true, length: JUNGLE_LENGTH, cues: JUNGLE_CUES,
    stops: ['#02200c', '#0f7a2a', '#66c22e', '#ff2010', '#38ff5a'], fn: jungleScene },
  napalm: { name: 'Napalm hajnalban', hint: 'Két gép húz el alacsonyan, mögöttük végigfut a tűzfal a dzsungel szélén, aztán fekete füst és szálló parázs marad.', uses: ['speed', 'scale'], reactive: true, scene: true, war: true, length: NAPALM_LENGTH, cues: NAPALM_CUES,
    stops: ['#0a1c4a', '#4a2a68', '#d8683c', '#ffc27a', '#1c7a30'], fn: napalmScene },
  trail: { name: 'Utánfény', hint: 'A leütött billentyű felizzik, majd lassan elhalványul.', uses: ['speed'], reactive: true,
    stops: ['#ffffff', '#00e5ff', '#7a4dff'],
    fn: (k, t, p, input) => {
      const at = input.last.get(k.id), age = at === undefined ? 9 : (input.now - at) * p.speed;
      return age < 1.6 ? mul(p.ramp(age / 1.6), (1 - age / 1.6) ** 1.3) : mul(p.pal(0.5), 0.03);
    } },
  heat: { name: 'Felhevülés', hint: 'Minél többet gépelsz egy környéken, annál forróbb lesz.', uses: ['scale'], reactive: true,
    stops: ['#0a1a7a', '#b0008a', '#ff3c00', '#ffd000', '#ffffff'],
    fn: (k, t, p, input) => { const h = clamp((input.heat.get(k.id) ?? 0) * p.scale); return mul(p.ramp(h), 0.05 + 0.95 * h); } },
  cross: { name: 'Kereszt', hint: 'A leütés sorában és oszlopában fut szét a fény.', uses: ['speed', 'scale'], reactive: true,
    stops: ['#00ffc8', '#1677ff', '#b04dff'],
    fn: (k, t, p, input) => {
      let c = mul(p.pal(0), 0.03);
      for (const h of input.hits) {
        const age = (input.now - h.at) * p.speed, dx = Math.abs(k.x - h.x), dv = Math.abs(k.v - h.v);
        if (age > 1.2) continue;
        const near = dv < 0.02 ? dx : dx < 0.022 ? dv : 9;
        if (near < age * 1.1) c = add(c, mul(p.pal(h.tone), (1 - age / 1.2) * clamp(1 - near / (0.6 * p.scale))));
      }
      return c;
    } },
  sparks: { name: 'Szikrák', hint: 'Minden leütésből szikrák pattannak a szomszédos billentyűkre.', uses: ['speed', 'scale'], reactive: true,
    stops: ['#ffb300', '#ff5a00', '#fff0b0'],
    fn: (k, t, p, input) => {
      let c = mul(p.pal(0), 0.03);
      for (const h of input.hits) {
        const age = (input.now - h.at) * p.speed, d = Math.hypot(k.x - h.x, k.v - h.v), seed = hash(k.id, h.tone * 99);
        if (age < 1 && d < 0.17 * p.scale && (d < 0.02 || seed < 0.5)) c = add(c, mul(p.pal(h.tone + seed * 0.2), (1 - age) * clamp(1 - Math.abs(age * 0.3 - d) / 0.12)));
      }
      return c;
    } },
  flash: { name: 'Zenevillogás', hint: 'A gépen éppen szóló zenére villog: ütemre az egész billentyűzet új színre vált, közben minden billentyű a saját hangmagasságára pislákol.', uses: ['scale'], needs: 'audio',
    stops: ['#ff2d55', '#ffd000', '#35e06b', '#00b3ff', '#b04dff'],
    fn: (k, t, p, input) => {
      const m = input.music, own = hash(k.id, 3), band = input.bands[Math.floor(own * 16)] * p.scale;
      const base = p.pal(m.count * 0.381 + own * 0.12), spark = clamp(band * 1.15 - 0.2) ** 1.4;
      const hit = m.beat * Math.min(1, 0.55 + 0.45 * p.scale);
      return mix(mul(base, clamp(0.02 + 0.6 * spark + hit)), [255, 255, 255], clamp(hit - 0.72) * 1.6);
    } },
  audio: { name: 'Hangsáv', hint: 'A hang mélyebb részei balra, a magasak jobbra ugranak.', uses: ['scale'], needs: 'audio',
    stops: ['#00e5a0', '#ffe600', '#ff2d2d'],
    fn: (k, t, p, input) => {
      const level = clamp(input.bands[Math.min(15, Math.floor(k.x * 16))] * p.scale);
      const top = 1 - k.y;
      return mul(p.ramp(top), top <= level ? 1 : Math.max(0.05, 1 - (top - level) * 6));
    } },
  screen: { name: 'Képernyő', hint: 'A megosztott képernyő vagy ablak színeit teríti szét a billentyűkön.', uses: [], needs: 'screen',
    fn: (k, t, p, input) => {
      const s = input.screen;
      if (!s) return [0, 0, 0];
      const i = (Math.min(s.height - 1, Math.floor(k.y * s.height)) * s.width + Math.min(s.width - 1, Math.floor(k.x * s.width))) * 4;
      return [s.data[i], s.data[i + 1], s.data[i + 2]];
    } },
  beat: { name: 'Hanglüktetés', hint: 'A basszus a középről indulva az egész billentyűzetet megmozgatja.', uses: ['scale'], needs: 'audio',
    stops: ['#b04dff', '#ff3d9a', '#00e5ff'],
    fn: (k, t, p, input) => {
      const b = input.bands, bass = clamp((b[0] + b[1] + b[2]) / 3 * p.scale), high = clamp((b[9] + b[10] + b[11]) / 3 * p.scale), d = Math.abs(k.x - 0.5) * 2;
      return add(mul(p.ramp(d), clamp((bass * 1.5 - d) * 2.5)), mul([255, 255, 255], hash(k.id, Math.floor(input.now * 12)) < high * 0.35 ? high : 0));
    } },
  code: { name: 'Saját képlet', hint: 'Írd meg a saját effektedet egyetlen kifejezéssel.', uses: ['speed'],
    stops: ['#00e5a0', '#1677ff', '#b04dff'],
    fn: (k, t, p) => p.code?.(k, t) ?? [0, 0, 0] },
};

// A kifejezés [r, g, b] tömböt ad vissza (0 és 255 között).
export function compileFormula(source, pal) {
  const fn = new Function('x', 'y', 't', 'i', 'szin', 'hsl', 'zaj', 'sin', 'cos', 'abs', 'tavolsag', 'veletlen', `"use strict"; return (${source});`);
  const run = (k, t) => {
    const c = fn(k.x, k.y, t, k.id, pal, hsl, noise, Math.sin, Math.cos, Math.abs, (a, b) => Math.hypot(k.x - a, (k.y - b) * k.aspect), hash);
    if (!Array.isArray(c) || c.length !== 3 || !c.every(Number.isFinite)) throw new Error('A képletnek három számot kell adnia: [piros, zöld, kék]');
    return c;
  };
  run({ x: 0.3, y: 0.4, id: 5, aspect: 0.3 }, 1);
  return run;
}

// A billentyűzetbe épített effektek. A preview csak közelítő rajz a képernyőre.
const rainbow = (u) => hsl(u);
const tone = (p, u) => (p.random ? rainbow(u) : p.color);
const pulse = (k, t, p, shape) => {
  let c = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const run = t * 0.7 + i / 3, n = Math.floor(run), age = fract(run);
    c = add(c, mul(tone(p, hash(n, i)), shape(k, age, hash(n, i + 7), hash(n, i + 3)) * (1 - age)));
  }
  return c;
};
export const HARDWARE_MODES = [
  { id: 6, name: 'Állandó', color: 1, preview: (k, t, p) => tone(p, k.x) },
  { id: 5, name: 'Lélegzés', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, Math.floor(t * 0.5) * 0.17), Math.sin(Math.PI * fract(t * 0.5)) ** 2) },
  { id: 4, name: 'Színkör', speed: 1, preview: (k, t) => rainbow(t * 0.15) },
  { id: 1, name: 'Hullám', color: 1, speed: 1, dir: ['Balra', 'Jobbra'], preview: (k, t, p) => (p.random ? rainbow(k.x + t * 0.4 * p.sign) : mul(p.color, 0.5 + 0.5 * Math.sin(6.28 * (k.x * 2 + t * 0.5 * p.sign)))) },
  { id: 2, name: 'Felhők', color: 1, speed: 1, dir: ['Balra', 'Jobbra'], preview: (k, t, p) => (p.random ? rainbow(k.x * 0.4 + t * 0.2 * p.sign) : mul(p.color, 0.5 + 0.5 * Math.sin(6.28 * (k.x * 0.7 + t * 0.3 * p.sign)))) },
  { id: 3, name: 'Örvény', color: 1, speed: 1, dir: ['Óramutató szerint', 'Visszafelé'], preview: (k, t, p) => { const a = Math.atan2(k.v - k.aspect / 2, k.x - 0.5) / 6.283; return p.random ? rainbow(a - t * 0.3 * p.sign) : mul(p.color, fract(a - t * 0.3 * p.sign)); } },
  { id: 12, name: 'Függőleges hullám', speed: 1, dir: ['Felfelé', 'Lefelé'], preview: (k, t, p) => rainbow(k.y * 0.6 + t * 0.4 * p.sign) },
  { id: 18, name: 'Körhullám', dir: ['Befelé', 'Kifelé'], preview: (k, t, p) => rainbow(Math.hypot(k.x - 0.5, k.v - k.aspect / 2) * 1.6 + t * 0.4 * p.sign) },
  { id: 7, name: 'Leütésre felvillan', color: 1, speed: 1, preview: (k, t, p) => pulse(k, t, p, (q, a, x, y) => (Math.hypot(q.x - x, q.v - y * q.aspect) < 0.035 ? 1 : 0)) },
  { id: 8, name: 'Leütésre gyűrű', color: 1, speed: 1, preview: (k, t, p) => pulse(k, t, p, (q, a, x, y) => clamp(1 - Math.abs(Math.hypot(q.x - x, q.v - y * q.aspect) - a * 0.6) / 0.06)) },
  { id: 9, name: 'Leütésre csík', color: 1, speed: 1, preview: (k, t, p) => pulse(k, t, p, (q, a, x, y) => (Math.abs(q.y - y) < 0.1 ? clamp(1 - Math.abs(Math.abs(q.x - x) - a) / 0.1) : 0)) },
  { id: 10, name: 'Csillagok', color: 1, speed: 1, preview: (k, t, p) => { const r = t * 0.9 + hash(k.id) * 5; return hash(k.id, Math.floor(r)) < 0.3 ? mul(tone(p, hash(k.id, 2)), Math.sin(Math.PI * fract(r))) : [0, 0, 0]; } },
  { id: 15, name: 'Eső', color: 1, speed: 1, preview: (k, t, p) => { const c = Math.floor(k.x * 20), d = fract(t * (0.4 + hash(c) * 0.4) + hash(c, 1)) * 1.5 - k.y; return d >= 0 && d < 0.5 ? mul(tone(p, hash(c, 2)), 1 - d * 2) : [0, 0, 0]; } },
  { id: 11, name: 'Virágok', speed: 1, preview: (k, t) => pulse(k, t, { random: true }, (q, a, x, y) => (Math.hypot(q.x - x, q.v - y * q.aspect) < a * 0.35 ? 1 : 0)) },
  { id: 13, name: 'Szinusz', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, k.x + t * 0.1), clamp(1 - Math.abs(k.y - 0.5 - 0.4 * Math.sin(k.x * 7 + t * 2)) * 4)) },
  { id: 14, name: 'Halmozódás', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, k.y), k.x < fract(t * 0.25 + Math.floor(k.y * 5) * 0.13) ? 1 : 0.02) },
  { id: 16, name: 'Pásztázás', color: 1, speed: 1, preview: (k, t, p) => mul(tone(p, t * 0.1), clamp(1 - Math.abs(k.x - (0.5 + 0.5 * Math.sin(t * 1.6))) * 6)) },
  { id: 17, name: 'Négy szín', color: 1, noRandom: 1, preview: (k, t, p) => mul(p.color, 0.35 + 0.65 * noise(k.x * 5, k.v * 5, t)) },
];
