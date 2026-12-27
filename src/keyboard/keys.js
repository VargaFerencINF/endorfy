// Billentyűkódok, feliratok és hozzárendelhető műveletek.
import { SMART, RISKY } from '../extras/extras.js';

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const US = { 0x2d: '-', 0x2e: '=', 0x2f: '[', 0x30: ']', 0x31: '\\', 0x32: '#', 0x33: ';', 0x34: "'", 0x35: '`', 0x36: ',', 0x37: '.', 0x38: '/', 0x64: '\\' };
[...letters].forEach((c, i) => { US[4 + i] = c; });
[...'1234567890'].forEach((c, i) => { US[0x1e + i] = c; });

export const LEGENDS = {
  hu: { name: 'Magyar', map: { ...US, 0x1c: 'Z', 0x1d: 'Y', 0x35: '0', 0x27: 'Ö', 0x2d: 'Ü', 0x2e: 'Ó', 0x2f: 'Ő', 0x30: 'Ú', 0x31: 'Ű', 0x32: 'Ű', 0x33: 'É', 0x34: 'Á', 0x38: '-', 0x64: 'Í' } },
  us: { name: 'Angol (US)', map: US },
  de: { name: 'Német', map: { ...US, 0x1c: 'Z', 0x1d: 'Y', 0x35: '^', 0x2d: 'ß', 0x2e: '´', 0x2f: 'Ü', 0x30: '+', 0x31: '#', 0x32: '#', 0x33: 'Ö', 0x34: 'Ä', 0x38: '-', 0x64: '<' } },
};

// [HID kód, felirat a billentyűn, teljes név]
const NAMED = [
  [0x28, 'Enter'], [0x29, 'Esc'], [0x2a, 'Back', 'Backspace'], [0x2b, 'Tab'], [0x2c, '', 'Szóköz'], [0x39, 'Caps', 'Caps Lock'],
  ...Array.from({ length: 12 }, (_, i) => [0x3a + i, `F${i + 1}`]),
  [0x46, 'PrtSc', 'Print Screen'], [0x47, 'ScrLk', 'Scroll Lock'], [0x48, 'Pause'], [0x49, 'Ins', 'Insert'], [0x4a, 'Home'], [0x4b, 'PgUp', 'Page Up'],
  [0x4c, 'Del', 'Delete'], [0x4d, 'End'], [0x4e, 'PgDn', 'Page Down'], [0x4f, '▶', 'Jobbra nyíl'], [0x50, '◀', 'Balra nyíl'], [0x51, '▼', 'Le nyíl'], [0x52, '▲', 'Fel nyíl'],
  [0x53, 'Num', 'Num Lock'], [0x54, '/', 'Num /'], [0x55, '*', 'Num *'], [0x56, '-', 'Num -'], [0x57, '+', 'Num +'], [0x58, 'Enter', 'Num Enter'],
  ...Array.from({ length: 10 }, (_, i) => [0x59 + i, String((i + 1) % 10), `Num ${(i + 1) % 10}`]), [0x63, '.', 'Num ,'],
  [0x65, 'Menu', 'Menü'],
  ...Array.from({ length: 12 }, (_, i) => [0x68 + i, `F${i + 13}`]),
  [0xe0, 'Ctrl', 'Bal Ctrl'], [0xe1, 'Shift', 'Bal Shift'], [0xe2, 'Alt', 'Bal Alt'], [0xe3, 'Win', 'Bal Windows'],
  [0xe4, 'Ctrl', 'Jobb Ctrl'], [0xe5, 'Shift', 'Jobb Shift'], [0xe6, 'AltGr'], [0xe7, 'Win', 'Jobb Windows'],
];
const named = new Map(NAMED.map(([u, short, long]) => [u, { short, long: long ?? short }]));

export const usageLabel = (u, legend) => named.get(u)?.short ?? LEGENDS[legend].map[u] ?? `#${u}`;
export const usageName = (u, legend) => named.get(u)?.long ?? LEGENDS[legend].map[u] ?? `Kód ${u}`;
export const usageList = (legend) => [
  ...Object.keys(LEGENDS[legend].map).map(Number).filter((u) => u !== 0x32), ...named.keys(),
].map((u) => ({ usage: u, name: usageName(u, legend) }));

export const MODIFIERS = [[0x01, 'Ctrl'], [0x02, 'Shift'], [0x04, 'Alt'], [0x08, 'Win'], [0x40, 'AltGr']];

