import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import dgram from 'node:dgram';
import games from '../../desktop/games.cjs';
import { DEMO_LENGTH, GameLink, demoSound, demoState } from '../../src/lights/gamelink.js';
import { clickAlive, clickLight, clickMouse, dpiLight } from '../../src/lights/reactions.js';

const board = Array.from({ length: 126 }, (_, id) => id).filter((id) => id % 21 < 18).map((id) => { const row = Math.floor(id / 21); return { id, x: (id % 21) / 17, y: row / 5, v: row * 0.055, aspect: 0.3, fromBottom: 5 - row, top: 5 }; });
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kopogo-'));
const bright = (m) => [...m.values()].reduce((a, c) => a + Math.max(...c), 0) / m.size;

test('CS2: a beállítófájl a megfelelő Steam-könyvtárba kerül, és eltűnik kikapcsoláskor', () => {
  const steam = temp(), other = temp(), cfg = path.join(other, 'steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg');
  fs.mkdirSync(cfg, { recursive: true }); fs.mkdirSync(path.join(steam, 'steamapps')); fs.writeFileSync(path.join(steam, 'steamapps/libraryfolders.vdf'), `"libraryfolders" { "0" { "path" "${steam}" } "1" { "path" "${other}" } }`);
  assert.equal(games.cs2Folder(steam), cfg); games.setCs2(cfg, 'a'.repeat(32), true);
  const f = path.join(cfg, 'gamestate_integration_kopogo.cfg'), text = fs.readFileSync(f, 'utf8'); assert.match(text, /"uri" "http:\/\/127\.0\.0\.1:38271"/); assert.match(text, /"player_state" "1"/);
  games.setCs2(cfg, '', false); assert.ok(!fs.existsSync(f)); assert.throws(() => games.setCs2(null, '', true), /Nem találom/);
});
test('CS2: csak a jó kulccsal küldött adatot fogadja el', async () => {
  const got = [], stop = games.listenCs2('titok', (m) => got.push(m), assert.fail), post = (b) => fetch(`http://127.0.0.1:${games.CS2_PORT}`, { method: 'POST', body: b }).then((r) => r.status);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(await post('{"auth":{"token":"rossz"}}'), 403); assert.equal(await post('nem json'), 403); assert.equal(await post('{"auth":{"token":"titok"},"player":{}}'), 200);
  assert.deepEqual(got, [{ game: 'cs2', data: { player: {} } }]); stop();
});
test('WRC: a többi bejegyzés megmarad, ismételt be- és kikapcsolás után is; ismeretlen fájlt nem ír', () => {
  const docs = temp(), dir = path.join(docs, 'My Games/WRC/telemetry'), file = path.join(dir, 'config.json'); assert.throws(() => games.setWrc(docs, true), /Indítsd el egyszer/); games.setWrc(docs, false);
  fs.mkdirSync(dir, { recursive: true }); const first = { schema: 2, udp: { packets: [{ structure: 'wrc', packet: 'session_update', ip: '127.0.0.1', port: 20777, frequencyHz: -1, bEnabled: true }] }, lcd: { displays: [] } };
  fs.writeFileSync(file, JSON.stringify(first)); games.setWrc(docs, true); games.setWrc(docs, true);
  const now = JSON.parse(fs.readFileSync(file)); assert.equal(now.udp.packets.length, 2); assert.deepEqual(now.udp.packets[0], first.udp.packets[0]); assert.equal(now.udp.packets[1].bEnabled, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'udp/kopogo.json'))).packets[0].channels.length, 10);
  games.setWrc(docs, false); assert.deepEqual(JSON.parse(fs.readFileSync(file)), first);
  fs.writeFileSync(file, '{"mas":1}'); assert.throws(() => games.setWrc(docs, true), /nem a várt/); assert.equal(fs.readFileSync(file, 'utf8'), '{"mas":1}');
});
const wrcPacket = (v, gear) => { const b = Buffer.alloc(31); v.forEach((x, i) => b.writeFloatLE(x, i * 4)); b.set([gear, 0, 10], 28); return b; };
test('WRC: a csomag értelmezése és fogadása', async () => {
  const got = [], stop = games.listenWrc((m) => got.push(m), assert.fail), s = dgram.createSocket('udp4'); await new Promise((r) => setTimeout(r, 50));
  s.send(Buffer.alloc(12), games.WRC_PORT, '127.0.0.1'); s.send(wrcPacket([0.5, 6000, 8000, 30, 1, 0, 0], 3), games.WRC_PORT, '127.0.0.1'); await new Promise((r) => setTimeout(r, 80)); stop(); s.close();
  assert.deepEqual(got, [{ game: 'wrc', data: { shift: 0.5, rpm: 6000, rpmMax: 8000, speed: 30, throttle: 1, brake: 0, handbrake: 0, gear: 3 } }]);
  assert.equal(games.readWrc(wrcPacket([0, 0, 0, 0, 0, 0, 0], 10)).gear, 'R'); assert.equal(games.readWrc(wrcPacket([NaN, 0, 0, 0, 0, 0, 0], 1)), null);
});
test('védett játékot felismer, a mindig futó programokat nem', () => {
  assert.equal(games.protectedGame(['explorer.exe', 'WRC.exe']), 'wrc.exe'); assert.equal(games.protectedGame(['EAAntiCheat.GameService.exe']), 'eaanticheat.gameservice.exe'); assert.equal(games.protectedGame(['EasyAntiCheat_EOS.exe']), 'easyanticheat_eos.exe');
  assert.equal(games.protectedGame(['explorer.exe', 'vgc.exe', 'steam.exe']), null); assert.equal(games.protectedGame(['Sajat.exe'], ['sajat.exe']), 'sajat.exe');
});
test('CS2 fényei: életerő, tár, lövés, vakító, bomba', () => {
  const l = new GameLink(), s = (health, clip, more = {}, bomb) => ({ provider: { steamid: '1' }, round: { bomb }, player: { steamid: '1', team: 'CT', activity: 'playing', state: { health, flashed: 0, burning: 0, round_kills: 0, ...more }, weapons: { weapon_0: { name: 'ak', ammo_clip: clip, ammo_clip_max: 30, state: 'active' } } } });
  const lit = (m, ids) => ids.filter((i) => Math.max(...m.get(i)) > 60).length, F = Array.from({ length: 12 }, (_, i) => i + 1);
  l.update('cs2', s(100, 30), 0); assert.equal(lit(l.colors(board, 0), F), 12); l.update('cs2', s(50, 30), 1); assert.equal(lit(l.colors(board, 1), F), 6);
  l.update('cs2', s(50, 29), 2); assert.equal(l.shots.length, 1); l.update('cs2', s(50, 30), 3); assert.equal(l.shots.length, 1, 'az újratöltés nem lövés');
  l.update('cs2', s(50, 30, { flashed: 255 }), 4); assert.ok([...l.colors(board, 4).values()].every((c) => c.every((v) => v > 250)));
  l.update('cs2', s(50, 30, {}, 'planted'), 5); assert.equal(l.bombAt, 5); l.update('cs2', s(50, 30, {}, 'exploded'), 45); assert.ok(bright(l.colors(board, 45.03)) > 200);
  assert.ok(l.active(49)); assert.ok(!l.active(51)); l.update('cs2', { player: { activity: 'menu', state: {} } }, 81); assert.ok(!l.active(81));
});
test('a bemutatók végig érvényes, látható színt adnak', () => {
  for (const g of ['cs2', 'wrc', 'wot']) { const l = new GameLink(); for (let t = 0; t < DEMO_LENGTH; t += 0.1) { l.update(g, demoState(g, t), t); assert.ok(l.active(t)); for (const c of l.colors(board, t).values()) assert.ok(c.length === 3 && c.every((v) => v >= 0 && v <= 255.01), `${g} ${t} ${c}`); } }
});
test('kattintás: jobbról indul, végigfut, majd eltűnik; DPI-jelzés', () => {
  for (const kind of ['shot', 'boom', 'wave']) {
    const c = { kind, at: 0, tone: 0.5 }, side = (t, left) => Math.max(...board.filter((k) => (left ? k.x < 0.3 : k.x > 0.9)).map((k) => Math.max(...clickLight(k, c, t))));
    assert.ok(side(0.1, false) > 60, kind); assert.ok(side(0.06, true) < 5, kind); assert.ok(!clickAlive(c, 3)); assert.ok(clickMouse([[0, 0, 0]], [c], 0.02)[0].some((v) => v > 120));
  }
  assert.ok(Math.max(...board.filter((k) => k.x < 0.2).map((k) => Math.max(...clickLight(k, { kind: 'shot', at: 0, tone: 0.5 }, 0.5)))) > 80);
  const m = dpiLight(new Map(board.map((k) => [k.id, [200, 200, 200]])), [22, 23, 24, 25], { level: 1, count: 3 }); assert.deepEqual(m.get(23), [40, 130, 255]); assert.ok(Math.max(...m.get(24)) < 40); assert.ok(m.get(50)[0] < 40);
});

