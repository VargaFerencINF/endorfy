import test from 'node:test';
import assert from 'node:assert/strict';
import { Keyboard, buildPacket, encodeMacros, CMD, CFG } from '../src/protocol.js';
import { encodeAction, textToEvents, releaseHeld, PRODUCTS } from '../src/keys.js';
import { MODELS, FACTORY_CODES } from '../src/models.js';
import { cleanProfile, newProfile } from '../src/store.js';
import { LIVE_EFFECTS, HARDWARE_MODES, palette, ramp, compileFormula } from '../src/effects.js';
import { FakeDevice } from './fake.js';

const open = async (o) => { const d = new FakeDevice(o); const k = new Keyboard(d, { timeout: 100 }); await k.open(); return [k, d]; };

test('csomag: fejléc, ellenőrző összeg', () => {
  const p = buildPacket(6, 0x141, [1, 2, 3]);
  assert.equal(p.length, 63);
  assert.deepEqual([...p.subarray(0, 10)], [6 + 3 + 0x41 + 1 + 6, 0, 6, 3, 0x41, 1, 0, 1, 2, 3]);
});
test('csatlakozás csak olvas', async () => {
  const [k, d] = await open();
  assert.equal(k.mapSize, 126);
  assert.equal(k.macroCapacity, 0x800);
  assert.deepEqual(k.factoryMap, d.factory);
  assert.ok(d.log.every((l) => [CMD.CAPS, CMD.READ_CONFIG, CMD.READ_KEYMAP, CMD.READ_LEDMAP].includes(l.cmd)));
});
test('fénybeállítás csak a saját bájtjait írja, a megfelelő profilba', async () => {
  const d = new FakeDevice(); d.config[0] = 1; d.config.fill(0x77, 0x41, 0x81);
  const k = new Keyboard(d); await k.open();
  const before = d.config.slice();
  await k.setLighting({ mode: 6, brightness: 3, speed: 2, direction: 1, random: false, color: [9, 8, 7] });
  assert.deepEqual([...d.config.subarray(0x41, 0x49)], [6, 3, 2, 1, 0, 9, 8, 7]);
  assert.deepEqual(d.config.subarray(0x49), before.subarray(0x49));
  assert.deepEqual(d.config.subarray(0, 0x41), before.subarray(0, 0x41));
  assert.equal(d.writable, false);
});
test('rendszerbeállítás bájthelyei egyeznek a gyári programéval', async () => {
  const [k, d] = await open();
  await k.patchConfig([[CFG.WASD_SWAP, [1]], [CFG.WIN_LOCK, [1]], [CFG.POLLING, [3]]]);
  assert.deepEqual([...d.config.subarray(0x13, 0x17)], [1, 1, 1, 3]);
});
test('kiosztás: csak a kért hely változik', async () => {
  const [k, d] = await open();
  await k.writeKeymap(new Map([[63, [0x20, 0, 0x29]]]));
  const diff = [...d.keymap].flatMap((v, i) => (v === d.factory[i] ? [] : [i]));
  assert.deepEqual(diff, [63 * 3 + 2]);
});
test('színek mentése és élő kép', async () => {
  const [k, d] = await open();
  const c = new Uint8Array(378).map((_, i) => i % 251);
  await k.saveColors(c);
  assert.deepEqual(d.colors.subarray(0, 378), c);
  assert.equal(d.config[1], 0x14);
  await k.sendFrame(c);
  assert.deepEqual(d.live, c);
  d.log.length = 0; c[200] = 1; await k.sendFrame(c);
  assert.equal(d.log.length, 1);
  await k.endLive(); assert.equal(d.live, null);
});
test('írási hiba után is lezárja a tranzakciót', async () => {
  const [k, d] = await open();
  const send = d.sendReport.bind(d);
  d.sendReport = async (id, p) => (p[2] === CMD.WRITE_CONFIG ? undefined : send(id, p));
  await assert.rejects(k.patchConfig([[0, [1]]]), /nem válaszolt/);
  assert.equal(d.writable, false);
});
test('makrók bájtformátuma', () => {
  const b = encodeMacros([{ events: [{ down: true, usage: 0xe1, delay: 300 }, { down: true, usage: 4, delay: 5 }] }, { events: [{ down: false, usage: 4, delay: 0 }] }]);
  assert.deepEqual([...b], [0xaa, 0x55, 40, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 0, 32, 0, 2, 0, 0, 0, 44, 1, 0x89, 2, 5, 0, 0x8a, 4, 1, 0, 0, 0, 0, 0, 0x0a, 4]);
});
test('műveletek kódolása', () => {
  const m = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(encodeAction({ type: 'key', usage: 6, mods: 1 }, m), [0x20, 1, 6]);
  assert.deepEqual(encodeAction({ type: 'key', usage: 0xe3, mods: 0 }, m), [0x20, 8, 0]);
  assert.deepEqual(encodeAction({ type: 'macro', macro: 'b', mode: 'count', count: 7 }, m), [0x71, 1, 7]);
  assert.deepEqual(encodeAction({ type: 'macro', macro: 'b', mode: 'hold' }, m), [0x70, 1, 1]);
  assert.equal(encodeAction({ type: 'macro', macro: 'x' }, m), null);
});
test('szöveg magyar kiosztással', () => {
  const { events, missing } = textToEvents('Őz@漢', 'hu');
  assert.deepEqual(events.map((e) => [e.down, e.usage]), [[true, 0xe1], [true, 0x2f], [false, 0x2f], [false, 0xe1], [true, 0x1c], [false, 0x1c], [true, 0xe6], [true, 0x19], [false, 0x19], [false, 0xe6]]);
  assert.deepEqual(missing, ['漢']);
  for (const c of 'abcxyz0123456789 ,.-?:_!"+%/=()') assert.equal(textToEvents(c, 'hu').missing.length, 0, c);
  assert.deepEqual(textToEvents('#', 'us').events[1].usage, 0x20);
});
test('beragadt billentyűt felenged', () => {
  assert.deepEqual(releaseHeld([{ down: true, usage: 4, delay: 1 }]).at(-1), { down: false, usage: 4, delay: 10 });
});
test('minden ismert termékhez van rajz, és minden billentyű megtalálható a gyári táblában', () => {
  assert.equal(PRODUCTS.size, 35);
  for (const { model, layout } of PRODUCTS.values()) assert.ok(MODELS[model][layout]);
  for (const m of Object.values(MODELS)) for (const l of [m.ansi, m.iso].filter(Boolean)) for (const [id] of l.keys) assert.ok(FACTORY_CODES[id][1] || FACTORY_CODES[id][2], String(id));
});
test('import: hibás és veszélyes adat kiszűrve', () => {
  const p = cleanProfile({ name: 'x', keymap: { 5: { type: 'raw', code: [0xaa, 1, 1] }, 6: { type: 'off' }, evil: { type: 'off' } }, live: { effect: 'code', code: 'alert(1)', stops: ['nem'] }, macros: [{ events: [{ usage: 999 }] }] });
  assert.deepEqual(p.keymap, { 6: { type: 'off' } });
  assert.equal(p.live.trusted, false);
  assert.equal(p.macros[0].events.length, 0);
  assert.throws(() => cleanProfile(null));
});
test('minden effekt érvényes színt ad', () => {
  const l = newProfile('').live, pal = palette(l.stops), set = { ...l, pal, ramp: ramp(l.stops), count: 3, code: compileFormula(l.code, pal) };
  const input = { hits: [{ x: 0.5, v: 0.1, at: 0, tone: 0.3 }], bands: new Array(16).fill(0.5), screen: null, now: 1 };
  for (const t of [0, 0.37, 5.1, 912.4]) for (const x of [0, 0.5, 1]) for (const y of [0, 1]) {
    const k = { id: 40, x, y, v: y * 0.3, aspect: 0.3 };
    for (const [n, fx] of Object.entries(LIVE_EFFECTS)) { const c = fx.fn(k, t, set, input); assert.ok(c.length === 3 && c.every((v) => Number.isFinite(v) && v >= -0.01 && v <= 256), `${n} ${c}`); }
    for (const random of [true, false]) for (const m of HARDWARE_MODES) { const c = m.preview(k, t, { color: [255, 10, 0], random, sign: 1 }); assert.ok(c.every((v) => Number.isFinite(v) && v >= -0.01 && v <= 256), m.name); }
  }
});
