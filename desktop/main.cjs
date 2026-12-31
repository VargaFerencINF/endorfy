const { app, BrowserWindow, Tray, Menu, session, ipcMain, shell, dialog, globalShortcut, desktopCapturer, screen, powerMonitor, nativeImage, nativeTheme, net, utilityProcess } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFile, spawn } = require('node:child_process');
const updater = require('./updater.cjs');

const games = require('./games.cjs');
const skins = require('./skins.cjs');

const VENDOR_ID = 0x3299;
let win32 = null;
if (process.platform === 'win32') { try { win32 = require('./win32.cjs'); } catch (e) { console.error('A Windows-funkciók nem érhetők el:', e); } }

// A program 3.1 előtt Kopogó volt: aki onnan jön, annak a profiljai a régi mappában vannak, és ott is maradnak
const oldData = path.join(app.getPath('appData'), 'Kopogo');
app.setPath('userData', process.env.ARCLIGHT_DATA ?? (fs.existsSync(path.join(oldData, 'Local Storage')) ? oldData : path.join(app.getPath('appData'), 'Arclight')));
// --quit: a telepítő kéri meg a futó programot, hogy szabályosan álljon le
if (!app.requestSingleInstanceLock() || process.argv.includes('--quit')) app.exit(0);
app.setAppUserModelId('hu.arclight.app');

let win, tray, quitting = false, displayId = null, trayInfo = { profiles: [], current: null, dark: false };
const prefsFile = () => path.join(app.getPath('userData'), 'ablak.json');
const prefs = { autostart: false, keepRunning: true };
const loadPrefs = () => { try { const p = JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); for (const k of Object.keys(prefs)) if (typeof p[k] === 'boolean') prefs[k] = p[k]; } catch { /* első indulás */ } };
const send = (channel, data) => { if (win && !win.isDestroyed()) win.webContents.send(channel, data); };
// Ha közben lehúzták azt a képernyőt, ahol az ablak volt, a megmaradón jelenik meg
const onScreen = (b) => { const a = screen.getDisplayMatching(b).workArea, seen = Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x); return seen > 200 && b.y >= a.y - 10 && b.y < a.y + a.height - 100; };
const show = () => { const b = win.getNormalBounds(); if (!onScreen(b)) { const a = screen.getPrimaryDisplay().workArea, width = Math.min(b.width, a.width), height = Math.min(b.height, a.height); win.setBounds({ x: a.x + Math.round((a.width - width) / 2), y: a.y + Math.round((a.height - height) / 2), width, height }); } if (win.isMinimized()) win.restore(); win.show(); win.focus(); };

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
let safe = null, safeSet = { mode: 'auto', apps: [] }, wanted = {}, running = false, cleaned = false, playing = null, quiet = 0;
function checkSafe() {
  let names = [];
  try { names = win32 ? win32.processes() : []; } catch (e) { console.error(e); }
  // Üres lista sosem valódi: ha a lekérdezés nem sikerült, marad az előző állapot
  if (names.length) running = names.some((n) => n.toLowerCase() === 'worldoftanks.exe');
  // A játék indulása külön jelzés: akkor is kell, ha a védett mód állandóan be van kapcsolva
  const game = names.length ? games.protectedGame(names, safeSet.apps) : null;
  // Egy játék egy jelzés: az indítója, maga a játék és az utána futó szolgáltatás más-más néven látszik
  if (names.length) { quiet = game ? 0 : quiet + 1; if (game && !playing) { playing = game; send('playing', game); } else if (!game && quiet >= 2) playing = null; }
  const next = safeSet.mode === 'always' ? 'mindig' : names.length ? game : win32 && safe !== 'mindig' ? safe : null;
  if (next === safe) return;
  safe = next;
  if (safe) closeOsd();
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
    { label: 'Arclight megnyitása', click: show },
    { type: 'separator' },
    ...trayInfo.profiles.map((p) => ({ label: p.name, type: 'radio', checked: p.id === trayInfo.current, click: () => send('tray', { profile: p.id }) })),
    { type: 'separator' },
    { label: 'Fények lekapcsolva', type: 'checkbox', checked: trayInfo.dark, click: () => send('tray', { dark: !trayInfo.dark }) },
    { label: 'Vészleállítás: minden gyári, és kilépés', accelerator: PANIC, click: panic },
    { label: 'Kilépés', click: () => app.quit() },
  ]));
}

