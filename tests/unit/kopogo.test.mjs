import test from 'node:test';
import assert from 'node:assert/strict';
import { Keyboard, buildPacket, encodeMacros, CMD, CFG } from '../../src/keyboard/protocol.js';
import { encodeAction, textToEvents, releaseHeld, PRODUCTS } from '../../src/keyboard/keys.js';
import { MODELS, FACTORY_CODES } from '../../src/keyboard/models.js';
import { cleanProfile, newProfile } from '../../src/app/store.js';
import { LIVE_EFFECTS, HARDWARE_MODES, palette, ramp, compileFormula } from '../../src/lights/effects.js';
import { assignSlots, slotCode, slotKeys, isNight, SLOT_COUNT } from '../../src/extras/extras.js';
import { startGame } from '../../src/extras/games.js';
import { MOODS } from '../../src/lights/effects.js';
import { BOOM_LENGTH, FIRE_AT, HIT_AT } from '../../src/lights/animations.js';
import { MusicAnalyser, spectrum } from '../../src/lights/music.js';
import { isMine } from '../../src/lights/battle.js';
import { cleanReleases, newer } from '../../src/app/updates.js';
import { FakeDevice } from '../helpers/fake.js';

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
  const input = { last: new Map([[40, 0.5]]), heat: new Map([[40, 0.7]]), hits: [{ x: 0.5, v: 0.1, at: 0, tone: 0.3 }], bands: new Array(16).fill(0.5), music: { beat: 1, count: 3, level: 0.5 }, screen: null, now: 1 };
  for (const t of [0, 0.37, 5.1, 912.4]) for (const x of [0, 0.5, 1]) for (const y of [0, 1]) {
    const k = { id: 40, fromBottom: 2, x, y, v: y * 0.3, aspect: 0.3 };
    for (const [n, fx] of Object.entries(LIVE_EFFECTS)) { const c = fx.fn(k, t, set, input); assert.ok(c.length === 3 && c.every((v) => Number.isFinite(v) && v >= -0.01 && v <= 256), `${n} ${c}`); }
    for (const random of [true, false]) for (const m of HARDWARE_MODES) { const c = m.preview(k, t, { color: [255, 10, 0], random, sign: 1 }); assert.ok(c.every((v) => Number.isFinite(v) && v >= -0.01 && v <= 256), m.name); }
  }
});

test('okos billentyűk jelzése: egyedi, állandó, és a túl sok hibát ad', () => {
  const smart = { type: 'smart', do: 'next' }, prof = (...ids) => ({ keymap: Object.fromEntries(ids.map((i) => [i, smart])) });
  const first = assignSlots([prof(5, 6), prof(6, 7)], {}, 'f13');
  assert.deepEqual(first, { 5: 0, 6: 1, 7: 2 });
  assert.deepEqual(assignSlots([prof(6, 9)], first, 'f13'), { 6: 1, 9: 0 });
  assert.throws(() => assignSlots([prof(...Array.from({ length: 37 }, (_, i) => i))], {}, 'f13'));
  assert.deepEqual([slotCode(0, 'f13'), slotKeys(0, 'f13')], [[0x20, 0, 0x68], 'F13']);
  assert.deepEqual([slotCode(25, 'f13'), slotKeys(25, 'f13')], [[0x20, 5, 0x69], 'Control+Alt+F14']);
  assert.deepEqual([slotCode(12, 'combo'), slotKeys(12, 'combo')], [[0x20, 7, 0x1e], 'Control+Alt+Shift+1']);
  assert.equal(slotKeys(21, 'combo'), 'Control+Alt+Shift+0');
  for (const sig of ['f13', 'combo']) assert.equal(new Set(Array.from({ length: SLOT_COUNT[sig] }, (_, i) => slotKeys(i, sig))).size, SLOT_COUNT[sig]);
});
test('importált okos billentyű nem indíthat semmit engedély nélkül', () => {
  const p = cleanProfile({ keymap: { 5: { type: 'smart', do: 'open', value: 'C:\\x.exe', trusted: true }, 6: { type: 'smart', do: 'format' } } });
  assert.equal(p.keymap[5].trusted, false);
  assert.equal(p.keymap[6], undefined);
});
test('éjszakai időszak éjfélen át', () => {
  const n = { on: true, from: '22:00', to: '07:00' }, at = (h) => new Date(2026, 0, 1, h);
  assert.deepEqual([21, 23, 3, 7].map((h) => isNight(n, at(h))), [false, true, true, false]);
  assert.equal(isNight({ ...n, on: false }, at(23)), false);
});
test('kígyó: eszik, nő, és saját magába ütközve véget ér', () => {
  const g = startGame('snake', () => 0); // az étel mindig az első szabad mezőn van
  g.colors(0); g.press(96); g.colors(701); // fel, a felső sorba
  g.press(64); for (let t = 1000; t < 3000; t += 100) g.colors(t);
  assert.ok(g.score >= 1);
  let t = 3000; for (const id of [114, 115, 96, 113, 114, 115, 96, 113]) { g.press(id); }
  while (!g.over && t < 200000) { g.press([114, 115, 96, 113][Math.floor(t / 100) % 4]); g.colors(t += 100); }
  assert.ok(g.over);
});
test('kapd el: találat pontot ér, három hiba a vége', () => {
  const g = startGame('catch', () => 0);
  g.colors(1000); g.press(22, 1100); assert.equal(g.score, 1);
  for (let t = 1300; t < 9000; t += 50) g.colors(t);
  assert.equal(g.over, true);
});
test('színmemória: jó sorrend továbbvisz, rossz véget vet', () => {
  const g = startGame('memory', () => 0);
  g.colors(1); g.press(22, 100); assert.equal(g.score, 0, 'bemutató alatt nem számít');
  g.press(22, 5000); assert.equal(g.score, 1);
  g.press(31, 20000); assert.equal(g.over, true);
});
test('minden hangulat létező effektet használ', () => { for (const [n, m] of MOODS) assert.ok(LIVE_EFFECTS[m.effect], n); });