export const MEDIA = [
  ['Lejátszás / szünet', '⏯', [0x30, 0xcd, 0]], ['Leállítás', '⏹', [0x30, 0xb7, 0]], ['Előző szám', '⏮', [0x30, 0xb6, 0]], ['Következő szám', '⏭', [0x30, 0xb5, 0]],
  ['Hangosabb', 'Hang+', [0x30, 0xe9, 0]], ['Halkabb', 'Hang-', [0x30, 0xea, 0]], ['Némítás', 'Néma', [0x30, 0xe2, 0]],
  ['Médialejátszó', 'Média', [0x30, 0x83, 1]], ['Számológép', 'Szám.', [0x30, 0x92, 1]], ['E-mail', 'Mail', [0x30, 0x8a, 1]], ['Fájlkezelő', 'Fájlok', [0x30, 0x94, 1]],
  ['Böngésző kezdőlap', 'Web', [0x30, 0x23, 2]], ['Böngésző keresés', 'Keres', [0x30, 0x21, 2]], ['Böngésző vissza', 'Vissza', [0x30, 0x24, 2]], ['Böngésző előre', 'Előre', [0x30, 0x25, 2]],
  ['Oldal frissítése', 'Friss', [0x30, 0x27, 2]], ['Könyvjelzők', 'Könyvj.', [0x30, 0x2a, 2]],
  ['Alvó állapot', 'Alvás', [0x40, 2, 0]], ['Ébresztés', 'Ébr.', [0x40, 4, 0]], ['Számítógép kikapcsolása', 'Ki', [0x40, 1, 0]],
];

export const SHORTCUTS = [
  ['Másolás', 0x01, 0x06], ['Kivágás', 0x01, 0x1b], ['Beillesztés', 0x01, 0x19], ['Visszavonás', 0x01, 0x1d], ['Mentés', 0x01, 0x16], ['Mindent kijelöl', 0x01, 0x04],
  ['Keresés', 0x01, 0x09], ['Képernyőrész kivágása', 0x0a, 0x16], ['Asztal', 0x08, 0x07], ['Feladatkezelő', 0x03, 0x29], ['Számítógép zárolása', 0x08, 0x0f], ['Ablakváltás', 0x04, 0x2b],
];

export const MACRO_MODES = [
  ['once', 'Egyszer lefut'], ['count', 'Megadott számú ismétlés'], ['hold', 'Ismétlés, amíg nyomva tartom'], ['holdNow', 'Ismétlés, felengedéskor azonnal megáll'], ['toggle', 'Ismétlés a következő leütésig'],
];
const MACRO_CODE = { once: 0, hold: 1, toggle: 2, holdNow: 3 };

// Művelet -> három bájt a billentyűzetnek
export function encodeAction(a, macros) {
  switch (a.type) {
    case 'key': {
      if (a.usage >= 0xe0) return [0x20, (1 << (a.usage - 0xe0)) | a.mods, 0];
      return [0x20, a.mods, a.usage];
    }
    case 'raw': return a.code;
    case 'off': return [0x20, 0, 0];
    case 'macro': {
      const i = macros.findIndex((m) => m.id === a.macro);
      if (i < 0) return null;
      return a.mode === 'count' ? [0x71, i, Math.max(1, Math.min(255, a.count || 1))] : [0x70, i, MACRO_CODE[a.mode] ?? 0];
    }
    default: return null;
  }
}

const modNames = (mods) => MODIFIERS.filter(([bit]) => mods & bit).map(([, n]) => n);
export function describeAction(a, macros, legend) {
  switch (a.type) {
    case 'key': return [...modNames(a.mods), usageName(a.usage, legend)].join(' + ');
    case 'raw': return MEDIA.find((m) => m[2].join() === a.code.join())?.[0] ?? 'Egyedi kód';
    case 'off': return 'Kikapcsolva';
    case 'smart': return SMART[a.do][0] + (RISKY.includes(a.do) && a.value ? `: ${a.value.slice(0, 60)}` : '');
    case 'macro': return macros.find((m) => m.id === a.macro)?.name ?? 'Törölt makró';
    default: return '';
  }
}
export function shortAction(a, macros, legend) {
  switch (a.type) {
    case 'key': return a.mods ? modNames(a.mods).map((n) => n[0]).join('') + '+' + usageLabel(a.usage, legend) : usageLabel(a.usage, legend) || 'Szóköz';
    case 'raw': return MEDIA.find((m) => m[2].join() === a.code.join())?.[1] ?? '?';
    case 'off': return '✕';
    case 'smart': return SMART[a.do][1];
    case 'macro': return macros.find((m) => m.id === a.macro)?.name.slice(0, 7) ?? '!';
    default: return '';
  }
}

// Gyári hármas -> HID kód (a módosítókat bitmaszkból visszafejtve)
export function codeUsage([type, mods, usage]) {
  if (type !== 0x20) return null;
  if (usage) return usage;
  return mods ? 0xe0 + Math.log2(mods) : null;
}

