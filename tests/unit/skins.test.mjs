import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import lib from '../../desktop/skins.cjs';
const make = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-proba-')), put = (f, text = 'x') => { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p; };
  put('jatek/win64/aces.exe'); const zip = (name, ...what) => { execFileSync('zip', ['-qry', path.join(dir, name), ...what], { cwd: path.join(dir, 'be') }); return path.join(dir, name); }; return { dir, put, zip, root: path.join(dir, 'jatek'), skins: path.join(dir, 'jatek', 'UserSkins'), end: () => fs.rmSync(dir, { recursive: true, force: true }) }; };
const BLK = 'name:t="x"\nreplace_tex{\n from:t="a_c*"\n to:t="a.dds"\n}\n';

test('skin: mappában, a gyökérben és csomagon belül is megtalálja, csak leírót és képet másol', async () => {
  const w = make(); w.put('be/Tigris téli/germ_tiger.blk', BLK); w.put('be/Tigris téli/a.dds'); w.put('be/Tigris téli/rossz.exe'); w.put('be/Tigris téli/indit.bat'); w.put('be/olvassel.txt'); fs.symlinkSync('/etc/passwd', path.join(w.dir, 'be/Tigris téli/link.dds'));
  const one = w.zip('elso.zip', 'Tigris téli', 'olvassel.txt'); let r = await lib.install(w.root, [one]); assert.deepEqual([r.done, r.failed, r.exists], [[{ name: 'Tigris téli', vehicle: 'germ_tiger' }], [], []]); const got = fs.readdirSync(path.join(w.skins, 'Tigris téli')).sort(); assert.deepEqual(got.filter((f) => f !== 'link.dds'), ['a.dds', 'germ_tiger.blk']); for (const f of got) { const q = path.join(w.skins, 'Tigris téli', f); assert.ok(fs.lstatSync(q).isFile(), 'hivatkozás nem kerülhet be'); assert.ok(!fs.readFileSync(q, 'utf8').includes('root:')); } // némelyik kicsomagoló a hivatkozást szövegfájlként menti
  // Gyökérben lévő fájlok: az archívum neve lesz a mappa, a böngésző (1) toldaléka nélkül
  w.put('be/us_m4.blk', BLK); w.put('be/b.tga'); r = await lib.install(w.root, [w.zip('M4 sivatag (1).zip', 'us_m4.blk', 'b.tga')]); assert.equal(r.done[0].name, 'M4 sivatag');
  fs.renameSync(one, path.join(w.dir, 'be', 'belso.zip')); fs.rmSync(path.join(w.skins, 'Tigris téli'), { recursive: true }); r = await lib.install(w.root, [w.zip('csomag.zip', 'belso.zip')]); assert.equal(r.done[0].name, 'Tigris téli');
  assert.deepEqual(lib.installed(w.root).map((s) => s.vehicle).sort(), ['germ_tiger', 'us_m4']); assert.equal(fs.readdirSync(w.skins).length, 2, 'félkész mappa nem marad'); w.end();
});
test('skin: meglévőt csak kérésre cserél, és a régi fájljai nem keverednek az újba', async () => {
  const w = make(); w.put('be/A/x.blk', BLK); w.put('be/A/uj.dds'); w.put('jatek/UserSkins/A/x.blk', 'sajat'); w.put('jatek/UserSkins/A/regi.dds'); const z = w.zip('a.zip', 'A');
  let r = await lib.install(w.root, [z]); assert.deepEqual([r.exists, r.done], [['A'], []]); assert.equal(fs.readFileSync(path.join(w.skins, 'A/x.blk'), 'utf8'), 'sajat'); r = await lib.install(w.root, [z], true); assert.equal(r.done.length, 1); assert.deepEqual(fs.readdirSync(path.join(w.skins, 'A')).sort(), ['uj.dds', 'x.blk']);
  // Két csomag azonos nevű mappával: egyik sem írja felül a másikat
  w.put('be2/A/y.blk', BLK); execFileSync('zip', ['-qr', path.join(w.dir, 'masik.zip'), 'A'], { cwd: path.join(w.dir, 'be2') }); fs.rmSync(w.skins, { recursive: true }); r = await lib.install(w.root, [z, path.join(w.dir, 'masik.zip')]); assert.deepEqual(r.done.map((d) => d.name), ['A', 'masik A']); w.end();
});
test('skin: érthető hiba rossz fájlra, és a jó attól még bekerül; idegen mappába nem ír', async () => {
  const w = make(); w.put('be/A/x.blk', BLK); w.put('be/kep/a.png'); w.put('be/celkereszt/s.blk', 'crosshair{}'); w.put('rossz.zip', 'nem zip');
  const r = await lib.install(w.root, [path.join(w.dir, 'rossz.zip'), w.zip('kepek.zip', 'kep'), w.zip('cel.zip', 'celkereszt'), w.zip('jo.zip', 'A')]); assert.equal(r.done.length, 1); assert.match(r.failed.join('\n'), /sérült vagy jelszavas[\s\S]*kepek\.zip: nem War Thunder-skin[\s\S]*cel\.zip: nem War/);
  await assert.rejects(lib.install(w.dir, []), /Nem találom/); assert.equal(lib.cleanName('..\\..\\a:b?.'), '_.._a_b_'); assert.equal(fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('arclight-skin-')).length, 0, 'az ideiglenes fájlokat eltakarítja'); w.end();
});
test('War Thunder keresése: Steam-könyvtár, kézi mappa, ismétlés nélkül, a legutóbb használt elöl', async () => {
  const w = make(), steam = path.join(w.dir, 'lib/steamapps/common/War Thunder'); fs.mkdirSync(path.join(steam, 'win64'), { recursive: true }); fs.writeFileSync(path.join(steam, 'win64/aces.exe'), ''); fs.writeFileSync(path.join(steam, 'config.blk'), '');
  let g = await lib.findGames({ libraries: [path.join(w.dir, 'lib'), path.join(w.dir, 'nincs')], win: false }); assert.deepEqual(g.map((x) => [x.root, x.kind]), [[steam, 'Steam']]);
  g = await lib.findGames({ libraries: [path.join(w.dir, 'lib')], saved: w.root, win: false }); assert.deepEqual(g.map((x) => x.root), [w.root, steam], 'amit te választottál, az az első');
  const env = { LOCALAPPDATA: w.dir }; fs.mkdirSync(path.join(w.dir, 'WarThunder/win64'), { recursive: true }); fs.writeFileSync(path.join(w.dir, 'WarThunder/win64/aces.exe'), ''); const reg = async () => ({ out: `  InstallLocation    REG_SZ    ${w.dir}/WarThunder/\r\n  InstallLocation    REG_SZ    C:\\Mas\r\n` }); g = await lib.findGames({ libraries: [path.join(w.dir, 'lib')], env, reg, win: true }); assert.deepEqual(g.map((x) => x.kind), ['Steam', 'Gaijin']); w.end();
});
