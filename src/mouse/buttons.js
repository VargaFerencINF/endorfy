// Az egérgombok feladatai: szerkeszthető művelet <-> négy bájt az egér memóriájában.
import { MEDIA, describeAction } from '../keyboard/keys.js';

export const BUTTON_NAMES = ['Bal gomb', 'Jobb gomb', 'Görgő lenyomva', 'Hátsó oldalgomb', 'Első oldalgomb', 'DPI gomb'];
export const CLICKS = [['Bal kattintás', 1], ['Jobb kattintás', 2], ['Középső kattintás', 4], ['Vissza', 8], ['Előre', 16]];
export const SPECIAL = [['DPI: következő fokozat', 5], ['DPI: feljebb', 3], ['DPI: lejjebb', 4], ['DPI: alapfokozat', 6], ['DPI: célzófokozat, amíg nyomva tartom', 7]];

export function decodeButton([type, sub, a, b]) {
  if (type === 0x80 && sub === 1) return { type: 'click', bit: (a << 8) | b };
  if (type === 0x80 && sub === 2 && !b && a) { const top = 31 - Math.clz32(a); return { type: 'key', mods: a & ~(1 << top), usage: 0xe0 + top }; } // csak módosító: a neve is az legyen
  if (type === 0x80 && sub === 2) return { type: 'key', mods: a, usage: b };
  if (type === 0x80 && sub === 3) return { type: 'raw', code: [0x30, b, a] };
  if (type === 0x90) return { type: 'special', code: sub };
  if (type === 0xff || (type === 0x80 && sub === 0)) return { type: 'off' };
  return { type: 'unknown', bytes: [type, sub, a, b] };
}
export function encodeButton(a) {
  switch (a.type) {
    case 'click': return [0x80, 1, a.bit >> 8, a.bit & 255];
    case 'key': return a.usage >= 0xe0 ? [0x80, 2, a.mods | (1 << (a.usage - 0xe0)), 0] : [0x80, 2, a.mods, a.usage];
    case 'raw': return [0x80, 3, a.code[2], a.code[1]];
    case 'special': return [0x90, a.code, 0, 0];
    case 'off': return [0xff, 0xff, 0xff, 0xff];
    default: return a.bytes;
  }
}
export function describeButton(a, legend) {
  if (a.type === 'click') return CLICKS.find((c) => c[1] === a.bit)?.[0] ?? 'Egérgomb';
  if (a.type === 'special') return SPECIAL.find((s) => s[1] === a.code)?.[0] ?? 'Gyári különleges funkció';
  if (a.type === 'unknown') return 'G HUB-ban készült makró';
  return describeAction(a, [], legend);
}
// Médiakódok közül csak a consumer típusúakat ismeri az egér
export const MOUSE_MEDIA = MEDIA.filter((m) => m[2][0] === 0x30);