// Böngészős KeyboardEvent.code -> HID kód
const CODES = { Enter: 0x28, Escape: 0x29, Backspace: 0x2a, Tab: 0x2b, Space: 0x2c, Minus: 0x2d, Equal: 0x2e, BracketLeft: 0x2f, BracketRight: 0x30, Backslash: 0x31, IntlHash: 0x32, Semicolon: 0x33, Quote: 0x34, Backquote: 0x35, Comma: 0x36, Period: 0x37, Slash: 0x38, CapsLock: 0x39, PrintScreen: 0x46, ScrollLock: 0x47, Pause: 0x48, Insert: 0x49, Home: 0x4a, PageUp: 0x4b, Delete: 0x4c, End: 0x4d, PageDown: 0x4e, ArrowRight: 0x4f, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52, NumLock: 0x53, NumpadDivide: 0x54, NumpadMultiply: 0x55, NumpadSubtract: 0x56, NumpadAdd: 0x57, NumpadEnter: 0x58, NumpadDecimal: 0x63, IntlBackslash: 0x64, ContextMenu: 0x65, ControlLeft: 0xe0, ShiftLeft: 0xe1, AltLeft: 0xe2, MetaLeft: 0xe3, ControlRight: 0xe4, ShiftRight: 0xe5, AltRight: 0xe6, MetaRight: 0xe7 };
[...letters].forEach((c, i) => { CODES[`Key${c}`] = 4 + i; });
for (let i = 0; i < 10; i++) { CODES[`Digit${(i + 1) % 10}`] = 0x1e + i; CODES[`Numpad${(i + 1) % 10}`] = 0x59 + i; }
for (let i = 0; i < 12; i++) { CODES[`F${i + 1}`] = 0x3a + i; CODES[`F${i + 13}`] = 0x68 + i; }
export const eventUsage = (e) => CODES[e.code] ?? null;

// A nyitva maradt lenyomásokat a végén felengedi, hogy egy makró után ne ragadjon be billentyű.
export function releaseHeld(events) {
  const held = new Set();
  for (const e of events) { if (e.down) held.add(e.usage); else held.delete(e.usage); }
  return [...events, ...[...held].map((usage) => ({ down: false, usage, delay: 10 }))];
}

// Szöveg -> leütések. Az érték: [módosító HID kód vagy 0, billentyű]
const SH = 0xe1, GR = 0xe6;
function charTable(legend) {
  const t = { ' ': [0, 0x2c], '\n': [0, 0x28], '\t': [0, 0x2b] };
  for (const [u, c] of Object.entries(LEGENDS[legend].map)) {
    if (Number(u) === 0x32) continue;
    const low = c.toLowerCase();
    t[low] ??= [0, Number(u)];
    if (low !== c.toUpperCase()) t[c.toUpperCase()] ??= [SH, Number(u)];
  }
  const put = (mod, chars, usages) => [...chars].forEach((c, i) => { t[c] = [mod, usages[i]]; });
  const digits = Array.from({ length: 10 }, (_, i) => 0x1e + i);
  if (legend === 'hu') {
    put(SH, '\'"+!%/=()', digits);
    put(SH, '§?:_', [0x35, 0x36, 0x37, 0x38]);
    put(GR, '\\|€[]$ß<>#&@{};*', [0x14, 0x1a, 0x18, 0x09, 0x0a, 0x33, 0x34, 0x64, 0x1d, 0x1b, 0x06, 0x19, 0x05, 0x11, 0x36, 0x38]);
  } else if (legend === 'us') {
    put(SH, '!@#$%^&*()', digits);
    put(SH, '_+{}|:"~<>?', [0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38]);
    t['\\'] = [0, 0x31];
    delete t['#'];
    t['#'] = [SH, 0x20];
  } else {
    delete t['^']; delete t['´']; // ezek a német kiosztáson ékezetváró billentyűk
    put(SH, '!"§$%&/()=', digits);
    put(SH, '?;:_\'*>', [0x2d, 0x36, 0x37, 0x38, 0x31, 0x30, 0x64]);
    put(GR, '{[]}\\@€|~', [0x24, 0x25, 0x26, 0x27, 0x2d, 0x14, 0x08, 0x64, 0x30]);
  }
  return t;
}
export function textToEvents(text, legend, delay = 12) {
  const table = charTable(legend), events = [], missing = new Set();
  for (const c of text) {
    const hit = table[c];
    if (!hit) { missing.add(c); continue; }
    const [mod, usage] = hit;
    if (mod) events.push({ down: true, usage: mod, delay });
    events.push({ down: true, usage, delay }, { down: false, usage, delay });
    if (mod) events.push({ down: false, usage: mod, delay });
  }
  return { events, missing: [...missing] };
}

// USB termékazonosító -> modell és kiosztás
const P = (model, layout, ids) => ids.map((id) => [id, { model, layout }]);
export const PRODUCTS = new Map([
  ...P('omnis', 'ansi', [0x12, 0x14, 0x1a, 0x26, 0x2b]), ...P('omnis', 'iso', [0x17, 0x1d, 0x20, 0x23, 0x28, 0x2d]),
  ...P('tkl', 'ansi', [0x41, 0x45, 0x48, 0x54, 0x59]), ...P('tkl', 'iso', [0x42, 0x4b, 0x4e, 0x51, 0x56, 0x5b]),
  ...P('thock', 'ansi', [0x76, 0x8d]), ...P('thock', 'iso', [0x79, 0x7b, 0x93, 0x9b, 0xa2]),
  ...P('c60', 'ansi', [0x33]), ...P('t75', 'ansi', [0x38, 0x8c]), ...P('t75', 'iso', [0x95, 0x9a, 0xa1]),
]);
