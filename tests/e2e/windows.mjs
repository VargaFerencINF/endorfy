// Valódi Windowson fut: csendben telepít, elindítja a programot, kipróbálja a natív részeket, majd eltávolítja.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import dgram from 'node:dgram';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) { console.log('ok:', what); return; } await sleep(500); } throw new Error(`Nem teljesült: ${what}`); };
const setup = path.resolve('dist', readdirSync('dist').find((f) => /^Arclight.*\.exe$/.test(f)));
const dir = path.join(process.env.LOCALAPPDATA, 'Programs', 'Arclight'), exe = path.join(dir, 'Arclight.exe');

const screen = (file) => execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${file}')`]);
const running = () => execFileSync('tasklist', ['/FI', 'IMAGENAME eq Arclight.exe', '/NH'], { encoding: 'utf8' }).includes('Arclight.exe');
// A telepítő ablaka képernyőképhez, aztán csendes telepítés
const wizard = spawn(setup, [], { stdio: 'ignore' }); await sleep(9000); screen('dist/telepito.png'); wizard.kill(); await sleep(1000);
// Átköltözés a régi névről: a valódi Kopogó 3.0.0 fut, van benne saját profil és automatikus indítás; a frissítés mindent megőriz
const oldExe = path.join(process.env.LOCALAPPDATA, 'Programs', 'Kopogo', 'Kopogo.exe'), oldSetup = path.join(os.tmpdir(), 'kopogo-3.0.0.exe');
execFileSync('curl', ['-fsSL', '--retry', '5', '--retry-all-errors', '-o', oldSetup, 'https://github.com/VargaFerencINF/endorfy/releases/download/v3.0.0/Kopogo-telepito-3.0.0.exe']);
execFileSync(oldSetup, ['/S']); await until('a régi Kopogó települt', () => existsSync(oldExe));
const oldApp = spawn(oldExe, ['--remote-debugging-port=9334'], { stdio: 'ignore' }); let oldBrowser;
await until('a régi elindult', async () => { try { oldBrowser = await chromium.connectOverCDP('http://127.0.0.1:9334'); return oldBrowser.contexts()[0].pages().length > 0; } catch { return false; } });
const oldPage = oldBrowser.contexts()[0].pages()[0]; await oldPage.getByRole('button', { name: 'Átnevezés', exact: true }).click(); await oldPage.locator('dialog input').fill('Megőrzött'); await oldPage.locator('dialog').getByRole('button', { name: 'Átnevezés' }).click(); await sleep(800);
await oldPage.evaluate(() => desktop.prefs({ autostart: true })); await oldBrowser.close().catch(() => {});
execFileSync(setup, ['/S', '/RUN'], { stdio: 'inherit' });
await until('telepítve', () => existsSync(exe)); await until('átköltözés után magától elindult', running);
await until('a régi program kilépett', () => oldApp.exitCode !== null || oldApp.signalCode !== null); assert.equal(oldApp.exitCode, 0, 'a régi szabályosan lépett ki'); assert.ok(!existsSync(oldExe), 'a régi program eltűnt');
await sleep(3000); const runKey = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'], { encoding: 'utf8' }); assert.match(runKey, /Arclight\.exe/); assert.doesNotMatch(runKey, /Kopogo\.exe/); console.log('ok: az automatikus indítás is átköltözött');
spawn(exe, ['--quit'], { stdio: 'ignore' }); await until('kilépett', () => !running());
// A 2.6.0 modja egy korábbi telepítésből: az első indításnak ki kell vennie
const oldGame = mkdtempSync(path.join(os.tmpdir(), 'wot-')), oldMod = path.join(oldGame, 'mods', '2.4.2.2', 'kopogo.lights_1.0.0.wotmod');
mkdirSync(path.dirname(oldMod), { recursive: true }); writeFileSync(oldMod, 'x'); writeFileSync(path.join(oldGame, 'paths.xml'), '<Path>./mods/2.4.2.2</Path>');
const center = path.join(process.env.ProgramData, 'Wargaming.net', 'GameCenter'); mkdirSync(center, { recursive: true }); writeFileSync(path.join(center, 'preferences.xml'), `<a><working_dir>${oldGame}</working_dir></a>`);
const app = spawn(exe, ['--remote-debugging-port=9333'], { stdio: 'inherit' });
let browser;
await until('elindult', async () => { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); return browser.contexts()[0].pages().length > 0; } catch { return false; } });
const page = browser.contexts()[0].pages()[0], errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const prefs = await page.evaluate(() => desktop.prefs());
console.log(prefs);
assert.equal(prefs.native, true, 'a natív modul betöltődött');
assert.equal(await page.evaluate(() => document.getElementById('profile').selectedOptions[0].text), 'Megőrzött'); console.log('ok: a régi profil megmaradt'); await page.evaluate(() => desktop.prefs({ autostart: false }));
// Kijelzés a képernyőn: megjelenik, aztán az ablaka is megszűnik
assert.equal(await page.evaluate(() => desktop.osd({ title: '1600 DPI', icon: 'dpi', tone: '#1ee66e', count: 4, level: 2, place: 'bottom', test: true })), true); await sleep(700); screen('dist/kijelzes.png');
const windows = () => browser.contexts()[0].pages().filter((p) => p.url().includes('osd.html')).length; await until('a kijelzés eltűnt', () => windows() === 0);
// Valódi kattintás: a Windows csak ennek engedi, hogy egy háttérből indított ablak előre kerüljön
const clickFront = () => execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -Namespace N -Name K -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);'; [N.K]::SetCursorPos(300,200); [N.K]::mouse_event(2,0,0,0,[UIntPtr]::Zero); Start-Sleep -m 60; [N.K]::mouse_event(4,0,0,0,[UIntPtr]::Zero)`]);
// Teljes képernyős „játék” fölött is látszik, és a játék nem veszít fókuszt: egy mindent fedő, legfelső piros ablak figyeli, elvették-e tőle
const lost = path.join(process.env.TEMP, 'jatek-fokusz.txt'), pixel = path.join(process.env.TEMP, 'jatek-keppont.txt');
const fullscreen = spawn('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $f=New-Object Windows.Forms.Form; $f.FormBorderStyle='None'; $f.WindowState='Maximized'; $f.TopMost=$true; $f.BackColor='Red';
  $f.Add_Shown({ $f.Activate(); Add-Content '${lost}' 'fut' }); $f.Add_Activated({ Add-Content '${lost}' 'aktiv' }); $f.Add_Deactivate({ Add-Content '${lost}' 'elvesztette' }); $f.Add_SizeChanged({ if ($f.WindowState -eq 'Minimized') { Add-Content '${lost}' 'lekicsinyitve' } });
  $t=New-Object Windows.Forms.Timer; $t.Interval=14000; $t.Add_Tick({ $f.Close() }); $t.Start(); [Windows.Forms.Application]::Run($f)`], { stdio: 'ignore' });
await until('a teljes képernyős ablak kint van', () => existsSync(lost) && readFileSync(lost, 'utf8').includes('fut')); await sleep(600); clickFront(); await sleep(700);
const focusLog = readFileSync(lost, 'utf8'); console.log('fókusznapló:', focusLog.trim().split(/\s+/).join(' ')); assert.ok(focusLog.lastIndexOf('aktiv') > focusLog.lastIndexOf('elvesztette'), 'a játék van elöl'); assert.equal(await page.evaluate(() => desktop.osd({ title: '800 DPI', icon: 'dpi', tone: '#1ee66e', count: 3, level: 1, place: 'bottom' })), true); await sleep(600); screen('dist/jatek-folott.png');
execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Drawing; $b=[Drawing.Bitmap]::FromFile((Resolve-Path 'dist/jatek-folott.png')); $n=0; for($x=[int]($b.Width/2)-120;$x -lt $b.Width/2+120;$x+=6){for($y=$b.Height-170;$y -lt $b.Height-10;$y+=6){$c=$b.GetPixel($x,$y); if($c.R -lt 90 -and $c.G -lt 90){$n++}}}; $r=$b.GetPixel(40,40); Set-Content '${pixel}' "$n $($r.R)"`]);
const [darkDots, corner] = readFileSync(pixel, 'utf8').trim().split(' ').map(Number); assert.ok(corner > 200, 'a piros ablak fed mindent'); assert.ok(darkDots > 60, `a felirat a játék fölött van (${darkDots})`); assert.equal(readFileSync(lost, 'utf8'), focusLog, 'a játék nem vesztett fókuszt'); console.log('ok: a felirat a teljes képernyős ablak fölött látszik, fókusz elvétele nélkül'); fullscreen.kill(); await until('a felirat a játék fölül is eltűnt', () => windows() === 0);
await until('a régi World of Tanks modot kivette', () => !existsSync(oldMod));