test('tanklövés: előbb a torkolat villan, aztán a célpont robban', () => {
  const fx = LIVE_EFFECTS.tank, input = { hits: [], now: 0 }, set = { ramp: ramp(fx.stops), pal: palette(fx.stops), count: 5, scale: 1, speed: 1, once: true };
  const light = (x, t) => Math.max(...[1, 2, 3].map((r) => Math.max(...fx.fn({ id: 50 + r, x, v: 0.28 * (1 - (r + 0.5) / 6), y: 0.5, aspect: 0.28, fromBottom: r }, t, set, input))));
  const right = (t) => Math.max(...[0.6, 0.7, 0.8, 0.9].map((x) => light(x, t)));
  assert.ok(right(1.0) < 20 && light(0.46, FIRE_AT + 0.02) > 150 && right(FIRE_AT + 0.05) < 60);
  assert.ok(right(HIT_AT + 0.05) > 200);
  assert.ok(right(HIT_AT + BOOM_LENGTH - 0.01) < 40, 'a végére elhal');
});
test('robbanás: minden leütés a saját helyén robban', () => {
  const fx = LIVE_EFFECTS.boom, set = { ramp: ramp(fx.stops), pal: palette(fx.stops), count: 4, scale: 1, speed: 1, quiet: true };
  const at = (x) => Math.max(...fx.fn({ id: 9, x, v: 0.1, y: 0.3, aspect: 0.28, fromBottom: 2 }, 0, set, { now: 5, hits: [{ x: 0.2, v: 0.1, at: 4.85, tone: 0.4 }] }));
  assert.ok(at(0.2) > 150); assert.ok(at(0.9) < 10);
});

test('zene: 120 BPM-es dobot követ halkan is, csendben sötét, és nem villog túl sűrűn', () => {
  const play = (gain, beatEvery, seconds) => {
    const m = new MusicAnalyser(); let top = 0; const at = [];
    for (let i = 0; i < seconds * 30; i++) {
      const now = i / 30, kick = Math.exp(-(now % beatEvery) / 0.08), data = new Uint8Array(1024).map((_, b) => gain * (b < 7 ? 60 + 180 * kick : b < 300 ? 70 + 12 * Math.sin(i * 1.3 + b) : 5)), was = m.count;
      m.update(data, 23.4, now); if (m.count > was) at.push(now); top = Math.max(top, ...m.bands);
    }
    return { at, top };
  };
  for (const gain of [1, 0.3]) { const { at, top } = play(gain, 0.5, 10); assert.ok(at.length >= 17 && at.length <= 21, `${gain}: ${at.length} ütem`); assert.ok(top > 0.9); assert.ok(at.slice(2).every((t) => t % 0.5 < 0.1 || t % 0.5 > 0.45)); }
  assert.deepEqual(play(0, 0.5, 3), { at: [], top: 0 });
  const fast = play(1, 0.1, 6).at; assert.ok(fast.every((t, i) => !i || t - fast[i - 1] >= 0.33));
});

