import test from 'node:test';
import assert from 'node:assert/strict';
import lib from '../../desktop/bluetooth.cjs';
import { FakeBt } from '../helpers/fake-bt.js';
const A = 'aabbccddeeff', make = (o, d, more = {}) => { const f = new FakeBt(o); if (d !== null) f.add(A, d); return [new lib.Bluetooth(f, { sleep: f.sleep, now: f.now, ...more }), f]; };

test('Bluetooth: csatlakozik, átteszi a hangot, majd leválasztáskor visszaadja', async () => {
  const [b, f] = make(); let d = await b.connect(A); assert.ok(d.ready && d.main); assert.equal(d.battery, 80); assert.equal(d.kind, 'headset'); assert.ok(!f.log.some((l) => l.startsWith('service')), 'a gyors út elég volt');
  d = await b.disconnect(A, 'hangszoro'); assert.equal(d.ready, false); assert.equal(f.def, 'hangszoro'); assert.equal(b.snapshot().output.id, 'hangszoro');
});
test('Bluetooth: ha elsőre nem felel, újra kéri; ha beragadt, újraindítja a szolgáltatásait, és mindent visszakapcsol', async () => {
  let [b, f] = make({}, { needLinks: 2 }); assert.ok((await b.connect(A)).ready); assert.ok(!f.log.some((l) => l.startsWith('service')));
  [b, f] = make({}, { stuck: true }); const d = await b.connect(A); assert.ok(d.ready && d.main && d.calls && d.music); assert.deepEqual(f.log.filter((l) => l.startsWith('service')), ['service 0 0', 'service 1 0', 'service 0 1', 'service 1 1']);
});
test('Bluetooth: hatótávon kívül érthető hiba, a szolgáltatások nem maradnak kikapcsolva, a kimenet nem változik', async () => {
  const [b, f] = make({}, { range: false }); await assert.rejects(b.connect(A), (e) => e.code === 'silent' && /nem válaszol/.test(e.message)); assert.equal(f.devs.get(A).services, 3); assert.equal(f.def, 'hangszoro'); assert.ok(f.time < 60000, `${f.time} ms`);
});
test('Bluetooth: a „Csak zene” mód csatlakozáskor és javításkor is megmarad', async () => {
  const [b, f] = make({}, { stuck: true }); assert.equal((await b.calls(A, false)).calls, false); assert.equal((await b.connect(A)).calls, false); assert.equal((await b.repair(A)).calls, false); assert.equal(f.devs.get(A).services, 1);
});
test('Bluetooth: keresés és párosítás, elsőre elutasítva is', async () => {
  const [b, f] = make({}, { paired: false, pairable: true, services: 0, name: '' }); const [x] = await b.search(10); assert.equal(x.name, 'AA:BB:CC:DD:EE:FF'); assert.equal(x.paired, false);
  await assert.rejects(b.connect(A), /nincs párosítva/); f.refuse = [1244]; const d = await b.pair(A); assert.ok(d.paired && d.ready && d.main && d.music);
  const [b2, f2] = make({}, { paired: false, pairable: true }); f2.refuse = [1244, 1244]; await assert.rejects(b2.pair(A), /elutasította a párosítást/);
});
test('Bluetooth: adapter nélkül és kikapcsolva', async () => {
  const [b] = make({ radio: false, power: 0 }, null); assert.equal(b.snapshot().adapter, null); await assert.rejects(b.search(1), /adapter/); assert.equal((await b.diagnose(''))[0].state, 'bad'); await assert.rejects(b.power(true).then(() => b.search(1)).then(() => { throw new Error('adapter'); }), /adapter/);
  const [c] = make({ radio: false, power: 2 }); const list = await c.diagnose(A); assert.equal(list[0].fix, 'power'); assert.ok((await c.power(true)).adapter); assert.ok((await c.connect(A)).ready);
});
test('Bluetooth: a vizsgálat a valódi okot nevezi meg', async () => {
  const bad = async (o, before) => { const [b, f] = make({}, o); await before?.(b, f); return (await b.diagnose(A)).filter((x) => x.state !== 'ok').map((x) => x.fix); };
  assert.deepEqual(await bad({}), ['connect', 'music']); assert.deepEqual(await bad({ services: 2 }), ['repair', 'connect', 'music']); assert.deepEqual(await bad({ paired: false }), ['search']);
  assert.deepEqual(await bad({ services: 1 }, (b) => b.connect(A)), []); assert.deepEqual(await bad({ services: 1 }, async (b) => { await b.connect(A); b.output('hangszoro'); }), ['output']); assert.deepEqual(await bad({ services: 1, battery: 9 }, (b) => b.connect(A)), [undefined]);
});
test('Bluetooth: két egyszerre indított művelet nem keveredik össze', async () => {
  const [b, f] = make({}, { stuck: true }); f.add('112233445566', { name: 'Másik' }); const [x, y] = await Promise.all([b.connect(A), b.connect('112233445566')]); assert.ok(x.ready && y.ready); const mixed = f.log.map((l) => (l.includes('112233') ? 'B' : l.includes(A) ? 'A' : '')).join('').replace(/(.)\1+/g, '$1'); assert.equal(mixed, 'AB'); assert.match(b.lines.join('\n'), /Csatlakozás: Másik/);
});
test('Bluetooth, Windows 10: a hang a zenei kimenetre megy, nem a telefonosra', async () => {
  const [b, f] = make({ split: true }); const d = await b.connect(A); assert.equal(f.def, `zene-${A}`); assert.equal(d.out, `zene-${A}`);
  const [c, g] = make({ split: true }, { hfLive: true }); assert.equal(c.find(A).ready, false, 'a telefonos kapcsolat még nem zene'); assert.ok((await c.connect(A)).ready); assert.ok(g.log.some((l) => l === `link zene-${A} 1`));
  // Leválasztáskor a telefonos kimenetről is visszateszi
  g.def = `hf-${A}`; await c.disconnect(A, 'hangszoro'); assert.equal(g.def, 'hangszoro');
  // Windows 11: egyetlen kimenet, bármilyen fajtának mutatkozik
  const [e] = make({ split: true }, { services: 2, live: true }, { unified: true }); assert.equal(e.find(A).ready, true);
});
test('Bluetooth: ami félbeszakadt, azt a következő indulás visszakapcsolja', async () => {
  let kept = {}; const store = { read: () => structuredClone(kept), write: (o) => { kept = o; } };
  const f = new FakeBt(); f.add(A, { stuck: true }); let die; const dead = new Promise((_, no) => { die = no; });
  const sleep = async (ms) => { if (ms === 1200) { await new Promise(() => {}); } await f.sleep(ms); }; void die; void dead;
  const first = new lib.Bluetooth(f, { sleep, now: f.now, store }); first.connect(A).catch(() => {}); for (let i = 0; i < 400; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 20));
  assert.equal(f.devs.get(A).services, 0, 'itt lőtték le'); assert.deepEqual(kept, { [A]: [0, 1] });
  const next = new lib.Bluetooth(f, { sleep: f.sleep, now: f.now, store }); await next.restore(); assert.equal(f.devs.get(A).services, 3); assert.deepEqual(kept, {});
});
test('Bluetooth: kilépéskor nem vár tovább, de mindent visszakapcsol', async () => {
  const f = new FakeBt(); f.add(A, { stuck: true, wake: false }); let hang; const sleep = (ms) => (ms === 1200 ? new Promise((r) => { hang = r; }) : f.sleep(ms));
  const b = new lib.Bluetooth(f, { sleep, now: f.now }), run = b.connect(A).catch((e) => e); while (!hang) await new Promise((r) => setTimeout(r, 1)); assert.equal(f.devs.get(A).services, 0); b.abort(); await run; assert.equal(f.devs.get(A).services, 3);
});
test('Bluetooth: ha a Windows elsőre nem kapcsolja vissza, újra kéri; ha végleg nem, megmondja, és később pótolja', async () => {
  let [b, f] = make({}, { stuck: true }); f.fails = 2; assert.ok((await b.connect(A)).ready); assert.equal(f.devs.get(A).services, 3);
  [b, f] = make({}, { stuck: true }); f.fails = 99; await assert.rejects(b.connect(A), /nem engedte visszakapcsolni/); f.fails = 0; assert.ok((await b.connect(A)).calls); assert.equal(f.devs.get(A).services, 3);
  [b, f] = make(); f.fails = 99; await assert.rejects(b.repair(A), /nem engedte/);
});
test('Bluetooth: háttérben csak kér, a szolgáltatásokhoz nem nyúl', async () => {
  const [b, f] = make({}, { range: false }); await assert.rejects(b.connect(A, { gentle: true })); assert.ok(!f.log.some((l) => l.startsWith('service'))); assert.ok(f.time < 20000);
});
test('Bluetooth: leválasztáskor a máshol szóló hang a helyén marad', async () => { const [b, f] = make(); await b.connect(A); f.def = 'hdmi'; await b.disconnect(A, 'hangszoro'); assert.equal(f.def, 'hdmi'); });
test('Bluetooth: a párosítás sikere és a csatlakozás hibája külön látszik, a kódot kiírja, az „már úgy van” nem hiba', async () => {
  const [b] = make({}, { paired: false, pairable: true, range: false }); const d = await b.pair(A); assert.ok(d.paired && /nem válaszol/.test(d.failed));
  const codes = [], [k, g] = make({}, { paired: false, pairable: true, cls: 0x540 }, { onCode: (c) => codes.push(c) }); g.key = 42; g.digits = 4; await k.pair(A); await k.forget(A); g.add(A, { paired: false, pairable: true, cls: 0x540 }); g.key = 1234; g.digits = 6; await k.pair(A); assert.deepEqual(codes, ['0042', '001234']);
  const [s, h] = make(); h.strict = true; assert.equal((await s.calls(A, true)).calls, true);
});
test('Bluetooth, Windows 10: a csak telefonos fejhallgató is használható, a szolgáltatásait nem kapcsolgatja', async () => {
  const [b, f] = make({ split: true }, { services: 2, phone: true }); const d = await b.connect(A); assert.ok(d.ready && d.main); assert.equal(f.def, `hf-${A}`); assert.ok(!f.log.some((l) => / 0$/.test(l) && l.startsWith('service'))); assert.ok((await b.diagnose(A)).every((x) => x.fix !== 'repair'));
});
test('Bluetooth: a „Csak zene” választást régi feljegyzés nem írja felül; elfelejtéskor a feljegyzés is törlődik', async () => {
  const [b, f] = make({}, { stuck: true }); f.fails = 99; await assert.rejects(b.repair(A)); f.fails = 0; await b.calls(A, false); await b.restore(); assert.equal(f.devs.get(A).services, 1); f.fails = 99; await assert.rejects(b.repair(A)); await b.forget(A); assert.deepEqual(b.store.read(), {});
});
test('Bluetooth: üres eszközlistánál a feljegyzés megmarad, és az adapter megjelenésekor pótolja', async () => {
  const [b, f] = make({}, { services: 0 }); b.store.write({ [A]: [0, 1] }); const d = f.devs.get(A); f.devs.delete(A); assert.equal(await b.restore(), false); assert.deepEqual(b.store.read(), { [A]: [0, 1] }); f.devs.set(A, d); b.snapshot(); await b.chain; assert.equal(d.services, 3); assert.deepEqual(b.store.read(), {});
});
test('Bluetooth: a sikertelen leválasztást megmondja, és a hangot visszateszi; kilépés után nem kapcsol ki semmit', async () => {
  const [b, f] = make(); await b.connect(A); f.holds = true; await assert.rejects(b.disconnect(A, 'hangszoro'), /nem sikerült leválasztani/); assert.equal(f.def, `zene-${A}`);
  f.holds = false; const n = f.log.length, run = b.repair(A).catch((e) => e); await Promise.resolve(); b.abort(); await run; assert.ok(!f.log.slice(n).some((l) => /^service . 0/.test(l)));
});
/* ---------- PS4-kontroller ---------- */
const P = 'a1b2c3d4e5f6', padMake = (o, more = {}) => { const f = new FakeBt(), stages = []; f.add(P, { name: 'Wireless Controller', cls: 0x2508, services: 8, host: 'pc', live: false, battery: null, ...o }); const b = new lib.Bluetooth(f, { sleep: f.sleep, now: f.now, onStage: (s) => { stages.push(s); more[s]?.(f, b); } }); return [b, f, stages]; };
test('PS4-kontroller: felismeri, és ha ép a párosítás, elég a PS gomb', async () => {
  const [b, f, stages] = padMake({}, { ps: (x) => x.press(P) }); assert.equal(b.find(P).kind, 'gamepad'); assert.ok((await b.pad(P, '001122334455')).connected); assert.deepEqual(stages, ['ps']); assert.ok(!f.log.some((l) => l.startsWith('remove')));
});
test('PS4-kontroller: hibás bejegyzést törli, a gépről párosítja újra, és utána a PS gomb magától visszahozza', async () => {
  for (const bad of [{ paired: false, known: true, services: 0 }, { host: 'ps4' }]) {
    const [b, f] = padMake(bad, { ps: (x) => x.press(P), share: (x) => x.share(P) }); const d = await b.pad(P); assert.ok(d.connected && d.paired && d.hid); assert.ok(f.log.includes(`remove ${P}`));
    await b.off(P); assert.equal(b.find(P).connected, false); assert.equal(b.find(P).paired, true, 'kikapcsoláskor a párosítás megmarad'); f.press(P); assert.equal(b.find(P).connected, true);
  }
});
test('PS4-kontroller: a beragadt kapcsolatot bontja; másik adapternél nem vár fölöslegesen; hiányzó bevitelt bekapcsol', async () => {
  let [b, f, stages] = padMake({ live: true }, { ps: (x) => x.press(P) }); await b.pad(P); assert.equal(f.log[0], `drop ${P}`);
  [b, f, stages] = padMake({}, { share: (x) => x.share(P) }); assert.ok((await b.pad(P, 'ffffffffffff')).connected); assert.deepEqual(stages, ['share', 'pair']);
  [b, f, stages] = padMake({ services: 0 }, { ps: (x) => x.press(P) }); assert.ok((await b.pad(P)).hid); assert.deepEqual(stages, ['ps']);
});
test('PS4-kontroller: új felvétele, sikertelen első párosítás, megszakítás és időtúllépés', async () => {
  let [b, f, stages] = padMake({ paired: false, services: 0, host: 'ps4' }, { share: (x) => x.share(P) }); f.refuse = [1244]; const d = await b.pad(''); assert.equal(d.addr, P); assert.deepEqual(stages, ['share', 'pair', 'share', 'pair']);
  [b] = padMake({ host: 'ps4' }, { share: (_, x) => x.cancel() }); await assert.rejects(b.pad(P), /Megszakítva/);
  [b] = padMake({ host: 'ps4' }); await assert.rejects(b.pad(P), /Share és a PS gombot/); [b, f, stages] = padMake({ host: 'ps4' }, { ps: (_, x) => x.skip(), share: (x) => x.share(P) }); assert.ok((await b.pad(P)).connected);
});
test('két PS4-kontroller: a másodikat az első bontása nélkül veszi fel, és csak a kértet javítja', async () => {
  const [b, f] = padMake({}, { ps: (x) => x.press(Q), share: (x) => x.share(Q) }), Q = 'b1b2c3d4e5f6'; f.press(P); f.add(Q, { name: 'Wireless Controller', cls: 0x2508, paired: false, known: true, services: 0, host: 'ps4' });
  const d = await b.pad(Q); assert.equal(d.addr, Q); assert.ok(b.find(P).connected && b.find(Q).connected); assert.ok(!f.log.some((l) => l.includes(P)), 'az elsőhöz nem nyúlt');
  assert.equal(await b.padColor(Q, 0x800000), false); assert.equal(await b.padColor(Q, 0x800000), true); assert.equal(f.devs.get(Q).color, 0x800000); await b.off(Q); assert.ok(b.find(P).connected);
});