/* ---------- Ablak ---------- */
// Az ablak ott és akkorában nyílik, ahol legutóbb bezártad, ha az a képernyő még megvan
const boundsFile = () => path.join(app.getPath('userData'), 'meret.json');
function savedBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    if (![b.x, b.y, b.width, b.height].every(Number.isInteger)) return null;
    const area = screen.getDisplayMatching(b).workArea, seen = Math.min(b.x + b.width, area.x + area.width) - Math.max(b.x, area.x);
    return seen > 200 && b.y >= area.y - 10 && b.y < area.y + area.height - 100 ? { x: b.x, y: b.y, width: Math.min(b.width, area.width), height: Math.min(b.height, area.height), max: b.max === true } : null;
  } catch { return null; }
}
let boundsTimer = null;
function keepBounds() {
  clearTimeout(boundsTimer);
  boundsTimer = setTimeout(() => { if (win && !win.isDestroyed() && !win.isMinimized()) try { fs.writeFileSync(boundsFile(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })); } catch { /* a következő mozdításkor újra */ } }, 500);
}
const BACK = '#17181b';
function createWindow(hidden) {
  const { max, ...bounds } = savedBounds() ?? { width: 1320, height: 900 };
  win = new BrowserWindow({
    ...bounds, minWidth: 760, minHeight: 560, show: false, backgroundColor: BACK, title: 'Arclight',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#c9ccd3', height: 48 }, // a fejléc a felület része, csak a három ablakgomb a Windowsé
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.removeMenu();
  if (max) win.once('show', () => win.maximize());
  for (const [e, on] of [['show', true], ['restore', true], ['maximize', true], ['focus', true], ['hide', false], ['minimize', false]]) win.on(e, () => send('shown', on)); // az esemény pillanatában az isVisible még a régit mondhatja
  for (const e of ['resize', 'move', 'maximize', 'unmaximize']) win.on(e, keepBounds);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('render-process-gone', () => { every('audio', false); win32?.audio.stop(); if (quitting) leave(); else win.reload(); });
  win.once('ready-to-show', () => { if (!hidden) win.show(); });
  // Az ablak sosem szűnik meg magától: előbb a felület befejezi az írást, és visszaadja a fényeket
  win.on('close', (e) => { e.preventDefault(); if (!quitting) { if (prefs.keepRunning && tray) win.hide(); else app.quit(); } });
  win.on('closed', () => { closeOsd(); app.quit(); });
  win.loadFile(path.join(__dirname, 'arclight.html'));
}

// Ctrl+Alt+Shift+K: gyári állapotba teszi az eszközöket, és kilép. Akkor is kilép, ha a felület nem válaszol.
const PANIC = 'Control+Alt+Shift+K';
let panicking = false;
function panicStart() {
  if (panicking) return false;
  panicking = quitting = true;
  globalShortcut.unregisterAll();
  setTimeout(leave, 32000);
  return true;
}
function panic() { if (panicStart()) send('panic'); }
ipcMain.on('panic-start', panicStart);
// A felület jelzi, ha végzett; ez indításkori (--reset) és gombos visszaállításnál is kiléptet
ipcMain.on('quit-ready', () => leave());
// Kilépés előtt a Bluetooth még visszakapcsolja, amit átmenetileg kikapcsolt; legfeljebb 8 másodpercig vár rá
let leaving = false;
function leave() {
  if (leaving) return;
  leaving = true;
  if (!btHost || !btWaiting.size) { app.exit(0); return; }
  btHost.postMessage({ cmd: 'abort' });
  const end = Date.now() + 8000, timer = setInterval(() => { if (btWaiting.size && Date.now() < end) return; clearInterval(timer); app.exit(0); }, 50);
}
app.on('second-instance', (_, args) => { if (args.includes('--reset')) panic(); else if (args.includes('--quit')) app.quit(); else if (win) show(); });
app.on('window-all-closed', () => app.quit());
// Kilépéskor a felület még visszaadja a fényeket a billentyűzetnek.
app.on('before-quit', (e) => {
  if (!win || win.isDestroyed()) return;
  e.preventDefault();
  if (quitting) return; // már folyamatban van, a felület kiléptet
  quitting = true;
  globalShortcut.unregisterAll();
  setTimeout(leave, 15000);
  send('quit');
});

// A Windows csak így írja a program nevét és ikonját az értesítésekre
function markShortcut() {
  const link = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Arclight.lnk');
  try { if (fs.existsSync(link) && shell.readShortcutLink(link).appUserModelId !== 'hu.arclight.app') shell.writeShortcutLink(link, 'update', { target: process.execPath, appUserModelId: 'hu.arclight.app' }); } catch (e) { console.error('Parancsikon:', e.message); }
}
// Ha a Feladatkezelőben kapcsolták ki az indítást, az a döntés marad érvényben. A bejegyzést csak akkor pótolja, ha hiányzik.
function checkAutostart() {
  if (!prefs.autostart) return;
  const mine = app.getLoginItemSettings({ args: ['--hidden'] }), item = mine.launchItems?.find((i) => i.name === 'hu.arclight.app');
  if (item && item.enabled === false) { prefs.autostart = false; try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch { /* legközelebb újra */ } } else if (!mine.openAtLogin) app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
}
app.whenReady().then(() => {
  loadPrefs();
  nativeTheme.themeSource = 'dark';
  if (process.platform === 'win32') { markShortcut(); checkAutostart(); }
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
    tray.setToolTip('Arclight');
    tray.on('click', show);
    drawTray();
  } catch (e) { tray = null; console.error('Nincs tálcaikon:', e); }
  globalShortcut.register(PANIC, panic);
  createWindow((process.argv.includes('--hidden') || process.argv.includes('--reset')) && !!tray);
  if (process.argv.includes('--reset')) setTimeout(leave, 45000);
  // Félbemaradt Bluetooth-javítás pótlása
  if (process.platform === 'win32' && fs.existsSync(btFile())) {
    let left = 20; const again = async () => { if (quitting || !fs.existsSync(btFile()) || --left < 0) return; await btCall('restore', []); setTimeout(again, 30000); }; // bejelentkezéskor az adapter még nem biztos, hogy él
    setTimeout(again, 4000);
  }
});

/* ---------- Kérések a felülettől ---------- */
const own = (e) => e.senderFrame === win?.webContents.mainFrame;
const handle = (channel, fn) => ipcMain.handle(channel, (e, arg) => { if (!own(e)) throw new Error('Tiltott kérés'); return fn(arg); });
ipcMain.on('watch', (e, what) => { if (own(e)) watch(what ?? {}); });
ipcMain.on('tray-info', (e, info) => { if (own(e)) { trayInfo = info; drawTray(); } });
// A képernyő- és hangmegosztás felhasználói mozdulathoz kötött; újraindításkor ezt a program adja meg.
ipcMain.on('resume', (e) => { if (own(e)) win.webContents.executeJavaScript("dispatchEvent(new Event('arclight-resume'))", true).catch(() => {}); });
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
let typing = Promise.resolve(); // két szöveg egymás után, nem összekeverve
handle('type', (text) => { if (safe) throw new Error('Védett játék fut, ezért most nem írok be szöveget.'); if (!win32) throw new Error('Szöveget csak Windowson tud beírni.'); const mine = typing.then(() => win32.typeText(String(text).slice(0, 5000), () => !!safe)); typing = mine.catch(() => {}); return mine; });
// Rövid felirat a képernyő sarkában, a játékok fölött is. Csak arra a másfél másodpercre létezik az ablak, és sosem kap fókuszt.
// Védett játékban csak külön kérésre jelenik meg, és ott sima, átlátszatlan ablakként: az áttetsző, átkattintható felső ablakokat figyelik a csalásvédelmek.
// A játékba soha nem épül be. Kizárólagos teljes képernyőn bármilyen ablak kidobhatja a játékot: ha ez egyszer megtörténik, megjegyzi, és ott többet nem próbálja.
let osd = null, osdTimer = null, osdNext = null, kicked = null;
const closeOsd = () => { clearTimeout(osdTimer); if (osd && !osd.isDestroyed()) osd.destroy(); osd = null; };
const kickedFile = () => path.join(app.getPath('userData'), 'teljes-kepernyo.json');
const kickedGames = () => { if (!kicked) try { kicked = new Set(JSON.parse(fs.readFileSync(kickedFile(), 'utf8'))); } catch { kicked = new Set(); } return kicked; };
// Mi van most elöl. A csalásvédelem szolgáltatása a játék bezárása után is futhat, ezért nem elég, hogy védett mód van:
// csak az számít védettnek, ha maga a játék, egy teljes képernyős ablak vagy egy ismeretlen program van előtérben.
let osdWhy = '';
function front() {
  let state = 0, window = 0, full = false, name = null;
  try { ({ state, window, full } = win32.screen()); name = win32.foregroundApp()?.toLowerCase() ?? null; } catch { /* Windows nélkül nincs mit nézni */ }
  return { state, window, name: name ?? '', guarded: !!safe && (full || state === 3 || (safe !== 'mindig' && (!name || !!games.protectedGame([name], safeSet.apps)))) };
}
// Kidobta-e a játékot a felirat? Ha igen, visszahozza, és megjegyzi
function watchKick(game) {
  for (const ms of [250, 700, 1300]) setTimeout(() => {
    if (kickedGames().has(game.name) || !win32.iconic(game.window)) return;
    kicked.add(game.name); try { fs.writeFileSync(kickedFile(), JSON.stringify([...kicked])); } catch { /* a munkamenetben akkor is él */ }
    closeOsd(); osdWhy = `A felirat kidobta a(z) ${game.name || 'játék'} programot a kizárólagos teljes képernyőből, ezért ott többet nem jelenik meg.`; if (!safe) win32.raise(game.window);
  }, ms);
}
async function showOsd(d) {
  const f = front(), game = f.state === 3 ? f : null, no = (why) => { osdWhy = why; closeOsd(); return false; };
  if (f.guarded && !d.games) return no(`Nem jelent meg, mert védett játék volt elöl (${f.name || safe}). A „Kijelzés védett játékban is” kapcsolóval engedélyezheted.`);
  if (game && kickedGames().has(game.name)) return no(`Nem jelent meg, mert a(z) ${game.name || 'játék'} kizárólagos teljes képernyőt használ, és korábban kidobta volna belőle. Állítsd a játékot keret nélkülire, aztán nyomd meg a Próba gombot.`);
  const solid = f.guarded; if (osd && osd.solid !== solid) closeOsd();
  osdNext = d;
  if (osd && !osd.ready) return true; // még töltődik: ha kész, úgyis a legutóbbit mutatja
  const W = solid ? 260 : 340, H = solid ? 72 : 104, area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())[game || solid ? 'bounds' : 'workArea'], gap = solid ? 34 : 14;
  const x = d.place?.endsWith('right') ? area.x + area.width - W - gap : d.place?.endsWith('left') ? area.x + gap : area.x + Math.round((area.width - W) / 2), y = d.place?.startsWith('top') ? area.y + gap : area.y + area.height - H - gap;
  clearTimeout(osdTimer);
  if (!osd) {
    osd = new BrowserWindow({ x, y, width: W, height: H, show: false, frame: false, transparent: !solid, ...(solid ? { backgroundColor: '#17181b' } : {}), resizable: false, movable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, roundedCorners: solid, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    osd.solid = solid; if (!solid) osd.setIgnoreMouseEvents(true); osd.setAlwaysOnTop(true, 'screen-saver');
    const mine = osd; mine.webContents.on('render-process-gone', () => { if (osd === mine) closeOsd(); }); mine.on('closed', () => { if (osd === mine) osd = null; });
    try { await mine.loadFile(path.join(__dirname, 'osd.html'), solid ? { hash: 'tomor' } : {}); } catch { if (osd === mine) closeOsd(); if (!mine.isDestroyed()) mine.destroy(); return false; }
    const g = front(); if (osd !== mine || (g.guarded && !osdNext.games) || g.guarded !== solid) { if (!mine.isDestroyed()) mine.destroy(); return false; }
    mine.ready = true;
    if (osdNext !== d) return showOsd(osdNext);
  }
  osd.setBounds({ x, y, width: W, height: H }); osd.showInactive();
  osd.setAlwaysOnTop(true, 'screen-saver'); osd.moveTop(); // egy szintén felül lévő játék fölé is; fókuszt ez sem vesz el
  if (game) watchKick(game);
  osdWhy = 'Legutóbb megjelent.';
  osd.webContents.executeJavaScript(`show(${JSON.stringify(d)})`).catch(() => {});
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => { osd?.webContents.executeJavaScript('hide()').catch(() => {}); osdTimer = setTimeout(closeOsd, 260); }, 1500);
  return true;
}
handle('osd', (d) => {
  if (!d || typeof d.title !== 'string') return false;
  if (d.test) { kickedGames().clear(); fs.rmSync(kickedFile(), { force: true }); } // a beállítás átkapcsolása mindent újra kipróbál
  const num = (v) => (Number.isFinite(v) ? v : -1);
  return showOsd({ title: d.title.slice(0, 60), text: String(d.text ?? '').slice(0, 60), icon: String(d.icon), tone: String(d.tone), count: num(d.count), level: num(d.level), value: num(d.value), place: String(d.place), games: d.games === true });
});
handle('osd-why', () => osdWhy);
let updating = false;
handle('update', async () => {
  if (process.platform !== 'win32') throw new Error('A frissítés a telepített Windows-programban működik.');
  if (updating) throw new Error('A frissítés már fut.');
  updating = true;
  try {
    const file = await updater.download({ current: app.getVersion(), fetch: (url, o) => net.fetch(url, { ...o, credentials: 'omit' }), dir: path.join(app.getPath('temp'), 'arclight-frissites'), progress: (x) => send('update', x) });
    // Csendben telepít, majd újraindítja a programot; addig ez szabályosan kilép, és visszaadja a fényeket
    await new Promise((ok, no) => {
      let child; const failed = (e) => no(new Error(`A letöltött telepítőt nem sikerült elindítani (${e.code ?? e.message}). Lehet, hogy a vírusirtó megfogta. Próbáld újra, vagy töltsd le a GitHubról.`));
      try { child = spawn(file, ['/S', '/RUN'], { detached: true, stdio: 'ignore' }); } catch (e) { failed(e); return; }
      child.once('error', failed); child.once('spawn', () => { child.unref(); ok(); });
    });
    setTimeout(() => app.quit(), 400);
  } finally { updating = false; }
});
// War Thunder-skinek. Beszerelni csak azt lehet, amit a felhasználó az imént a fájlválasztóban kijelölt.
const wtFile = () => path.join(app.getPath('userData'), 'warthunder.json');
let wtPicked = [];
const wtSaved = () => { try { return JSON.parse(fs.readFileSync(wtFile(), 'utf8')).root ?? null; } catch { return null; } };
const wtSave = (root) => { try { fs.writeFileSync(wtFile(), JSON.stringify({ root })); } catch { /* legközelebb újra megkeresi */ } };
handle('skins', async ({ cmd, root, replace, name }) => {
  if (cmd === 'pick') { wtPicked = (await dialog.showOpenDialog(win, { title: 'Melyik letöltött skint tegyem be?', defaultPath: app.getPath('downloads'), properties: ['openFile', 'multiSelections', 'dontAddToRecent'], filters: [{ name: 'Letöltött skin', extensions: ['zip', 'rar', '7z'] }], buttonLabel: 'Beszerelés' })).filePaths; return wtPicked; }
  if (cmd === 'folder') {
    const dir = (await dialog.showOpenDialog(win, { title: 'Hol van a War Thunder?', properties: ['openDirectory', 'dontAddToRecent'], buttonLabel: 'Ez az' })).filePaths[0]; if (!dir) return null;
    const hit = [dir, path.dirname(dir)].find(skins.isGame); if (!hit) throw new Error('Ebben a mappában nincs War Thunder. Azt válaszd, amelyikben a launcher.exe van.');
    wtSave(hit); return hit;
  }
  if (cmd === 'state') {
    const list = await skins.findGames({ libraries: games.steamLibraries(await games.steamPath()), saved: wtSaved() }), one = list.find((g) => g.root === root) ?? list[0]; if (root && one?.root === root) wtSave(root);
    return { root: one?.root ?? null, games: list.map(({ root: r, kind }) => ({ root: r, kind })), list: one ? skins.installed(one.root) : [] };
  }
  if (typeof root !== 'string' || !skins.isGame(root)) throw new Error('Nem találom a War Thundert. Válaszd ki újra a mappáját.');
  if (cmd === 'install') return skins.install(root, wtPicked, replace === true);
  if (cmd === 'remove') { if (!skins.installed(root).some((s) => s.name === name)) throw new Error('Ez a skin már nincs meg.'); return void await shell.trashItem(path.join(skins.folder(root), name)); }
  if (cmd === 'open') { fs.mkdirSync(skins.folder(root), { recursive: true }); const e = await shell.openPath(skins.folder(root)); if (e) throw new Error(e); return undefined; }
  if (cmd === 'run') { if (/[\\/]steamapps[\\/]/i.test(root)) return void await shell.openExternal(`steam://rungameid/${skins.STEAM_ID}`); const e = await shell.openPath(path.join(root, 'launcher.exe')); if (e) throw new Error(`Nem sikerült elindítani: ${e}`); return undefined; }
  throw new Error('Ismeretlen parancs.');
});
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
handle('hub-running', () => !!win32 && win32.processes().some((n) => HUB.includes(n.toLowerCase())));
handle('hub-close', () => new Promise((done) => { if (process.platform !== 'win32') done(); else execFile('taskkill', ['/F', ...HUB.flatMap((n) => ['/IM', n])], { windowsHide: true }, () => done()); }));
// Más programok, amelyek ugyanennek az egérnek a fényét írják. A Logitech LampArray szolgáltatását a Windows Update telepíti, a G HUB nélkül is fut.
const LAMP = 'logi_lamparray_service', LIGHTING = 'HKCU\\Software\\Microsoft\\Lighting', RIVALS = { 'openrgb.exe': 'OpenRGB', 'signalrgb.exe': 'SignalRGB', 'signalrgblauncher.exe': 'SignalRGB', 'artemis.ui.windows.exe': 'Artemis', 'lightingservice.exe': 'ASUS Aura' };
const run = (file, args) => new Promise((done) => execFile(file, args, { windowsHide: true, timeout: 90000 }, (e, out) => done({ ok: !e, out: String(out ?? '') })));
const lampRuns = () => win32.processes().some((n) => n.toLowerCase() === `${LAMP}.exe`);
const number = async (key, name) => { const m = new RegExp(`${name}\\s+REG_DWORD\\s+0x([0-9a-f]+)`, 'i').exec((await run('reg', ['query', key, '/v', name])).out); return m ? parseInt(m[1], 16) : null; };
const LAMP_KEY = `HKLM\\SYSTEM\\CurrentControlSet\\Services\\${LAMP}`;
// A Windows beállítását percenként egyszer olvassa újra, és játék közben egyáltalán nem indít hozzá programot
let lighting = { at: 0, on: true }, asking = null;
async function lightRivals() {
  if (!win32) return { names: [], lamp: false, dynamic: false };
  const names = win32.processes().map((n) => RIVALS[n.toLowerCase()]).filter(Boolean), lamp = lampRuns();
  if (lamp && !safe && Date.now() - lighting.at > 60000) await (asking ??= number(LIGHTING, 'AmbientLightingEnabled').then((v) => { lighting = { at: Date.now(), on: v !== 0 }; }).finally(() => { asking = null; })); // az érték hiányában a Windows alapból bekapcsolva tartja
  return { names: [...new Set(names)], lamp, dynamic: lamp && lighting.on };
}
handle('light-rivals', lightRivals);
// Az eredeti állapot feljegyzése: a visszakapcsolás pontosan azt állítja vissza, amit a program változtatott meg
const lightFile = () => path.join(app.getPath('userData'), 'windows-fenyek.json');
const lightWas = () => { try { return JSON.parse(fs.readFileSync(lightFile(), 'utf8')) ?? {}; } catch { return {}; } };
handle('light-rival-fix', async (step) => {
  if (!win32) throw new Error('Ez csak Windowson működik.');
  const reg = async (args) => { lighting.at = 0; if (!(await run('reg', args)).ok) throw new Error('A beállítást nem sikerült átírni. Kapcsold át kézzel: Gépház, Személyre szabás, Dinamikus megvilágítás.'); };
  const put = (v) => reg(['add', LIGHTING, '/v', 'AmbientLightingEnabled', '/t', 'REG_DWORD', '/d', String(v), '/f']);
  // Szolgáltatáshoz rendszergazdai engedély kell: a Windows megkérdezi
  const service = (what) => run('powershell', ['-NoProfile', '-Command', `Start-Process cmd -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '/d /c ${what}'`]);
  const was = lightWas(), keep = () => { if (Object.keys(was).length) fs.writeFileSync(lightFile(), JSON.stringify(was)); else fs.rmSync(lightFile(), { force: true }); };
  if (step === 'windows') { if (!('dynamic' in was)) { was.dynamic = await number(LIGHTING, 'AmbientLightingEnabled'); keep(); } return void await put(0); }
  if (step === 'service') {
    if (!('start' in was)) { was.start = await number(LAMP_KEY, 'Start') ?? 2; keep(); }
    await service(`sc stop ${LAMP} & sc config ${LAMP} start= disabled`);
    for (let i = 0; i < 20 && lampRuns(); i++) await new Promise((r) => setTimeout(r, 250));
    if (lampRuns()) throw new Error('A szolgáltatás még fut. Ha a Windows engedélyt kért, fogadd el, és próbáld újra.');
    return undefined;
  }
  if (step !== 'undo') throw new Error('Ismeretlen lépés.');
  if (!Object.keys(was).length) Object.assign(was, { dynamic: 1, start: 2 }); // a 3.3.1 még nem jegyezte fel
  if ('start' in was) {
    if (await number(LAMP_KEY, 'Start') === 4 && was.start !== 4) {
      await service(`sc config ${LAMP} start= ${was.start === 3 ? 'demand' : 'auto'} & sc start ${LAMP}`);
      if (await number(LAMP_KEY, 'Start') === 4) throw new Error('A Logitech fényszolgáltatásának visszakapcsolásához a Windows engedélye kell. Próbáld újra, és fogadd el a kérdést.');
    }
    delete was.start; keep();
  }
  if ('dynamic' in was) { if (was.dynamic === null) await reg(['delete', LIGHTING, '/v', 'AmbientLightingEnabled', '/f']); else await put(was.dynamic); delete was.dynamic; keep(); }
  return undefined;
});
handle('mic', (want) => (win32 ? win32.mic([1, 2].includes(want) ? want : 0) : 2));
// A Bluetooth külön folyamatban él. Ha egy illesztőprogram nem válaszol, ezt a folyamatot cseréli le, a program megy tovább.
let btHost = null, btNext = 0;
const btWaiting = new Map(), BT_LIMIT = new Map([['snapshot', 20000], ['log', 5000], ['output', 10000], ['search', 45000], ['repair', 180000], ['pad', 420000], ['pair', 240000]]), btFile = () => path.join(app.getPath('userData'), 'bluetooth-vissza.json');
function btStop(text) {
  if (btHost && !quitting) setTimeout(() => { if (!quitting && fs.existsSync(btFile())) btCall('restore', []); }, 3000); // amit közben kikapcsolt, azt az új folyamat visszakapcsolja
  const p = btHost; btHost = null; p?.kill(); for (const [id, w] of btWaiting) { clearTimeout(w.timer); btWaiting.delete(id); w.done({ error: text }); } }
function btCall(cmd, args) {
  if (quitting) return Promise.resolve({ error: 'A program épp kilép.' });
  if (!btHost) {
    const host = btHost = utilityProcess.fork(path.join(__dirname, 'bt-host.cjs'), [btFile()], { serviceName: 'Arclight Bluetooth', stdio: 'ignore' });
    host.on('message', ({ id, ...reply }) => { if (reply.code) { send('bt-code', reply.code); return; } if (reply.stage) { send('bt-stage', reply.stage); return; } const w = btWaiting.get(id); if (w) { clearTimeout(w.timer); btWaiting.delete(id); w.done(reply); } });
    host.on('exit', () => { if (btHost === host) btStop('A Bluetooth-modul leállt, újraindítom. Próbáld újra.'); });
  }
  return new Promise((done) => {
    const id = ++btNext, limit = BT_LIMIT.get(cmd) ?? 120000, job = { done };
    // Ha egy korábbi művelet még dolgozik, ez csak a sorára vár: olyankor nem számít lefagyásnak
    const late = () => { if ([...btWaiting.keys()].some((x) => x < id)) job.timer = setTimeout(late, limit); else btStop('A Bluetooth-illesztőprogram nem válaszol. A modult újraindítottam, próbáld újra.'); };
    job.timer = setTimeout(late, limit); btWaiting.set(id, job); btHost.postMessage({ id, cmd, args });
  });
}
handle('bt', ({ cmd, args }) => {
  if (process.platform !== 'win32') return { error: 'A Bluetooth-kezelés csak Windowson működik.' };
  if (cmd === 'cancel' || cmd === 'skip') { btHost?.postMessage({ cmd }); return { value: true }; }
  const list = Array.isArray(args) ? args : []; // az első paraméter eszközcím, idő, kapcsoló vagy végpont; más nem jut tovább
  if (['connect', 'disconnect', 'pair', 'forget', 'calls', 'repair', 'off'].includes(cmd) && !/^[0-9a-f]{12}$/i.test(list[0])) return { error: 'Hibás eszközcím.' };
  if (cmd === 'padColor') {
    if (!/^[0-9a-f]{12}$/i.test(list[0]) || !Number.isInteger(list[1])) return { error: 'Hibás szín.' };
    if (safe) return { value: 'safe' };
    if (win32?.processes().some((n) => n.toLowerCase() === 'ds4windows.exe')) return { value: 'ds4windows' }; // ő maga kezeli a fénysávot
  }
  if (cmd === 'pad' && list[0] && !/^[0-9a-f]{12}$/i.test(list[0])) return { error: 'Hibás eszközcím.' };
  return btCall(String(cmd), list.slice(0, 2));
});
handle('outputs', () => win32?.audio.outputs() ?? []);
handle('displays', () => screen.getAllDisplays().map((d, i) => ({ id: d.id, name: `${i + 1}. képernyő (${d.size.width}×${d.size.height})`, primary: d.id === screen.getPrimaryDisplay().id })));
handle('prefs', (change) => {
  for (const k of Object.keys(prefs)) if (typeof change?.[k] === 'boolean') prefs[k] = change[k];
  if (change) {
    fs.writeFileSync(prefsFile(), JSON.stringify(prefs));
    if ('autostart' in change && process.platform === 'win32') app.setLoginItemSettings({ openAtLogin: prefs.autostart, args: ['--hidden'] });
  }
  return { ...prefs, native: !!win32, reset: panicking || process.argv.includes('--reset'), quitting: quitting && !panicking, shown: !!win?.isVisible() && !win.isMinimized(), panicKey: panicking || globalShortcut.isRegistered(PANIC), broken: process.platform === 'win32' && !win32, version: app.getVersion() };
});
