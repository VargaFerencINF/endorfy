// Windows-hívások. Leütést nem naplóz: csak azt kérdezi le, melyik billentyű van éppen lenyomva.
const api = require('./win32.node');
if (typeof api.typeUnits !== 'function') throw new Error('A Windows-modul hiányos.');

// HID kód -> letapogatási kód a feliratos billentyűkhöz. A virtuális kódjuk a kiosztástól függ, ezért fordítani kell.
const SCAN = { 0x2d: 0x0c, 0x2e: 0x0d, 0x2f: 0x1a, 0x30: 0x1b, 0x31: 0x2b, 0x33: 0x27, 0x34: 0x28, 0x35: 0x29, 0x36: 0x33, 0x37: 0x34, 0x38: 0x35, 0x64: 0x56 };
[0x1e, 0x30, 0x2e, 0x20, 0x12, 0x21, 0x22, 0x23, 0x17, 0x24, 0x25, 0x26, 0x32, 0x31, 0x18, 0x19, 0x10, 0x13, 0x1f, 0x14, 0x16, 0x2f, 0x11, 0x2d, 0x15, 0x2c].forEach((sc, i) => { SCAN[4 + i] = sc; });
for (let i = 0; i < 10; i++) SCAN[0x1e + i] = 2 + i;
// A többi virtuális kódja mindig ugyanaz.
const FIXED = { 0x28: 0x0d, 0x29: 0x1b, 0x2a: 0x08, 0x2b: 0x09, 0x2c: 0x20, 0x39: 0x14, 0x46: 0x2c, 0x47: 0x91, 0x48: 0x13, 0x49: 0x2d, 0x4a: 0x24, 0x4b: 0x21, 0x4c: 0x2e, 0x4d: 0x23, 0x4e: 0x22, 0x4f: 0x27, 0x50: 0x25, 0x51: 0x28, 0x52: 0x26, 0x53: 0x90, 0x54: 0x6f, 0x55: 0x6a, 0x56: 0x6d, 0x57: 0x6b, 0x63: 0x6e, 0x65: 0x5d, 0xe0: 0xa2, 0xe1: 0xa0, 0xe2: 0xa4, 0xe3: 0x5b, 0xe4: 0xa3, 0xe5: 0xa1, 0xe6: 0xa5, 0xe7: 0x5c };
for (let i = 0; i < 12; i++) FIXED[0x3a + i] = 0x70 + i;
for (let i = 0; i < 10; i++) FIXED[0x59 + i] = 0x60 + ((i + 1) % 10);

let table = null, tableLayout = null;
function keyTable() {
  const layout = api.layout();
  if (!table || layout !== tableLayout) {
    tableLayout = layout;
    table = Object.entries(FIXED).map(([u, vk]) => [Number(u), vk]);
    for (const [u, sc] of Object.entries(SCAN)) {
      const vk = api.scanToKey(sc);
      if (vk) table.push([Number(u), vk]);
    }
  }
  return table;
}

let held = new Set(), polls = 0;
function pollKeys() {
  if (polls++ % 60 === 0) keyTable();
  const down = [], up = [];
  for (const [usage, vk] of table) {
    const now = api.isDown(vk);
    if (now === held.has(usage)) continue;
    if (now) { held.add(usage); down.push(usage); } else { held.delete(usage); up.push(usage); }
  }
  return down.length || up.length ? { down, up } : null;
}

// Bal és jobb egérgomb lenyomásának pillanata
let buttons = [false, false];
function pollMouse() {
  const now = [1, 2].map((vk) => api.isDown(vk)), pressed = ['left', 'right'].filter((_, i) => now[i] && !buttons[i]);
  buttons = now;
  return pressed;
}
const foregroundApp = () => api.frontName().toLowerCase() || null;
const processes = () => api.processes().split('\n').filter(Boolean);

async function typeText(text, stop = () => false) {
  // Megvárja, amíg a kiváltó billentyű módosítói felengednek, különben Ctrl+betű lenne belőle.
  for (let i = 0; i < 40 && [0x10, 0x11, 0x12, 0x5b, 0x5c].some(api.isDown); i++) await new Promise((r) => setTimeout(r, 25));
  const clean = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < clean.length; i += 20) {
    if (stop()) throw new Error('Védett játék indult, ezért abbahagytam a beírást.');
    if (!api.typeUnits(clean.slice(i, i + 20))) throw new Error('A Windows nem engedte beírni a szöveget ebbe az ablakba.');
    await new Promise((r) => setTimeout(r, 8));
  }
}

const audio = {
  start: (id) => api.audioStart(id ?? ''), stop: () => api.audioStop(),
  read: () => ({ samples: new Float32Array(api.audioRead()), rate: api.audioRate(), state: api.audioStatus(), fault: api.audioFault().toString(16) }),
  outputs: () => api.audioOutputs().split('\n').filter(Boolean).map((line) => { const [id, main, peak, name] = line.split('\t'); return { id, main: main === '1', peak: Number(peak) / 1000, name }; }),
};

const screen = () => { const [state, window, full] = api.screenState().split('\t').map(Number); return { state, window, full: !!full }; };
module.exports = { screen, iconic: (w) => !!api.windowIconic(w), raise: (w) => { api.windowRaise(w); }, mic: (want) => api.micMute(want), audio, pollMouse, processes, pollKeys, foregroundApp, typeText, capsLock: api.capsLock, resetKeys: () => { held = new Set(); polls = 0; } };
