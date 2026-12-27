// Valódi Windowson fut: csendben telepít, elindítja a programot, kipróbálja a natív részeket, majd eltávolítja.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) { console.log('ok:', what); return; } await sleep(500); } throw new Error(`Nem teljesült: ${what}`); };
const setup = path.resolve('dist', readdirSync('dist').find((f) => f.endsWith('.exe')));
const dir = path.join(process.env.LOCALAPPDATA, 'Programs', 'Kopogo'), exe = path.join(dir, 'Kopogo.exe');

execFileSync(setup, ['/S'], { stdio: 'inherit' });
await until('telepítve', () => existsSync(exe));
const app = spawn(exe, ['--remote-debugging-port=9333'], { stdio: 'inherit' });
let browser;
await until('elindult', async () => { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); return browser.contexts()[0].pages().length > 0; } catch { return false; } });
const page = browser.contexts()[0].pages()[0], errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const prefs = await page.evaluate(() => desktop.prefs());
console.log(prefs);
assert.equal(prefs.native, true, 'a natív modul betöltődött');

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
await page.screenshot({ path: 'dist/kopogo.png' });
await page.evaluate(() => { window.fired = 0; desktop.onHotkey(() => { window.fired++; }); });
// Alacsony szintű leütés, ahogy egy valódi billentyűzettől érkezne (a SendKeys nem váltja ki a gyorsbillentyűket)
const press = (vk, mods = []) => execFileSync('powershell', ['-NoProfile', '-EncodedCommand', Buffer.from(`Add-Type -Namespace N -Name K -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);'; $w=New-Object -ComObject WScript.Shell; [void]$w.AppActivate(${notepad.pid}); Start-Sleep -m 500; ${mods.map((m) => `[N.K]::keybd_event(${m},0,0,[UIntPtr]::Zero);`).join(' ')} [N.K]::keybd_event(${vk},0x64,0,[UIntPtr]::Zero); Start-Sleep -m 60; [N.K]::keybd_event(${vk},0x64,2,[UIntPtr]::Zero); ${mods.map((m) => `[N.K]::keybd_event(${m},0,2,[UIntPtr]::Zero);`).join(' ')}`, 'utf16le').toString('base64')], { stdio: 'inherit' });
press(0x7c); await sleep(1500);
console.log('F13 jelzés megérkezett:', await page.evaluate(() => fired), '| üzenet:', await page.locator('#toast').textContent());
execFileSync('powershell', ['-NoProfile', '-Command', "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('dist/asztal.png')"]);
await page.evaluate(() => desktop.type(' közvetlen').then(() => console.log('ok'), (e) => { window.typeError = e.message; }));
console.log('közvetlen beírás hibája:', await page.evaluate(() => window.typeError));
keys('^a^c'); await sleep(500);
const clip = execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard'], { encoding: 'utf8' });
console.log('Jegyzettömb:', clip.trim());
assert.match(clip, /Őrült írógép/, 'az okos billentyű beírta a szöveget');
assert.deepEqual(errors, []);
// Vészbillentyű: billentyűzetről, másik programból is visszaállít és kilép
press(0x4b, [0x11, 0x12, 0x10]);
await until('a vészbillentyű bezárta a programot', () => app.exitCode !== null || app.signalCode !== null);
await browser.close().catch(() => {});
// A Start menüs visszaállítás magától lefut, és kilép (a 30 mp-es végső leállítás előtt)
const reset = spawn(exe, ['--reset'], { stdio: 'inherit' }), started = Date.now();
await until('a Start menüs visszaállítás kilépett', () => reset.exitCode !== null);
console.log('ok: visszaállítás ideje mp:', Math.round((Date.now() - started) / 1000)); assert.ok(Date.now() - started < 25000);
notepad.kill();

execFileSync(path.join(dir, 'Eltavolitas.exe'), ['/S']);
await until('eltávolítva', () => !existsSync(exe));
app.kill();
console.log('Windows-próba rendben');
process.exit(0);