const board = MODELS.thock.ansi, boardKeys = board.keys.map(([id, x, y, w, h]) => ({ id, x: (x + w / 2) / board.w, y: (y + h / 2) / board.h, v: (y + h / 2) / board.w, aspect: board.h / board.w, fromBottom: Math.max(0, Math.min(5, Math.round((1 - (y + h / 2) / board.h) * 6 - 0.5))), top: 5 }));
const frame = (id, t, more = {}, input = {}) => { const fx = LIVE_EFFECTS[id], set = { ramp: ramp(fx.stops), pal: palette(fx.stops), count: fx.stops.length, scale: 1, speed: 1, once: true, ...more }; return boardKeys.map((k) => fx.fn(k, t, set, { hits: [], now: 0, keys: boardKeys, ...input })); };
const bright = (f) => f.reduce((n, c) => n + Math.max(...c), 0) / f.length;
test('jelenetek: végig érvényes színek, a végére elsötétülnek, és elég gyorsak', () => {
  for (const [id, fx] of Object.entries(LIVE_EFFECTS).filter(([, x]) => x.scene)) {
    assert.ok(fx.cues.length && fx.length > 1, id);
    const start = performance.now(); let n = 0;
    for (let t = 0; t < fx.length; t += 0.05, n++) for (const c of frame(id, t)) assert.ok(c.length === 3 && c.every((v) => Number.isFinite(v) && v >= -0.01 && v <= 256), `${id} ${t} ${c}`);
    assert.ok((performance.now() - start) / n < 15, `${id}: ${((performance.now() - start) / n).toFixed(1)} ms/kép`);
    if (id !== 'tank') assert.ok(bright(frame(id, fx.length - 0.02)) < 45, `${id} vége: ${bright(frame(id, fx.length - 0.02))}`);
  }
});
test('jelenetek: háromnál többször egy másodpercben nem villan fehérre az egész billentyűzet', () => {
  for (const id of ['tank', 'tank2', 'boom', 'duel', 'air', 'mines', 'nuke', 'huey', 'jungle', 'napalm']) {
    const times = []; let was = false;
    for (let t = 0; t < 14; t += 0.033) { const on = frame(id, t, { once: false }).filter((c) => Math.min(...c) > 150).length > boardKeys.length * 0.5; if (on && !was) times.push(t); was = on; }
    for (const t of times) assert.ok(times.filter((x) => x >= t && x < t + 1).length <= 3, `${id} ${times}`);
  }
});
test('aknamező: csak az akna robban, a tiszta billentyű nem', () => {
  const mine = boardKeys.find((k) => isMine(k.id, 0)), safe = boardKeys.find((k) => !isMine(k.id, 0) && boardKeys.every((m) => !isMine(m.id, 0) || Math.hypot(m.x - k.x, m.v - k.v) > 0.05));
  const at = (k) => bright(frame('mines', 2.6, { once: false }, { now: 5.05, hits: [{ id: k.id, x: k.x, v: k.v, at: 5, tone: 0.5 }] }));
  assert.ok(at(mine) > at(safe) + 15);
});
test('atombomba: a villanás pont a megadott pillanatban jön', () => { assert.ok(bright(frame('nuke', 3.35)) < 90); assert.ok(bright(frame('nuke', 3.45)) > 230); });
test('kiadások: sorrend, szűrés, egyszerű szöveg', () => {
  assert.ok(newer('2.10.0', '2.9.9') && !newer('2.3.0', 'v2.3.0') && !newer('2.2.9', '2.3.0'));
  const list = cleanReleases([{ tag_name: 'v2.2.0', assets: [] }, { tag_name: 'v2.10.0', assets: [{ name: 'x.exe' }], body: '- **A** `b`\n\n### T\n- c' }, { tag_name: 'v3.0.0', draft: true }, { tag_name: 'rossz' }, null]);
  assert.deepEqual(list.map((r) => [r.version, r.ready, r.notes]), [['2.10.0', true, ['A b']], ['2.2.0', false, []]]);
  assert.deepEqual(cleanReleases({ message: 'hiba' }), []);
});

