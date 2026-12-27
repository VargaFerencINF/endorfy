const { app, BrowserWindow, Tray, Menu, session, ipcMain, shell, dialog, globalShortcut, desktopCapturer, screen, powerMonitor, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFile } = require('node:child_process');

const games = require('./games.cjs');

const VENDOR_ID = 0x3299;
let win32 = null;
if (process.platform === 'win32') { try { win32 = require('./win32.cjs'); } catch (e) { console.error('A Windows-funkciók nem érhetők el:', e); } }

if (process.env.KOPOGO_DATA) app.setPath('userData', process.env.KOPOGO_DATA);
if (!app.requestSingleInstanceLock()) app.exit(0);
app.setAppUserModelId('hu.kopogo.app');

let win, tray, quitting = false, displayId = null, trayInfo = { profiles: [], current: null, dark: false };
const prefsFile = () => path.join(app.getPath('userData'), 'ablak.json');
const prefs = { autostart: false, keepRunning: true };
const loadPrefs = () => { try { const p = JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); for (const k of Object.keys(prefs)) if (typeof p[k] === 'boolean') prefs[k] = p[k]; } catch { /* első indulás */ } };
const send = (channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };
const show = () => { if (win.isMinimized()) win.restore(); win.show(); win.focus(); };

/* ---------- Figyelők: csak az fut, amire a felületnek éppen szüksége van ---------- */
const timers = {};
const every = (name, on, ms, job) => {
  if (!on) { clearInterval(timers[name]); delete timers[name]; } else if (!timers[name]) timers[name] = setInterval(job, ms);
};
let cpuBefore = null, lastApp = null;
function cpuLoad() {
  const now = os.cpus().reduce((s, c) => { const t = Object.values(c.times).reduce((a, b) => a + b, 0); return { total: s.total + t, idle: s.idle + c.times.idle }; }, { total: 0, idle: 0 });
  const load = cpuBefore && now.total > cpuBefore.total ? 1 - (now.idle - cpuBefore.idle) / (now.total - cpuBefore.total) : 0;
  cpuBefore = now;
  return Math.max(0, Math.min(1, load));
}
// Védett játék mellett a program nem figyel billentyűt és egeret, nem ír be szöveget, és nem nézi a képernyőt.
// Nem rejtőzik: tényleg abbahagyja, amit egy csalásvédelem félreérthetne.
let safe = null, safeSet = { mode: 'auto', apps: [] }, wanted = {}, running = false, cleaned = false;
function checkSafe() {
  let names = [];
  try { names = win32 ? win32.processes() : []; } catch (e) { console.error(e); }
  // Üres lista sosem valódi: ha a lekérdezés nem sikerült, marad az előző állapot
  if (names.length) running = names.some((n) => n.toLowerCase() === 'worldoftanks.exe');
  const next = safeSet.mode === 'always' ? 'mindig' : names.length ? games.protectedGame(names, safeSet.apps) : win32 && safe !== 'mindig' ? safe : null;
  if (next === safe) return;
  safe = next;
  watch(wanted);
  send('safe', safe);
}
function watch(what) {
  wanted = what;
  if (safe) what = { ...what, keys: false, click: false };
  every('click', win32 && what.click, 16, () => { for (const b of win32.pollMouse()) send('click', b); });
  if (win32 && !what.keys && timers.keys) win32.resetKeys();
  every('keys', win32 && what.keys, 16, () => { const k = win32.pollKeys(); if (k) send('keys', k); });
  every('system', what.system, 1000, () => send('system', { cpu: cpuLoad(), ram: 1 - os.freemem() / os.totalmem(), idle: powerMonitor.getSystemIdleTime(), caps: win32?.capsLock() ?? false }));
  if (!what.app) lastApp = null;
  every('app', win32 && what.app, 700, () => { const name = win32.foregroundApp(); if (name && name !== lastApp) { lastApp = name; send('app', name); } });
}

/* ---------- Tálcaikon ---------- */
function drawTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Kopogó megnyitása', click: show },
    { type: 'separator' },
    ...trayInfo.profiles.map((p) => ({ label: p.name, type: 'radio', checked: p.id === trayInfo.current, click: () => send('tray', { profile: p.id }) })),
    { type: 'separator' },
    { label: 'Fények lekapcsolva', type: 'checkbox', checked: trayInfo.dark, click: () => send('tray', { dark: !trayInfo.dark }) },
    { label: 'Vészleállítás: minden gyári, és kilépés', accelerator: PANIC, click: panic },
    { label: 'Kilépés', click: () => app.quit() },
  ]));
}

