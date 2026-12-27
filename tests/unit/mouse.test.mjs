import test from 'node:test';
import assert from 'node:assert/strict';
import { GamingMouse, crc16, decodeDpi, effectParams, memory } from '../../src/mouse/protocol.js';
import { decodeButton, encodeButton } from '../../src/mouse/buttons.js';
import { mouseZones } from '../../src/mouse/lights.js';
import { FakeMouse } from '../helpers/fake-mouse.js';
const open = async (o) => { const d = new FakeMouse(o), m = new GamingMouse(d, { timeout: 60 }); await m.open(); return [m, d]; };

test('CRC-CCITT ismert értéke', () => assert.equal(crc16(new TextEncoder().encode('123456789'), 9), 0x29b1));
test('csatlakozás csak olvas, és kiolvassa a beállításokat', async () => {
  for (const size of [255, 256]) {
    const [m, d] = await open({ size });
    assert.equal(d.writes, 0); assert.equal(d.control, 0);
    assert.deepEqual(m.dpiRange, { min: 200, max: 8000, step: 50 }); assert.deepEqual(m.rates, [1, 2, 4, 8]);
    assert.deepEqual(memory.levels(m.profile), [400, 800, 1600, 3200]); assert.equal(await m.currentDpi(), 800);
    assert.deepEqual(decodeButton(memory.button(m.profile, 5)), { type: 'special', code: 5 });
  }
});
test('mentés: csak a kért bájtok változnak, érvényes ellenőrző összeggel', async () => {
  const [m, d] = await open(), before = d.sectors.get(1).slice(), p = m.profile.slice();
  memory.setLevels(p, [600, 1200], 1, 0); memory.setButton(p, 3, encodeButton({ type: 'key', mods: 1, usage: 6 }));
  await m.saveProfile(p);
  const after = d.sectors.get(1), diff = [...after].flatMap((v, i) => (v === before[i] ? [] : [i]));
  assert.ok(diff.every((i) => (i >= 1 && i < 13) || (i >= 44 && i < 48) || i >= 253), String(diff));
  assert.equal(crc16(after, 253), (after[253] << 8) | after[254]); assert.deepEqual(memory.levels(m.profile), [600, 1200]); assert.equal(d.writes, 1);
});
test('üres memória és G HUB-mód: a gyári alapból indul, és saját memóriára vált', async () => {
  const [m, d] = await open({ empty: true, hostMode: true });
  assert.deepEqual(memory.levels(m.profile), [400, 800, 1600, 3200]); assert.equal(d.mode, 2);
  await m.saveProfile(m.profile.slice());
  assert.equal(d.mode, 1); assert.deepEqual([...d.sectors.get(0).subarray(0, 4)], [0, 1, 1, 0]); assert.equal(m.used, true);
});
test('bal kattintás nélkül nem ment', async () => {
  const [m, d] = await open(), p = m.profile.slice(); memory.setButton(p, 0, encodeButton({ type: 'off' }));
  await assert.rejects(m.saveProfile(p), /bal és egy jobb/); assert.equal(d.writes, 0);
});
test('sérült írást észrevesz', async () => {
  const [m, d] = await open(), set = d.sectors.set.bind(d.sectors); d.sectors.set = (k, v) => { v[9] ^= 1; return set(k, v); };
  await assert.rejects(m.saveProfile(m.profile.slice()), /visszaolvasva eltér/); assert.equal(d.mode, 2); assert.ok(d.clicks, 'a gombok ilyenkor is működnek');
});
test('zónák és effektek', async () => {
  const [m, d] = await open(); await m.setZones([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
  assert.deepEqual(d.shown, { 1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9] });
  await m.setEffect({ mode: 'wave', period: 0x1234, brightness: 50, right: false }); assert.deepEqual(d.effect.slice(8, 13), [0x34, 6, 50, 0x12, 1]);
  assert.deepEqual([...effectParams({ mode: 'static', color: [9, 8, 7] })].slice(0, 13), [0, 1, 9, 8, 7, 2, 0, 0, 0, 0, 0, 0, 1]);
  await m.releaseLights(); assert.equal(d.control, 0);
});
test('válasz nélkül hibát ad, nem akad el', async () => { const [m, d] = await open(); d.sendReport = async () => {}; await assert.rejects(m.currentDpi(), /nem válaszolt/); });
test('gombok oda-vissza', () => {
  for (const a of [{ type: 'click', bit: 16 }, { type: 'key', mods: 2, usage: 9 }, { type: 'raw', code: [0x30, 0x83, 1] }, { type: 'special', code: 7 }, { type: 'off' }, { type: 'unknown', bytes: [0, 3, 0, 9] }]) assert.deepEqual(decodeButton(encodeButton(a)), a);
  assert.deepEqual(decodeDpi(Uint8Array.of(0, 0, 200, 0xe0, 50, 31, 64, 0, 0)), { min: 200, max: 8000, step: 50 });
});
test('közös fény: a billentyűzet harmadait követi', () => {
  const keys = Array.from({ length: 30 }, (_, i) => ({ id: i, x: i / 29 })), z = mouseZones(new Map(keys.map((k) => [k.id, k.x < 0.33 ? [255, 0, 0] : k.x > 0.67 ? [0, 0, 255] : [0, 0, 0]])), keys);
  assert.ok(z[0][0] > 240 && z[0][2] < 10); assert.deepEqual(z[1], [0, 0, 0]); assert.ok(z[2][2] > 240);
});

test('elveszett válasz írás közben: nem csúszik el a memória, a gombok végig működnek', async () => {
  for (const which of [6, 7, 8]) for (const nth of [1, 9]) {
    const [m, d] = await open(), p = m.profile.slice(); let n = 0; m.timeout = 15;
    d.dropReply = (f, fn) => f === 9 && fn === which && ++n === nth;
    memory.setLevels(p, [600, 1200], 1, 0); await m.saveProfile(p);
    assert.ok(d.clicks, `${which}/${nth}`); assert.deepEqual(memory.levels(m.profile), [600, 1200]);
  }
});
test('sérült gombkiosztást felismeri, és a gyári visszaállítás megjavítja', async () => {
  for (const spoil of [(b) => { b[40] ^= 5; }, (b) => { b.copyWithin(48, 32, 200); }, (b) => { b.set([0xff, 0xff, 0xff, 0xff], 32); const c = crc16(b, 253); b[253] = c >> 8; b[254] = c & 255; }]) for (const rom of [true, false]) {
    const d = new FakeMouse(); spoil(d.sectors.get(1)); if (!rom) d.sectors.delete(0x0101);
    assert.equal(d.clicks, false);
    const m = new GamingMouse(d, { timeout: 60 }); await m.open(); assert.equal(m.damaged, true); assert.equal(d.writes, 0);
    await m.factoryReset(); assert.ok(d.clicks); assert.equal(m.damaged, false); assert.deepEqual(memory.levels(m.profile), [400, 800, 1600]);
  }
});
test('G HUB után elnémított egér: visszakapcsolja a gombokat, a jó memóriához nem nyúl', async () => {
  const d = new FakeMouse(); d.hubLeft(); assert.equal(d.clicks, false);
  const m = new GamingMouse(d, { timeout: 60 }); await m.open(); assert.deepEqual(await m.heal(), ['gombok', 'mód']);
  assert.ok(d.clicks); assert.equal(d.spying, false); assert.equal(d.mode, 1); assert.equal(d.writes, 0); assert.deepEqual(await m.heal(), []);
});
test('G HUB után hibás memória, hibás tartalomjegyzék vagy üres egér: működő kiosztást ír', async () => {
  const seal = (b) => { const c = crc16(b, 253); b[253] = c >> 8; b[254] = c & 255; };
  const spoils = { gombok: (d) => { const b = d.sectors.get(1); b.set([0xff, 0xff, 0xff, 0xff], 32); seal(b); }, elcsúszott: (d) => d.sectors.get(1).copyWithin(48, 32, 200), könyvtár: (d) => d.sectors.get(0).fill(0), tiltott: (d) => { const b = d.sectors.get(0); b[2] = 0; seal(b); }, dpi: (d) => { const b = d.sectors.get(1); b.fill(0, 3, 13); seal(b); }, üres: (d) => { d.sectors.get(0).fill(0xff); d.sectors.get(1).fill(0xff); } };
  for (const [name, spoil] of Object.entries(spoils)) for (const hub of [true, false]) {
    const d = new FakeMouse(); spoil(d); if (hub) d.hubLeft();
    const m = new GamingMouse(d, { timeout: 60 }); await m.open(); assert.ok((await m.heal()).includes('memória'), name);
    assert.ok(d.clicks, `${name}/${hub}`); assert.equal(d.mode, 1); assert.deepEqual(d.mapping, [1, 2, 3, 4, 5, 6]); assert.ok(memory.levels(m.profile).length);
  }
});

test('a DPI gomb jelzését akkor is észreveszi, ha épp nem vár választ', async () => {
  const [m, d] = await open(); let got = null; m.onLevel = (i) => { got = i; }; d.pressDpi(2); await new Promise((r) => setTimeout(r, 5)); assert.equal(got, 2); assert.equal(await m.currentDpi(), 1600);
});

test('mentés és vészleállítás egyszerre: bárhol érje, a gombok a végén gyáriak és működnek', async () => {
  await Promise.all(Array.from({ length: 60 }, async (_, i) => {
    const [m, d] = await open(), p = m.profile.slice(); memory.setLevels(p, [600, 1200], 1, 0);
    const a = m.saveProfile(p).catch(() => {}); await new Promise((r) => setTimeout(r, i)); m.stopped = true; await Promise.all([a, m.factoryReset()]);
    assert.ok(d.clicks, String(i)); assert.equal(d.mode, 1); assert.deepEqual(memory.levels(m.profile), [400, 800, 1600]);
    await m.setZones([[1, 1, 1], [1, 1, 1], [1, 1, 1]]); assert.equal(d.control, 0, 'nem veszi vissza a fényt');
  }));
});
test('fényküldés és bezárás nem ékelődik az írásba', async () => {
  const [m, d] = await open(), p = m.profile.slice(); memory.setLevels(p, [700], 0, 0); d.log = [];
  const z = m.setZones([[9, 9, 9], [9, 9, 9], [9, 9, 9]]), w = m.saveProfile(p), z2 = m.setZones([[8, 8, 8], [8, 8, 8], [8, 8, 8]]); await m.close(); await Promise.all([z, w, z2]);
  const log = d.log.map((x) => x.join('/')), from = log.indexOf('9/6'), to = log.lastIndexOf('9/8'); assert.ok(from > 0 && log.slice(from, to).every((x) => x.startsWith('9/'))); assert.equal(d.opened, false); assert.ok(d.clicks); assert.deepEqual(memory.levels(m.profile), [700]);
});

test('elakadó USB-küldés: az egér fénye és mentése is végigmegy', async () => {
  const [m, d] = await open(), send = d.sendReport; let n = 0; d.sendReport = function (...a) { if (++n % 23 === 0) throw new Error('Failed to write the report.'); return send.apply(d, a); };
  for (let i = 0; i < 30; i++) await m.setZones([[i, 1, 1], [1, 1, 1], [1, 1, 1]]);
  const p = m.profile.slice(); memory.setLevels(p, [900], 0, 0); await m.saveProfile(p); assert.ok(d.clicks); assert.deepEqual(memory.levels(m.profile), [900]);
});

test('ha az egér visszaveszi a fényét, a program észreveszi, és újra átveszi', async () => {
  const [m, d] = await open(), z = (v) => m.setZones([[v, v, v], [v, v, v], [v, v, v]]); await z(5); assert.equal(await m.checkLights(), false); assert.equal(d.shown[1][0], 5);
  d.control = 0; await z(9); assert.equal(d.shown[1][0], 5, 'elfogadja, de nem mutatja'); assert.equal(await m.checkLights(), true); await z(9); assert.equal(d.shown[1][0], 9); assert.equal(d.control, 3);
  d.control = 0; d.pressDpi(2); await new Promise((r) => setTimeout(r, 5)); await z(7); assert.equal(d.shown[1][0], 7);
});
test('egy USB-akadás olvasás közben nem törölheti az egér beállításait', async () => {
  for (const stall of [70, 90, 110]) for (const at of [2, 9, 14, 20, 30]) {
    const d = new FakeMouse(), mine = d.sectors.get(1).slice(); mine.set([0x20, 3], 3); mine.set([0xff, 0xff, 0xff, 0xff], 44); const c = crc16(mine, d.size - 2); mine[d.size - 2] = c >> 8; mine[d.size - 1] = c & 255; d.sectors.set(1, mine);
    let n = 0, queue = Promise.resolve(); const fire = d.dispatchEvent.bind(d); // a válaszok sorban, de egyszer megakadva érkeznek
    d.dispatchEvent = (e) => { const wait = ++n === at ? stall : 0; queue = queue.then(() => new Promise((r) => { setTimeout(() => { fire(e); r(); }, wait); })); return true; };
    const m = new GamingMouse(d, { timeout: 60 }); try { await m.open(); await m.heal(); } catch { /* újracsatlakozhat, csak ne írjon */ }
    await new Promise((r) => { setTimeout(r, 20); }); assert.equal(d.writes, 0, `${stall} ms, ${at}. válasz`); assert.deepEqual([...d.sectors.get(1)], [...mine]);
  }
});
test('ha a tartalomjegyzék írása bukik el, a gombok akkor is működnek, és a következő mentés rendbe teszi', async () => {
  const d = new FakeMouse(), m = new GamingMouse(d, { timeout: 60 }); await m.open(); const run = d.process.bind(d); let bad = true;
  d.sectors.get(0)[2] = 0; d.process = (f, fn, p, o) => { const s = d.pending?.sector, r = run(f, fn, p, o); if (bad && f === 9 && fn === 8 && s === 0) d.sectors.get(0)[5] ^= 0x55; return r; };
  await assert.rejects(m.factoryReset()); assert.ok(d.clicks); assert.equal(m.onboard, false); bad = false; await m.factoryReset(); assert.equal(d.mode, 1); assert.ok(d.clicks && m.onboard);
});
test('sikertelen mentés után a következő visszakapcsolja az egér saját módját; az ép tartalomjegyzékhez nem nyúl', async () => {
  const d = new FakeMouse(), m = new GamingMouse(d, { timeout: 60 }); await m.open(); const run = d.process.bind(d); let bad = true;
  d.process = (f, fn, p, o) => { const r = run(f, fn, p, o); if (bad && f === 9 && fn === 8) d.sectors.get(1)[40] ^= 0x55; return r; };
  const p = m.profile.slice(); memory.setLevels(p, [400, 800, 1600], 1, 0); await assert.rejects(m.saveProfile(p)); assert.equal(d.mode, 2); assert.ok(d.clicks);
  bad = false; await m.saveProfile(p); assert.equal(d.mode, 1); assert.ok(d.clicks); assert.deepEqual(memory.levels(m.profile), [400, 800, 1600]);
  const before = d.writes; await m.factoryReset(); assert.equal(d.writes - before, 1);
});
test('a javítás előtt megőrzi az egér régi tartalmát', async () => {
  const d = new FakeMouse(); d.sectors.get(1)[33] ^= 1; const old = [...d.sectors.get(1)], m = new GamingMouse(d, { timeout: 60 }); let raw = null; m.onRepair = (r) => { raw = r; }; await m.open(); await m.heal(); assert.deepEqual(raw.profile, old); assert.ok(d.clicks);
});
test('csak módosítóból álló egérgomb a saját nevén olvasható vissza', () => {
  for (let i = 0; i < 8; i++) { const a = { type: 'key', usage: 0xe0 + i, mods: 0 }; assert.deepEqual(decodeButton(encodeButton(a)), a); }
  const two = { type: 'key', usage: 0xe1, mods: 1 }; assert.deepEqual(encodeButton(decodeButton(encodeButton(two))), encodeButton(two));
});