test('hullámforma elemzése: a megfelelő hangmagasságnál van a csúcs', () => {
  for (const hz of [100, 1000, 5000]) { const s = Float32Array.from({ length: 2048 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / 48000)), out = spectrum(s, new Uint8Array(1024)), top = out.indexOf(Math.max(...out)); assert.ok(Math.abs(top * 48000 / 2048 - hz) <= 24, `${hz}: ${top}`); assert.ok(out[top] > 180); }
  assert.ok(spectrum(new Float32Array(2048), new Uint8Array(1024)).every((v) => v === 0));
});

test('elakadó USB-küldés: a billentyűzet minden ötödik hibánál is végigírja a kiosztást', async () => {
  const d = new FakeDevice(), k = new Keyboard(d); await k.open(); const send = d.sendReport; let n = 0;
  d.sendReport = function (...a) { if (++n % 5 === 0) throw new Error('Failed to write the report.'); return send.apply(d, a); };
  await k.writeKeymap(new Map([[63, [0x20, 0, 0x29]]])); assert.equal(d.keymap[63 * 3 + 2], 0x29); assert.equal(d.writable, false);
  await k.sendFrame(new Uint8Array(378).fill(9)); assert.ok(d.live.every((v) => v === 9));
});

test('minden effektnek saját színvilága van', () => {
  for (const [id, fx] of Object.entries(LIVE_EFFECTS)) if (id !== 'screen') assert.ok(fx.stops?.length && fx.stops.every((c) => /^#[0-9a-f]{6}$/.test(c)), id);
});
test('Tanklövés 2: a történet pontos, a mozgás folyamatos', () => {
  const part = (t, from, to) => { const f = frame('tank2', t); return boardKeys.map((k, i) => [k, f[i]]).filter(([k]) => k.x > from && k.x < to).map(([, c]) => c); };
  assert.ok(bright(frame('tank2', 9.17)) > 190, 'robbanás'); assert.ok(bright(frame('tank2', 9)) < 90); assert.ok(bright(part(9.5, 0.8, 1)) > 1.8 * bright(part(9.5, 0.45, 0.55)), 'jobb oldalt robban');
  const blue = (t) => part(t, 0.8, 1).filter(([r, , b]) => b > 110 && b > r * 1.4).length; assert.ok(blue(3) >= 4, 'az ellenfél látszik'); assert.equal(blue(11), 0, 'kiégett');
  let jump = 0; for (let t = 0.6; t < 2.4; t += 0.033) { const a = frame('tank2', t), b = frame('tank2', t + 0.033); jump = Math.max(jump, ...a.map((c, i) => Math.abs(Math.max(...c) - Math.max(...b[i])))); } assert.ok(jump < 215, `ugrás: ${jump}`);
});
import { boost } from '../../src/lights/color.js';
test('overdrive: 100%-ig változatlan, fölötte fényesebb, de sosem lép ki, és a fekete fekete marad', () => {
  assert.deepEqual(boost([200, 100, 0], 0.5), [100, 50, 0]); assert.deepEqual(boost([200, 100, 0], 1), [200, 100, 0]); assert.deepEqual(boost([0, 0, 0], 2), [0, 0, 0]);
  const sum = (c) => c[0] + c[1] + c[2];
  for (const c of [[255, 0, 0], [20, 60, 10], [255, 255, 255], [0, 80, 255], [3, 1, 0]]) { let last = sum(c); for (let k = 1.05; k < 2.01; k += 0.05) { const b = boost(c, k); assert.ok(b.every((v) => v >= 0 && v <= 255)); assert.ok(sum(b) >= last - 1e-9, `${c} ${k}`); last = sum(b); assert.equal(b.indexOf(Math.max(...b)), c.indexOf(Math.max(...c))); } }
  assert.ok(sum(boost([20, 60, 10], 2)) > 1.8 * 90);
});