const fake = (await build({ entryPoints: ['tests/helpers/fake.js'], bundle: true, write: false, format: 'iife', globalName: 'Fake' })).outputFiles[0].text;
await page.addInitScript(`${fake};window.dev=new Fake.FakeDevice({productId:0x76});dev.collections=[{usagePage:0xff1c}];const hid=new EventTarget();hid.getDevices=async()=>[dev];Object.defineProperty(navigator,'hid',{value:hid});`);
await page.reload();
await page.getByText('Thock csatlakoztatva').waitFor();
const click = (name) => page.getByRole('button', { name, exact: true }).click();

// Leütés, amelyet egy másik program kap: mégis fel kell villannia
await click('Élő effekt'); await click('Utánfény');
const notepad = spawn('notepad.exe', { stdio: 'ignore' });
await sleep(4000);
const keys = (text) => execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; $w=New-Object -ComObject WScript.Shell; [void]$w.AppActivate(${notepad.pid}); Start-Sleep -m 500; [System.Windows.Forms.SendKeys]::SendWait('${text}')`]);
await page.evaluate(() => { window.got = []; desktop.onKeys((k) => window.got.push(...k.down)); });
await until('más programban leütött billentyűt is észrevesz', async () => { keys('qqqqqqqqqq'); return page.evaluate(() => got.includes(0x14)); });

// Zenevillogás: egy másik program hangját hallja a kimenetről, képernyőmegosztás nélkül
await click('Zenevillogás'); await sleep(2500);
const outputs = await page.evaluate(() => desktop.outputs());
console.log('kimenetek:', outputs.map((o) => o.name));
if (process.env.EXPECT_SOUND) assert.ok(outputs.length, 'van virtuális hangkártya');
if (outputs.length) {
  const wav = Buffer.alloc(44 + 48000 * 4 * 2); // 2 mp: fél másodpercenként egy dobbanás
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); [[16, 16, 4], [1, 20, 2], [2, 22, 2], [48000, 24, 4], [192000, 28, 4], [4, 32, 2], [16, 34, 2]].forEach(([v, at, n]) => wav.writeUIntLE(v, at, n)); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  for (let i = 0; i < 96000; i++) { const t = (i % 24000) / 48000, v = Math.round(20000 * Math.exp(-t / 0.08) * Math.sin(2 * Math.PI * 80 * t)); wav.writeInt16LE(v, 44 + i * 4); wav.writeInt16LE(v, 46 + i * 4); }
  writeFileSync('dist/dob.wav', wav);
  const player = spawn('powershell', ['-NoProfile', '-Command', `(New-Object System.Media.SoundPlayer '${path.resolve('dist/dob.wav')}').PlayLooping(); Start-Sleep 60`], { stdio: 'ignore' });
  const peak = () => page.evaluate(async () => { let top = 0; for (let i = 0; i < 40; i++) { top = Math.max(top, document.getElementById('music-level')?.value ?? 0); await new Promise((r) => setTimeout(r, 50)); } return top; });
  await until('hallja a másik program hangját', async () => (await peak()) > 0.5);
  const flashes = await page.evaluate(async () => { let n = 0, high = false; const end = performance.now() + 4000; while (performance.now() < end) { const v = (dev.live ?? []).reduce((a, b) => a + b, 0) / 312; if (v > 70 && !high) { n++; high = true; } if (v < 35) high = false; await new Promise((r) => setTimeout(r, 15)); } return n; });
  console.log('villanás 4 mp alatt (120 BPM):', flashes); assert.ok(flashes >= 5 && flashes <= 10);
  await page.getByLabel('Hangforrás').selectOption({ value: `out:${outputs[0].id}` });
  await until('a kézzel választott kimenetet is hallja', async () => (await peak()) > 0.5);
  player.kill(); await sleep(1500); assert.ok((await peak()) < 0.05, 'csendben elhallgat');
  await page.getByLabel('Hangforrás').selectOption('auto');
}
await click('Utánfény');

// Okos billentyű: F13-ra szöveget ír a Jegyzettömbbe
await click('Kiosztás'); await page.locator('.key[data-id="15"]').click(); await click('Okos billentyű');
await page.getByLabel('Mit csináljon').selectOption('text'); await page.getByLabel('Beírandó szöveg').fill('Őrült írógép'); await page.locator('h1').click();
await click('Automatika'); await sleep(1500);
await page.screenshot({ path: 'dist/arclight.png' });
await page.evaluate(() => { window.fired = 0; desktop.onHotkey(() => { window.fired++; }); });
// Alacsony szintű leütés, ahogy egy valódi billentyűzettől érkezne (a SendKeys nem váltja ki a gyorsbillentyűket)
const press = (vk, mods = []) => execFileSync('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(`Add-Type -Namespace N -Name K -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);'; $w=New-Object -ComObject WScript.Shell; [void]$w.AppActivate(${notepad.pid}); Start-Sleep -m 500; ${mods.map((m) => `[N.K]::keybd_event(${m},0,0,[UIntPtr]::Zero);`).join(' ')} [N.K]::keybd_event(${vk},0x64,0,[UIntPtr]::Zero); Start-Sleep -m 60; [N.K]::keybd_event(${vk},0x64,2,[UIntPtr]::Zero); ${mods.map((m) => `[N.K]::keybd_event(${m},0,2,[UIntPtr]::Zero);`).join(' ')}`, 'utf16le').toString('base64')], { stdio: 'inherit' });
press(0x7c); await sleep(1500);
console.log('F13 jelzés megérkezett:', await page.evaluate(() => fired), '| üzenet:', await page.locator('#toast').textContent());
screen('dist/asztal.png');
await page.evaluate(() => desktop.type(' közvetlen').then(() => console.log('ok'), (e) => { window.typeError = e.message; }));
console.log('közvetlen beírás hibája:', await page.evaluate(() => window.typeError));
keys('^a^c'); await sleep(500);
const clip = execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard'], { encoding: 'utf8' });
console.log('Jegyzettömb:', clip.trim());
assert.match(clip, /Őrült írógép/, 'az okos billentyű beírta a szöveget');
// Játékfények: utánzott Steam- és WRC-mappa, a játékok helyett a teszt küldi az adatot
const steam = mkdtempSync(path.join(os.tmpdir(), 'játék őű-')), cfg = path.join(steam, 'steamapps', 'common', 'Counter-Strike Global Offensive', 'game', 'csgo', 'cfg');
mkdirSync(cfg, { recursive: true });
execFileSync('reg', ['add', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath', '/t', 'REG_SZ', '/d', steam.replaceAll('\\', '/'), '/f']);
const wrc = path.join(execFileSync('powershell', ['-NoProfile', '-Command', "[Environment]::GetFolderPath('MyDocuments')"], { encoding: 'utf8' }).trim(), 'My Games', 'WRC', 'telemetry');
mkdirSync(wrc, { recursive: true }); writeFileSync(path.join(wrc, 'config.json'), '{"schema":2,"udp":{"packets":[]}}');
const led = (id) => page.evaluate((i) => [...(dev.live ?? new Uint8Array(999)).subarray((125 - i) * 3, (125 - i) * 3 + 3)], id);
await click('Játékfények'); await click('Counter-Strike 2 bekapcsolása');
await until('a CS2 beállítófájlja a helyére került', () => existsSync(path.join(cfg, 'gamestate_integration_kopogo.cfg')));
const token = readFileSync(path.join(cfg, 'gamestate_integration_kopogo.cfg'), 'utf8').match(/"token" "(\w+)"/)[1];
const cs2 = (health) => fetch('http://127.0.0.1:38271', { method: 'POST', body: JSON.stringify({ auth: { token }, provider: { steamid: '1' }, player: { steamid: '1', team: 'CT', activity: 'playing', state: { health } } }) });
await until('a CS2 életereje látszik a billentyűzeten', async () => { assert.equal((await cs2(100)).status, 200); await sleep(200); return (await led(12))[1] > 200; });
await until('sérülésre fogy a sáv', async () => { await cs2(50); await sleep(200); return Math.max(...await led(12)) < 40; });
await click('EA SPORTS WRC bekapcsolása');
await until('a WRC beállítása a helyére került', () => JSON.parse(readFileSync(path.join(wrc, 'config.json'), 'utf8')).udp.packets.length === 1);
const udp = dgram.createSocket('udp4'), lap = Buffer.alloc(31); [1, 7000, 8000, 40, 1, 0, 0].forEach((v, i) => lap.writeFloatLE(v, i * 4)); lap[28] = 4;
await until('a WRC fokozata látszik a számsoron', async () => { for (let i = 0; i < 6; i++) { udp.send(lap, 38272, '127.0.0.1'); await sleep(50); } return (await led(25)).every((v) => v === 255); });
udp.close();
// World of Tanks: mod nélkül, a játék hangjából. A „játék” egy átnevezett ping, a hangot a teszt adja.
await click('World of Tanks bekapcsolása');
const tankExe = path.join(steam, 'WorldOfTanks.exe'); copyFileSync('C:\\Windows\\System32\\PING.EXE', tankExe);
const tankGame = spawn(tankExe, ['-n', '90', '127.0.0.1'], { stdio: 'ignore' });
await until('a World of Tanks indulását észreveszi', () => page.getByText('mert fut: worldoftanks.exe').isVisible());
if (outputs.length) {
  await until('hallja a játékot', () => page.getByText('Hallom a játékot.').isVisible());
  const booms = spawn('powershell', ['-NoProfile', '-Command', `(New-Object System.Media.SoundPlayer '${path.resolve('dist/dob.wav')}').PlayLooping(); Start-Sleep 40`], { stdio: 'ignore' });
  await until('dörrenésre lő a tank', () => page.evaluate(async () => { for (let i = 0; i < 60; i++) { if (Math.max(...(dev.live ?? [0]).slice((125 - 52) * 3, (125 - 52) * 3 + 3)) > 200) return true; await new Promise((r) => setTimeout(r, 20)); } return false; }));
  booms.kill();
}
tankGame.kill(); await until('a játék után a fények visszaállnak', () => page.getByText('Várom a játékot.').first().isVisible());
await click('World of Tanks kikapcsolása');
await click('Counter-Strike 2 kikapcsolása'); await until('kikapcsoláskor eltűnik a beállítófájl', () => !existsSync(path.join(cfg, 'gamestate_integration_kopogo.cfg')));

// A látható ablakban a kisképek és a billentyűzet rajza is él
await page.getByRole('button', { name: 'Fények', exact: true }).click(); await page.getByRole('button', { name: 'Beépített effekt', exact: true }).click();
await until('a kisképek kirajzolódtak', () => page.evaluate(() => { const c = [...document.querySelectorAll('#panel canvas')].filter((x) => { const r = x.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }); return c.length > 3 && c.every((x) => x.getContext('2d').getImageData(0, 0, x.width, x.height).data.some((v) => v)); }));
await page.getByRole('button', { name: 'Játékfények', exact: true }).click(); // a további próbák ezt az oldalt nézik

// Bluetooth-modul: betöltődik a külön folyamatában, adapter nélkül is értelmesen válaszol; a hangkimenet és a mikrofon valóban vált
const bt = (cmd, ...args) => page.evaluate(([c, a]) => desktop.bt(c, a), [cmd, args]);
const snap = await bt('snapshot'); console.log('bluetooth:', JSON.stringify(snap).slice(0, 300)); assert.ok(!snap.error, snap.error); assert.ok([0, 1, 2, 3].includes(snap.value.power), `rádió: ${snap.value.power}`);
if (!snap.value.adapter) { assert.match((await bt('search', 1)).error, /adapter/); assert.match((await bt('pad', '', '')).error, /adapter/); assert.match((await bt('off', 'x')).error, /Hibás/); assert.equal((await bt('padColor', 'a1b2c3d4e5f6', 128)).value, false, 'nincs ilyen kontroller'); assert.match((await bt('padColor', 'a1b2c3d4e5f6', 'x')).error, /Hibás/); assert.equal((await bt('diagnose', '')).value[0].state, 'bad'); }
assert.equal((await bt('restore')).value, true, 'nincs mit visszakapcsolni'); assert.match((await bt('connect', 'x;y')).error, /Hibás/); assert.match((await bt('constructor')).error, /Ismeretlen/); console.log('ok: a Bluetooth-modul él');
if (outputs.length > 1) {
  const main = async () => (await page.evaluate(() => desktop.outputs())).find((o) => o.main).id, first = await main(), other = outputs.find((o) => o.id !== first).id;
  assert.equal((await bt('output', other)).value, true); await until('a hangkimenet átváltott', async () => (await main()) === other); await bt('output', first); await until('a hangkimenet visszaváltott', async () => (await main()) === first);
}
const mic = (w) => page.evaluate((x) => desktop.mic(x), w); if (await mic(0) !== 2) { assert.equal(await mic(1), 1); assert.equal(await mic(0), 1); assert.equal(await mic(2), 0); console.log('ok: a mikrofon némítható'); } else console.log('nincs mikrofon a próbagépen');

// Fényvetélytársak: a lekérdezés működik, a Windows-beállítás ki- és visszakapcsol
const lamp = () => execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Lighting', '/v', 'AmbientLightingEnabled'], { encoding: 'utf8' }), rivals = await page.evaluate(() => desktop.lightRivals());
assert.deepEqual(rivals, { names: [], lamp: false, dynamic: false }); execFileSync('reg', ['add', 'HKCU\\Software\\Microsoft\\Lighting', '/v', 'AmbientLightingEnabled', '/t', 'REG_DWORD', '/d', '1', '/f']); await page.evaluate(() => desktop.lightRivalFix('windows')); assert.match(lamp(), /0x0/); await page.evaluate(() => desktop.lightRivalFix('undo')); assert.match(lamp(), /0x1/); console.log('ok: a Dinamikus megvilágítás átkapcsolható');

// War Thunder: megtalálja a gépen, és ékezetes zipből, 7z-ből, csomagból is a helyére teszi a skint
const wt = path.join(process.env.LOCALAPPDATA, 'WarThunder'), src = mkdtempSync(path.join(process.env.TEMP, 'skin-')), blk = 'replace_tex{ from:t="a_c*" to:t="a.dds" }'; mkdirSync(path.join(wt, 'win64'), { recursive: true }); writeFileSync(path.join(wt, 'win64', 'aces.exe'), '');
const wtState = await page.evaluate(() => desktop.skins('state')); assert.equal(wtState.root?.toLowerCase(), wt.toLowerCase()); assert.deepEqual(wtState.list, []);
const skinLib = (await import('../../desktop/skins.cjs')).default; for (const n of ['Tigris téli őszi', 'Hetes']) { mkdirSync(path.join(src, n)); writeFileSync(path.join(src, n, 'germ_tiger.blk'), blk); writeFileSync(path.join(src, n, 'a.dds'), 'x'); writeFileSync(path.join(src, n, 'rossz.exe'), 'x'); }
execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${path.join(src, 'Tigris téli őszi')}' -DestinationPath '${path.join(src, 'ékezetes.zip')}'`]); execFileSync('C:\\Program Files\\7-Zip\\7z.exe', ['a', path.join(src, 'hetes.7z'), path.join(src, 'Hetes')], { stdio: 'ignore' });
const put = await skinLib.install(wt, [path.join(src, 'ékezetes.zip'), path.join(src, 'hetes.7z')]); console.log('skinek:', JSON.stringify(put)); assert.deepEqual([put.done.map((d) => d.name).sort(), put.failed], [['Hetes', 'Tigris téli őszi'], []]);
assert.deepEqual(readdirSync(path.join(wt, 'UserSkins', 'Tigris téli őszi')).sort(), ['a.dds', 'germ_tiger.blk']); assert.equal((await page.evaluate((root) => desktop.skins('state', { root }), wt)).list.length, 2);
await page.evaluate((root) => desktop.skins('remove', { root, name: 'Hetes' }), wt); assert.equal(existsSync(path.join(wt, 'UserSkins', 'Hetes')), false); assert.match(await page.evaluate((root) => desktop.skins('remove', { root, name: '..' }).then(() => 'törölte', (e) => e.message), wt), /már nincs meg/); console.log('ok: a War Thunder-skinek a helyükre kerülnek');

// A G HUB futását észreveszi
assert.equal(await page.evaluate(() => desktop.hubRunning()), false);
const hubExe = path.join(steam, 'lghub_agent.exe'); copyFileSync('C:\\Windows\\System32\\PING.EXE', hubExe); spawn(hubExe, ['-n', '60', '127.0.0.1'], { stdio: 'ignore' });
await until('a G HUB futását észreveszi', () => page.evaluate(() => desktop.hubRunning()));
await page.evaluate(() => desktop.hubClose()); await until('a G HUB-ot bezárja', async () => !(await page.evaluate(() => desktop.hubRunning())));

// Kattintás másik programban, majd védett mód: egy csalásvédelem nevű folyamat alatt a figyelésnek meg kell állnia
await page.evaluate(() => { window.clicks = 0; desktop.onClick(() => { window.clicks++; }); });
const tap = () => execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -Namespace N -Name M -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);'; [N.M]::mouse_event(8,0,0,0,[UIntPtr]::Zero); Start-Sleep -m 80; [N.M]::mouse_event(16,0,0,0,[UIntPtr]::Zero)`]);
await until('az egérkattintást észreveszi', async () => { tap(); await sleep(150); return page.evaluate(() => clicks > 0); });
const guardExe = path.join(steam, 'EasyAntiCheat.exe'); copyFileSync('C:\\Windows\\System32\\PING.EXE', guardExe);
const guard = spawn(guardExe, ['-n', '60', '127.0.0.1'], { stdio: 'ignore' });
await until('a védett mód magától bekapcsol', () => page.getByText('mert fut: easyanticheat.exe').isVisible());
await page.screenshot({ path: 'dist/vedett.png', fullPage: true });
await page.evaluate(() => { window.clicks = 0; window.got = []; }); tap(); keys('qqqq'); await sleep(600);
assert.deepEqual(await page.evaluate(() => [clicks, got.length]), [0, 0], 'védett módban nem figyel billentyűt és egeret');
assert.match(await page.evaluate(() => desktop.type('x').then(() => 'beírta', (e) => e.message)), /Védett játék fut/);
// Asztalon a háttérben futó csalásvédelem mellett is megjelenik; teljes képernyőn viszont csak külön kérésre
assert.equal(await page.evaluate(() => desktop.osd({ title: 'asztal', test: true })), true, 'védett módban az asztalon van kijelzés'); await sleep(400);
const cover = spawn('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; $f=New-Object Windows.Forms.Form; $f.FormBorderStyle='None'; $f.WindowState='Maximized'; $f.TopMost=$true; $f.BackColor='Blue'; $f.Add_Shown({ $f.Activate() }); $t=New-Object Windows.Forms.Timer; $t.Interval=25000; $t.Add_Tick({ $f.Close() }); $t.Start(); [Windows.Forms.Application]::Run($f)`], { stdio: 'ignore' });
await sleep(4000); clickFront(); await sleep(500);
await until('védett játékban nincs kijelzés', () => page.evaluate(() => desktop.osd({ title: 'x' }).then((v) => v === false))); assert.match(await page.evaluate(() => desktop.osdWhy()), /védett játék volt elöl/);
assert.equal(await page.evaluate(() => desktop.osd({ title: '1600 DPI', icon: 'dpi', tone: '#1ee66e', count: 3, level: 2, place: 'bottom', games: true, test: true })), true, 'külön kérésre védett játékban is'); await sleep(600); screen('dist/vedett-kijelzes.png'); cover.kill(); await until('a védett játékbeli felirat eltűnt', () => browser.contexts()[0].pages().filter((p) => p.url().includes('osd.html')).length === 0);
console.log('ok: védett módban nem figyel, nem ír be és nem jelez ki');
guard.kill();
await until('utána a figyelés visszatér', async () => { tap(); await sleep(200); return page.evaluate(() => clicks > 0); });
assert.deepEqual(errors, []);
// Vészbillentyű: billentyűzetről, másik programból is visszaállít és kilép
press(0x4b, [0x11, 0x12, 0x10]);
await until('a vészbillentyű bezárta a programot', () => app.exitCode !== null || app.signalCode !== null);
await browser.close().catch(() => {});
// A Start menüs visszaállítás magától lefut, és kilép (a 30 mp-es végső leállítás előtt)
const reset = spawn(exe, ['--reset'], { stdio: 'inherit' }), started = Date.now();
await until('a Start menüs visszaállítás kilépett', () => reset.exitCode !== null);
console.log('ok: visszaállítás ideje mp:', Math.round((Date.now() - started) / 1000)); assert.ok(Date.now() - started < 25000);
// Frissítés futó program mellett: szabályosan kilépteti, telepít, és magától újraindítja
const before = spawn(exe, [], { stdio: 'ignore' }); await sleep(5000); assert.ok(running());
execFileSync(setup, ['/S', '/RUN'], { stdio: 'inherit' });
await until('frissítéskor a régi példány kilépett', () => before.exitCode !== null || before.signalCode !== null); console.log('ok: kilépési kód:', before.exitCode); assert.equal(before.exitCode, 0, 'szabályosan lépett ki');
await until('frissítés után magától újraindult', running);
await sleep(3000); spawn(exe, ['--quit'], { stdio: 'ignore' }); await until('a --quit kiléptette', () => !running());
notepad.kill();

execFileSync(path.join(dir, 'Eltavolitas.exe'), ['/S']);
await until('eltávolítva', () => !existsSync(exe));
app.kill();
console.log('Windows-próba rendben');
process.exit(0);
