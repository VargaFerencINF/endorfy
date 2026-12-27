// Játékok hivatalos adatkapcsolata. A játék magától küld adatot erre a gépre; a játékhoz semmi nem nyúl hozzá.
//   Counter-Strike 2: Game State Integration (HTTP), EA SPORTS WRC: beépített UDP-telemetria,
//   World of Tanks: saját kis mod (wot-mod/mod_kopogo.py), amely csak a saját tank állapotát küldi el.
const http = require('node:http');
const dgram = require('node:dgram');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const CS2_PORT = 38271, WRC_PORT = 38272, WOT_PORT = 38273, STRUCTURE = 'kopogo';
// Csupa 4 bájtos tört, a végén három 1 bájtos szám: 31 bájt
const WRC_FLOATS = ['shiftlights_fraction', 'vehicle_engine_rpm_current', 'vehicle_engine_rpm_max', 'vehicle_speed', 'vehicle_throttle', 'vehicle_brake', 'vehicle_handbrake'];
const WRC_BYTES = ['vehicle_gear_index', 'vehicle_gear_index_neutral', 'vehicle_gear_index_reverse'];

function readWrc(b) {
  if (b.length !== WRC_FLOATS.length * 4 + WRC_BYTES.length) return null;
  const f = WRC_FLOATS.map((_, i) => b.readFloatLE(i * 4));
  if (!f.every(Number.isFinite)) return null;
  const [gear, neutral, reverse] = WRC_BYTES.map((_, i) => b[WRC_FLOATS.length * 4 + i]);
  return { shift: f[0], rpm: f[1], rpmMax: f[2], speed: f[3], throttle: f[4], brake: f[5], handbrake: f[6], gear: gear === neutral ? 'N' : gear === reverse ? 'R' : gear };
}

// Csak ez a gép éri el, és csak a titkos kulccsal küldött adatot fogadja el
function listenCs2(token, send, failed) {
  const server = http.createServer((req, res) => {
    let body = '', size = 0;
    req.on('data', (c) => { size += c.length; if (size > 262144) req.destroy(); else body += c; });
    req.on('error', () => {});
    req.on('end', () => {
      let data = null;
      try { data = JSON.parse(body); } catch { /* hibás adat */ }
      const ok = req.method === 'POST' && data?.auth?.token === token;
      res.writeHead(ok ? 200 : 403).end();
      if (ok) { delete data.auth; send({ game: 'cs2', data }); }
    });
  });
  server.on('error', failed);
  server.listen(CS2_PORT, '127.0.0.1');
  return () => { server.close(); server.closeAllConnections(); };
}
function readWot(b) {
  if (b.length > 4096) return null;
  try { const d = JSON.parse(b.toString('utf8')); return d && (d.state === 'battle' || d.state === 'hangar') ? d : null; } catch { return null; }
}
const listenWrc = (send, failed) => listenUdp('wrc', WRC_PORT, readWrc, send, failed);
const listenWot = (send, failed) => listenUdp('wot', WOT_PORT, readWot, send, failed);
function listenUdp(game, port, read, send, failed) {
  const socket = dgram.createSocket('udp4');
  let last = 0;
  socket.on('message', (b) => { const now = Date.now(); if (now - last < 25) return; const data = read(b); if (data) { last = now; send({ game, data }); } });
  socket.on('error', (e) => { failed(e); try { socket.close(); } catch { /* már zárva */ } });
  socket.bind(port, '127.0.0.1');
  return () => { try { socket.close(); } catch { /* már zárva */ } };
}

