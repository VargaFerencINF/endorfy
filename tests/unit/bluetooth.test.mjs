import test from 'node:test';
import assert from 'node:assert/strict';
import lib from '../../desktop/bluetooth.cjs';
import { FakeBt } from '../helpers/fake-bt.js';
const A = 'aabbccddeeff', make = (o, d) => { const f = new FakeBt(o); if (d !== null) f.add(A, d); return [new lib.Bluetooth(f, { sleep: f.sleep, now: f.now }), f]; };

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