test('WoT: a 2.6.0 modját megtalálja és kiveszi, más modhoz nem nyúl', () => {
  const game = path.join(temp(), 'World_of_Tanks_EU'), data = temp(), put = (v, f) => { fs.mkdirSync(path.join(game, 'mods', v), { recursive: true }); fs.writeFileSync(path.join(game, 'mods', v, f), 'x'); }, has = (v, f) => fs.existsSync(path.join(game, 'mods', v, f)), own = 'kopogo.lights_1.0.0.wotmod';
  put('2.4.2.1', own); put('2.4.2.2', own); put('2.4.2.2', 'masik.wotmod'); fs.writeFileSync(path.join(game, 'paths.xml'), '<Path>./mods/2.4.2.2</Path>');
  fs.mkdirSync(path.join(data, 'Wargaming.net/GameCenter'), { recursive: true }); fs.writeFileSync(path.join(data, 'Wargaming.net/GameCenter/preferences.xml'), `<a><working_dir>${game}</working_dir><working_dir>/nincs</working_dir></a>`);
  assert.deepEqual(games.wotFolders(null, null, data), [game]); assert.equal(games.removeWotMod(game), true); assert.equal(games.removeWotMod(game), false);
  assert.ok(!has('2.4.2.1', own) && !has('2.4.2.2', own) && has('2.4.2.2', 'masik.wotmod')); assert.ok(!fs.existsSync('desktop/kopogo.wotmod'));
});
test('WoT hangból: a nagy dörrenés lövés, a kisebb távoli becsapódás, csendben nincs semmi', () => {
  const l = new GameLink(), m = (count, bass, level = 0.3) => ({ count, level, bands: Array(16).fill(0).map((_, i) => (i < 4 ? bass : 0.1)) });
  l.update('wot', { running: true }, 0); l.hear(m(5, 0.9), 0); assert.equal(l.shots.length, 0, 'az első hallgatás nem lövés');
  l.hear(m(6, 0.9), 1); assert.equal(l.shots.length, 1); l.hear(m(7, 0.2), 2); assert.equal(l.far.length, 1); l.hear(m(7, 0.2), 2.1); assert.equal(l.far.length, 1);
  assert.ok(l.road > 0); assert.ok(l.active(5)); assert.ok(!l.active(8)); l.update('wot', { running: false }, 9); assert.ok(!l.active(9));
  for (let t = 0; t < DEMO_LENGTH; t += 0.05) { l.update('wot', demoState('wot', t), t + 20); l.hear(demoSound(t), t + 20); for (const c of l.colors(board, t + 20).values()) assert.ok(c.every((v) => v >= 0 && v <= 255.01)); }
});