/* ---------- Ablak ---------- */
function createWindow(hidden) {
  win = new BrowserWindow({
    width: 1320, height: 940, minWidth: 420, minHeight: 480, show: false, backgroundColor: '#35303d', title: 'Kopogó',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', () => { every('audio', false); win32?.audio.stop(); if (quitting) app.exit(0); else win.reload(); });
  win.once('ready-to-show', () => { if (!hidden) win.show(); });
  // Az ablak sosem szűnik meg magától: előbb a felület befejezi az írást, és visszaadja a fényeket
  win.on('close', (e) => { e.preventDefault(); if (!quitting) { if (prefs.keepRunning && tray) win.hide(); else app.quit(); } });
  win.on('closed', () => app.quit());
  win.loadFile(path.join(__dirname, 'kopogo.html'));
}

// Ctrl+Alt+Shift+K: gyári állapotba teszi az eszközöket, és kilép. Akkor is kilép, ha a felület nem válaszol.
const PANIC = 'Control+Alt+Shift+K';
let panicking = false;
function panicStart() {
  if (panicking) return false;
  panicking = quitting = true;
  globalShortcut.unregisterAll();
  setTimeout(() => app.exit(0), 40000);
  return true;
}
function panic() { if (panicStart()) send('panic'); }
ipcMain.on('panic-start', panicStart);
// A felület jelzi, ha végzett; ez indításkori (--reset) és gombos visszaállításnál is kiléptet
ipcMain.on('quit-ready', () => app.exit(0));
app.on('second-instance', (_, args) => { if (args.includes('--reset')) panic(); else if (win) show(); });
app.on('window-all-closed', () => app.quit());
// Kilépéskor a felület még visszaadja a fényeket a billentyűzetnek.
app.on('before-quit', (e) => {
  if (!win || win.isDestroyed()) return;
  e.preventDefault();
  if (quitting) return; // már folyamatban van, a felület kiléptet
  quitting = true;
  globalShortcut.unregisterAll();
  const finish = () => app.exit(0);
  setTimeout(finish, 15000);
  send('quit');
});

app.whenReady().then(() => {
  loadPrefs();
  const ses = session.defaultSession, ours = (d) => d?.vendorId === VENDOR_ID || (d?.vendorId === 0x046d && [0xc092, 0xc09d].includes(d.productId)); // billentyűzet, illetve G102/G203 egér
  ses.setPermissionCheckHandler((_, permission) => ['hid', 'media', 'clipboard-sanitized-write', 'notifications'].includes(permission));
  ses.setPermissionRequestHandler((_, permission, done) => done(['media', 'display-capture', 'clipboard-sanitized-write', 'notifications'].includes(permission)));
  ses.setDevicePermissionHandler((d) => d.deviceType === 'hid' && ours(d.device));
  ses.on('select-hid-device', (e, details, done) => { e.preventDefault(); done(details.deviceList.find(ours)?.deviceId ?? ''); });
  ses.setDisplayMediaRequestHandler(async (request, done) => {
    if (safe) { done({}); return; }
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      const video = sources.find((s) => s.display_id === String(displayId ?? screen.getPrimaryDisplay().id)) ?? sources[0];
      done(video ? { video, ...(request.audioRequested && process.platform === 'win32' ? { audio: 'loopback' } : {}) } : {});
    } catch { done({}); }
  });

  try {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 }));
    tray.setToolTip('Kopogó');
    tray.on('click', show);
    drawTray();
  } catch (e) { tray = null; console.error('Nincs tálcaikon:', e); }
  globalShortcut.register(PANIC, panic);
  createWindow((process.argv.includes('--hidden') || process.argv.includes('--reset')) && !!tray);
  if (process.argv.includes('--reset')) setTimeout(() => app.exit(0), 45000);
});