/* ---------- Beállítás a játékokban ---------- */
const steamPath = () => new Promise((done) => {
  if (process.platform !== 'win32') { done(null); return; }
  execFile('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { windowsHide: true }, (e, out) => done(e ? null : out.match(/SteamPath\s+REG_SZ\s+(.+)/)?.[1].trim() ?? null));
});
function steamLibraries(steam) {
  if (!steam) return [];
  const libraries = [steam];
  try { for (const m of fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)) libraries.push(m[1].replace(/\\\\/g, '\\')); } catch { /* egyetlen könyvtár van */ }
  return libraries;
}
function cs2Folder(steam) {
  return steamLibraries(steam).map((l) => path.join(l, 'steamapps', 'common', 'Counter-Strike Global Offensive', 'game', 'csgo', 'cfg')).find((f) => fs.existsSync(f)) ?? null;
}
const cs2File = (token) => `"Kopogo"
{
  "uri" "http://127.0.0.1:${CS2_PORT}"
  "timeout" "5.0"
  "buffer" "0.05"
  "throttle" "0.05"
  "heartbeat" "10.0"
  "auth" { "token" "${token}" }
  "data" { "provider" "1" "map" "1" "round" "1" "player_id" "1" "player_state" "1" "player_weapons" "1" }
}
`;
function setCs2(folder, token, on) {
  if (!folder) { if (!on) return; throw new Error('Nem találom a Counter-Strike 2-t. Telepítsd a Steamen, indítsd el egyszer, aztán próbáld újra.'); }
  const file = path.join(folder, 'gamestate_integration_kopogo.cfg');
  if (on) fs.writeFileSync(file, cs2File(token)); else fs.rmSync(file, { force: true });
}
// A config.json más programok bejegyzéseit is tartalmazhatja: azok érintetlenek maradnak
function setWrc(documents, on) {
  const folder = path.join(documents, 'My Games', 'WRC', 'telemetry'), file = path.join(folder, 'config.json');
  if (!fs.existsSync(file)) { if (!on) return; throw new Error('Nem találom az EA SPORTS WRC beállításait. Indítsd el egyszer a játékot, lépj ki belőle, aztán próbáld újra.'); }
  const text = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '');
  let config = null;
  try { config = JSON.parse(text); } catch { /* lent jelzi */ }
  const list = config?.udp?.packets;
  if (!Array.isArray(list)) throw new Error('A WRC beállítófájlja nem a várt felépítésű, ezért nem módosítottam.');
  if (on && !fs.existsSync(`${file}.kopogo-mentes`)) fs.writeFileSync(`${file}.kopogo-mentes`, text);
  config.udp.packets = list.filter((p) => p?.structure !== STRUCTURE);
  const own = path.join(folder, 'udp', `${STRUCTURE}.json`);
  if (on) {
    config.udp.packets.push({ structure: STRUCTURE, packet: 'session_update', ip: '127.0.0.1', port: WRC_PORT, frequencyHz: 30, bEnabled: true });
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, JSON.stringify({ versions: { schema: 1, data: 3 }, id: STRUCTURE, header: { channels: [] }, packets: [{ id: 'session_update', channels: [...WRC_FLOATS, ...WRC_BYTES] }] }, null, 2));
  }
  fs.writeFileSync(`${file}.uj`, JSON.stringify(config, null, 2));
  fs.renameSync(`${file}.uj`, file);
  if (!on) fs.rmSync(own, { force: true });
}
// A World of Tanks mappái: a Wargaming Game Center listájából, a Steamből és a szokásos helyekről
const isWot = (f) => { try { return fs.existsSync(path.join(f, 'paths.xml')) && /\.\/mods\/[\d.]+/.test(fs.readFileSync(path.join(f, 'paths.xml'), 'utf8')); } catch { return false; } };
function wotFolders(steam, saved, programData = process.env.ProgramData) {
  const list = [saved];
  try { for (const m of fs.readFileSync(path.join(programData, 'Wargaming.net', 'GameCenter', 'preferences.xml'), 'utf8').matchAll(/<working_dir>([^<]+)<\/working_dir>/g)) list.push(m[1].trim()); } catch { /* nincs Game Center */ }
  if (process.platform === 'win32') for (const d of 'CDEFGH') for (const n of ['World_of_Tanks_EU', 'World_of_Tanks_NA', 'World_of_Tanks_ASIA', 'World_of_Tanks']) list.push(`${d}:\\Games\\${n}`);
  for (const l of steamLibraries(steam)) for (const n of ['', 'eu', 'na', 'asia']) list.push(path.join(l, 'steamapps', 'common', 'World of Tanks', n));
  const seen = new Set();
  return list.filter((f) => f && !seen.has(path.resolve(f).toLowerCase()) && seen.add(path.resolve(f).toLowerCase()) && isWot(f));
}
// A mod mindig az aktuális játékverzió mappájába kerül; a régiekből eltűnik. Igaz, ha változott valami.
const WOT_MOD = 'kopogo.lights_1.0.0.wotmod';
function setWot(folder, on, mod) {
  const mods = path.join(folder, 'mods'), current = fs.readFileSync(path.join(folder, 'paths.xml'), 'utf8').match(/\.\/mods\/([\d.]+)/)[1];
  let changed = false;
  for (const v of fs.existsSync(mods) ? fs.readdirSync(mods).filter((n) => /^[\d.]+$/.test(n)) : []) for (const f of fs.readdirSync(path.join(mods, v))) {
    if (/^kopogo\.lights_.*\.wotmod$/.test(f) && !(on && v === current && f === WOT_MOD)) { fs.rmSync(path.join(mods, v, f)); changed = true; }
  }
  if (!on) return changed;
  const target = path.join(mods, current, WOT_MOD), data = fs.readFileSync(mod);
  if (fs.existsSync(target) && fs.readFileSync(target).equals(data)) return changed;
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, data);
  return true;
}
function readToken(file) {
  try { const t = fs.readFileSync(file, 'utf8').trim(); if (/^[0-9a-f]{32}$/.test(t)) return t; } catch { /* első használat */ }
  const t = crypto.randomBytes(16).toString('hex'); fs.writeFileSync(file, t); return t;
}

/* ---------- Védett játék felismerése ---------- */
// Vagy a játékot ismeri fel, vagy a vele együtt induló védelmet. A mindig futókat (például Vanguard) nem, mert azzal sosem lenne vége.
const GAMES = ['cs2.exe', 'wrc.exe', 'worldoftanks.exe', 'valorant-win64-shipping.exe', 'league of legends.exe', 'r5apex.exe', 'r5apex_dx12.exe', 'fortniteclient-win64-shipping.exe', 'cod.exe', 'rainbowsix.exe', 'escapefromtarkov.exe'];
const GUARDS = /^(easyanticheat.*|eaanticheat.*|beservice.*)\.exe$/;
const protectedGame = (names, extra = []) => { const list = names.map((n) => n.toLowerCase()); return list.find((n) => GAMES.includes(n) || extra.includes(n)) ?? list.find((n) => GUARDS.test(n)) ?? null; };

module.exports = { CS2_PORT, WRC_PORT, WRC_FLOATS, WRC_BYTES, readWrc, listenCs2, listenWrc, listenWot, WOT_PORT, WOT_MOD, readWot, isWot, wotFolders, setWot, steamPath, cs2Folder, setCs2, setWrc, readToken, protectedGame };