test('tétlen játék nem veszi el a fényeket attól, amelyik megy; valódi játék igen', () => {
  const l = new GameLink(), cs = demoState('cs2', 2); l.update('cs2', cs, 0); l.update('wot', { running: false }, 1); l.update('wot', { running: true }, 1.5); assert.equal(l.game, 'cs2'); assert.ok(l.active(2));
  l.update('wrc', demoState('wrc', 2), 2); assert.equal(l.game, 'wrc'); l.update('cs2', { player: { activity: 'menu', state: {} } }, 2.1); assert.equal(l.game, 'wrc'); l.update('wot', { running: true }, 9); assert.equal(l.game, 'wot');
});
test('WRC: az út csíkjai órák múlva is egyenletesen futnak', () => {
  const l = new GameLink(), start = 7200; let before = null, top = 0;
  for (let i = 0; i < 300; i++) { const t = start + i / 30; l.update('wrc', { shift: 0, rpm: 0, rpmMax: 0, speed: 10 + i * 0.1, throttle: 0, brake: 0, handbrake: 0, gear: 1 }, t); if (before !== null) top = Math.max(top, l.road - before); before = l.road; }
  assert.ok(top > 0 && top * 30 < 3.5, String(top * 30));
});
test('CS2: a bomba akkor is robban, ha közben másik játékost nézel', () => {
  const l = new GameLink(), a = demoState('cs2', 6), b = structuredClone(a); b.player.steamid = '2'; b.round.bomb = 'exploded'; l.update('cs2', a, 1); l.update('cs2', b, 2); assert.equal(l.blast, 2);
});

test('kattintás csatás jelenetben: az egér csak a becsapódáskor robban, aztán kihűl', () => {
  const z = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], hit = [{ kind: 'hit', at: 10.4, tone: 0.5 }], top = (t) => Math.max(...clickMouse(z, hit, t).flat());
  assert.equal(top(10.1), 0); assert.equal(top(10.41), 255); assert.ok(top(10.8) > 120); assert.ok(top(12) < 90); assert.equal(top(12.2), 0); assert.ok(clickAlive(hit[0], 10.1)); assert.ok(!clickAlive(hit[0], 12.2));
  assert.deepEqual(clickLight(board[0], hit[0], 10.5), [0, 0, 0]);
});