/* ---------- Kérések a felülettől ---------- */
const own = (e) => e.senderFrame === win?.webContents.mainFrame;
const handle = (channel, fn) => ipcMain.handle(channel, (e, arg) => { if (!own(e)) throw new Error('Tiltott kérés'); return fn(arg); });
ipcMain.on('watch', (e, what) => { if (own(e)) watch(what ?? {}); });
ipcMain.on('tray-info', (e, info) => { if (own(e)) { trayInfo = info; drawTray(); } });
// A képernyő- és hangmegosztás felhasználói mozdulathoz kötött; újraindításkor ezt a program adja meg.
ipcMain.on('resume', (e) => { if (own(e)) win.webContents.executeJavaScript("dispatchEvent(new Event('kopogo-resume'))", true).catch(() => {}); });
ipcMain.on('use-display', (e, id) => { if (own(e)) displayId = id; });
handle('hotkeys', (list) => {
  if (panicking) return [];
  globalShortcut.unregisterAll();
  globalShortcut.register(PANIC, panic);
  return list.filter(({ id, keys }) => { try { return !globalShortcut.register(keys, () => send('hotkey', id)); } catch { return true; } }).map((x) => x.id);
});
handle('open', async (target) => {
  if (typeof target !== 'string' || !target.trim()) throw new Error('Nincs megadva, mit nyisson meg.');
  if (/^https?:\/\//i.test(target)) return void await shell.openExternal(target);
  if (!path.isAbsolute(target)) throw new Error('Teljes elérési út vagy http(s) cím kell.');
  const error = await shell.openPath(target);
  if (error) throw new Error(`Nem sikerült megnyitni: ${error}`);
});
// Melyik játék adatait fogadja, és mikor legyen védett mód
const links = {};
handle('games', (set) => {
  safeSet = { mode: set?.safe === 'always' ? 'always' : 'auto', apps: (Array.isArray(set?.apps) ? set.apps : []).map((a) => String(a).toLowerCase()).slice(0, 50) };
  every('safe', !!win32, 2500, checkSafe);
  checkSafe();
  // A korábbi verzió ritkábban kért jelzést a CS2-től: a beállítófájlt indításkor frissíti
  if (win32 && !cleaned && set?.cs2) games.steamPath().then((p) => games.setCs2(games.cs2Folder(p), games.readToken(path.join(app.getPath('userData'), 'cs2-kulcs.txt')), true)).catch((e) => console.error('CS2:', e.message));
  if (win32 && !cleaned) { cleaned = true; cleanWot(); }
  every('wot', !!win32 && !!set?.wot, 2500, () => send('game', { game: 'wot', data: { running } }));
  for (const [game, open] of Object.entries({ cs2: (failed) => games.listenCs2(games.readToken(path.join(app.getPath('userData'), 'cs2-kulcs.txt')), (m) => send('game', m), failed), wrc: (failed) => games.listenWrc((m) => send('game', m), failed) })) {
    if (!set?.[game]) { links[game]?.(); delete links[game]; } else if (!links[game]) links[game] = open((e) => { delete links[game]; send('game', { game, error: e.code === 'EADDRINUSE' ? 'Egy másik program foglalja a játék kapcsolatát. Indítsd újra a gépet.' : e.message }); });
  }
  return safe;
});
// A 2.6.0 modjának eltávolítása. Ha a játék épp fut és fogja a fájlt, később újra megpróbálja.
async function cleanWot() {
  const note = path.join(app.getPath('userData'), 'wot-mappa.txt');
  let saved = null, found = false;
  try { saved = fs.readFileSync(note, 'utf8').trim(); } catch { /* nem volt kézzel megadva */ }
  try {
    for (const f of games.wotFolders(await games.steamPath(), saved)) found = games.removeWotMod(f) || found;
    fs.rmSync(note, { force: true });
  } catch (e) { console.error('WoT mod:', e.message); setTimeout(cleanWot, 60000); }
  if (found) send('game', { game: 'wot', note: 'A World of Tanks modot kivettem a játékból.' });
}
handle('game-setup', async ({ game, on }) => {
  if (game === 'cs2') games.setCs2(games.cs2Folder(await games.steamPath()), games.readToken(path.join(app.getPath('userData'), 'cs2-kulcs.txt')), !!on);
  else if (game === 'wrc') games.setWrc(app.getPath('documents'), !!on);
});
handle('type', (text) => { if (safe) throw new Error('Védett játék fut, ezért most nem írok be szöveget.'); if (!win32) throw new Error('Szöveget csak Windowson tud beírni.'); return win32.typeText(String(text).slice(0, 5000), () => !!safe); });
handle('pick-file', async () => (await dialog.showOpenDialog(win, { title: 'Mit indítson a billentyű?', properties: ['openFile', 'dontAddToRecent'], buttonLabel: 'Kiválasztás' })).filePaths[0] ?? null);
// A hangkimenet figyelése: null leállítja, üres szöveg az alapértelmezett kimenet
handle('audio', (id) => {
  if (!win32) return false;
  every('audio', false);
  if (id === null) return win32.audio.stop();
  const ok = win32.audio.start(String(id));
  every('audio', ok, 33, () => send('audio', win32.audio.read()));
  return ok;
});
// A Logitech G HUB jelenléte, és bezárása a felhasználó kérésére
const HUB = ['lghub.exe', 'lghub_agent.exe', 'lghub_system_tray.exe'];
handle('hub-running', () => new Promise((done) => { if (process.platform !== 'win32') done(false); else execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 1 << 22 }, (e, out) => done(!e && HUB.some((n) => out.toLowerCase().includes(`"${n}"`)))); }));
handle('hub-close', () => new Promise((done) => { if (process.platform !== 'win32') done(); else execFile('taskkill', ['/F', ...HUB.flatMap((n) => ['/IM', n])], { windowsHide: true }, () => done()); }));
handle('outputs', () => win32?.audio.outputs() ?? []);
handle('displays', () => screen.getAllDisplays().map((d, i) => ({ id: d.id, name: `${i + 1}. képernyő (${d.size.width}×${d.size.height})`, primary: d.id === screen.getPrimaryDisplay().id })));
handle('prefs', (change) => {
  for (const k of Object.keys(prefs)) if (typeof change?.[k] === 'boolean') prefs[k] = change[k];
  if (change) {
    fs.writeFileSync(prefsFile(), JSON.stringify(prefs));
    if ('autostart' in change && process.platform === 'win32') app.setLoginItemSettings({ openAtLogin: prefs.autostart, args: ['--hidden'] });
  }
  return { ...prefs, native: !!win32, reset: process.argv.includes('--reset'), panicKey: panicking || globalShortcut.isRegistered(PANIC), broken: process.platform === 'win32' && !win32, version: app.getVersion() };
});
