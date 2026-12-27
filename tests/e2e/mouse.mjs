// Az egér helyreállítása: a rossz gombkiosztás semmilyen megszakítás után nem maradhat az egéren.
//   node tests/e2e/mouse.mjs [themes,hub,smart,replug,crash,quit]
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = async (f, n) => (await build({ entryPoints: [`tests/helpers/${f}`], bundle: true, write: false, format: 'iife', globalName: n })).outputFiles[0].text;
const src = await b('fake.js', 'Fake') + ';' + await b('fake-mouse.js', 'FakeM');
const browser = await chromium.launch(); const only = process.argv[2];
const open = async ({ desktop = true, store = {}, hub = 300, slow = 0, before = '' } = {}) => {
  const page = await browser.newPage({ viewport: { width: 1360, height: 950 } });
  page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && page.errs.push(m.text().slice(0,200)));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: [] }));
  await page.addInitScript(`${src};
   if (!localStorage.getItem('kopogo')) localStorage.setItem('kopogo', ${JSON.stringify(JSON.stringify(store))});
   window.rat = new FakeM.FakeMouse(); window.toasts = []; ${before} window.T0 = performance.now(); window.ev = [];
   const orig = rat.sendReport.bind(rat); rat.sendReport = async (i, d) => { if (!rat.opened) throw new Error('The device must be opened first.'); if (${slow}) await new Promise(r => setTimeout(r, ${slow})); return orig(i, d); };
   const op = rat.process.bind(rat); rat.process = (f, fn, p, o) => { if (f === 9 && (fn === 7 || fn === 8) && !rat.pending) return 5; if (f===9&&fn===6) ev.push(['start', performance.now()|0]); const r = op(f, fn, p, o); if (f === 9 && fn === 8) ev.push(['commit', performance.now()|0, 'clicks', rat.clicks]); return r; };
   const cl = rat.close.bind(rat); rat.close = async () => { ev.push(['close', performance.now()|0, rat.pending ? 'MID-WRITE '+rat.pending.data.length : '']); return cl(); };
   const hid = new EventTarget(); window.hidlist = [rat]; hid.requestDevice = async () => [rat]; hid.getDevices = async () => hidlist; Object.defineProperty(navigator, 'hid', { value: hid });
   if (${desktop}) { const n = async () => {}, on = {}; window.on = on; const reg = (k) => (f) => { on[k] = f; };
    window.desktop = { onKeys: reg('keys'), onSystem: reg('system'), onApp: reg('app'), onHotkey: reg('hotkey'), onTray: reg('tray'), onQuit: reg('quit'), onAudio: reg('audio'), onPanic: reg('panic'), onClick: reg('click'), onGame: reg('game'), onSafe: reg('safe'),
     games: async () => null, gameSetup: n, hubRunning: () => new Promise(r => setTimeout(() => r(!!window.hubOn), ${hub})), hubClose: n, audio: async () => true, outputs: async () => [], watch() {}, hotkeys: async (l) => { window.hk = l; return []; }, tray() {}, quitReady: () => ev.push(['QUIT', performance.now()|0, rat.pending ? 'MID-WRITE '+rat.pending.data.length : '']), open: n, type: n, displays: async () => [], useDisplay() {}, resume() {}, prefs: async () => ({ native: true, version: 'x' }) }; }
   addEventListener('DOMContentLoaded', () => new MutationObserver(() => toasts.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true }));`);
  await page.goto(`file://${path.resolve('dist/arclight.html')}`); page.click1 = (name) => page.getByRole('button', { name, exact: true }).click(); return page;
};
const mem = (q) => q.evaluate(() => [...rat.sectors.get(1).subarray(44, 48)].join()), M = (q) => q.evaluate(() => JSON.parse(localStorage.kopogo).mouse);
const start = async (o = {}) => { const q = await open({ store: { mouse: { enabled: true, smart: {} } }, hub: 0, ...o }); await q.waitForTimeout(700); await q.click1('Egér'); return q; };
const pick = async (q, name) => { const b = q.locator('.mouse-button').nth(3); if (await b.getAttribute('aria-pressed') !== 'true') await b.click(); await q.locator('.below .choices').last().getByRole('button', { name, exact: true }).click(); };
const S = {
 // Témák közt kattintgatva sem eshet ki a szinkronból, akkor sem, ha az egér közben visszaveszi a fényét
 async themes() { const q = await start(); await q.click1('Fények'); await q.click1('Élő effekt'); const live = () => q.waitForFunction(() => { const s = JSON.stringify(rat.shown); const r = window.was && window.was !== s; window.was = s; return r && rat.control === 3; }, null, { timeout: 4000, polling: 300 });
  for (const n of ['Hullám', 'Óceán', 'Tanklövés 2', 'Diszkó', 'Mátrix', 'Plazma']) { await q.click1(n); await live(); await q.evaluate(() => { rat.control = 0; }); await live(); } console.log('themes ok', q.errs); },
 // A valódi eset: megy a G HUB, a felhasználó leállítja, az egér néma. Kattintás nélkül kell megjavulnia.
 async hub() { const q = await open({ hub: 0, before: 'window.hubOn = true; rat.hubLeft(); rat.sectors.get(1).copyWithin(48, 32, 200);' }); await q.waitForTimeout(3000); assert.equal(await q.evaluate(() => rat.opened), false, 'amíg fut a G HUB, nem nyúl hozzá');
  await q.evaluate(() => { hubOn = false; }); await q.waitForFunction(() => rat.clicks && rat.mode === 1, null, { timeout: 8000 }); await q.getByText('már magától is működik').waitFor(); await q.waitForFunction(() => rat.shown);
  await q.evaluate(() => { hubOn = true; }); await q.waitForFunction(() => !rat.opened, null, { timeout: 8000 }); console.log('hub ok', q.errs); },
 async smart() { const q = await start(), old = await mem(q);
  await pick(q, 'Okos gomb'); await q.click1('Mentés az egérre'); await q.click1('Visszaállítás'); await q.getByText('Visszaállt az előző').waitFor(); assert.equal(await mem(q), old); assert.deepEqual((await M(q)).smart, {}); await q.getByText('Az egér naprakész.').waitFor();
  await pick(q, 'Okos gomb'); await q.click1('Mentés az egérre'); await q.click1('Igen, megtartom'); await q.waitForTimeout(200); const f13 = await mem(q); assert.notEqual(f13, old); assert.ok((await M(q)).saved[3]);
  await pick(q, 'Kikapcsolva'); assert.ok((await M(q)).saved[3], 'mentésig a gyorsbillentyű él'); await q.click1('Elvetés'); assert.ok((await M(q)).smart[3]); assert.equal(await mem(q), f13);
  await q.click1('Eredeti beállítások'); await q.locator('dialog').getByRole('button', { name: 'Visszaállítás' }).click(); await q.getByText('Működnek az egér').waitFor(); await q.click1('Visszaállítás'); await q.getByText('Visszaállt az előző').waitFor(); assert.equal(await mem(q), f13); assert.ok((await M(q)).saved[3]);
  console.log('smart ok', q.errs); },
 async replug() { const q = await start(), old = await mem(q); await pick(q, 'Kikapcsolva'); await q.click1('Mentés az egérre'); await q.getByText('Működnek az egér').waitFor(); assert.notEqual(await mem(q), old);
  await q.evaluate(() => { const l = hidlist; hidlist = []; const e = new Event('disconnect'); e.device = rat; navigator.hid.dispatchEvent(e); setTimeout(() => { hidlist = l; navigator.hid.dispatchEvent(new Event('connect')); }, 800); });
  await q.getByText('működő beállítása').waitFor(); assert.equal(await mem(q), old); assert.equal((await M(q)).unconfirmed, null); assert.equal(await q.evaluate(() => document.getElementById('dialog').open), false); console.log('replug ok', q.errs); },
 async crash() { const q = await start(), old = await mem(q); await pick(q, 'Kikapcsolva'); await q.click1('Mentés az egérre'); await q.getByText('Működnek az egér').waitFor(); const st = await q.evaluate(() => localStorage.kopogo), bad = await q.evaluate(() => [...rat.sectors.get(1)]);
  const r = await open({ store: JSON.parse(st), hub: 900 }); await r.evaluate((b) => rat.sectors.set(1, Uint8Array.from(b)), bad); await r.getByText('működő beállítása').waitFor(); assert.equal(await mem(r), old); console.log('crash ok', r.errs); },
 async quit() { const q = await start(), old = await mem(q); await pick(q, 'Kikapcsolva'); await q.click1('Mentés az egérre'); await q.getByText('Működnek az egér').waitFor(); await q.evaluate(() => on.quit()); await q.waitForFunction(() => !rat.opened); assert.equal(await mem(q), old); assert.equal(await q.evaluate(() => rat.control), 0); console.log('quit ok', q.errs); },
};
await Promise.all((only ? only.split(',') : Object.keys(S)).map((k) => S[k]()));
await browser.close();
