// A felület próbája: minden oldal, több ablakméretben. Semmi nem lóghat ki, nem lehet hiba, és a frissítés végigmegy.
//   node tests/e2e/ui.mjs [képek mappája]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = (await Promise.all([['tests/helpers/fake.js', 'Fake'], ['tests/helpers/fake-mouse.js', 'FakeM'], ['tests/helpers/fake-bt.js', 'FakeB'], ['desktop/bluetooth.cjs', 'BtLib']].map(async ([f, n]) => (await build({ entryPoints: [f], bundle: true, write: false, format: 'iife', globalName: n })).outputFiles[0].text))).join(';');
const browser = await chromium.launch(), shots = process.argv[2];
const VIEWS = ['Fények', 'Egér', 'Bluetooth', 'Játékfények', 'Kiosztás', 'Makrók', 'Automatika', 'Extrák', 'Beállítások'];
async function open(width, height) {
  const page = await browser.newPage({ viewport: { width, height } }); page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: [{ tag_name: 'v99.0.0', published_at: '2026-12-27T00:00:00Z', body: '- **Új**: próba\n- Más', assets: [{ name: 'x.exe' }] }] }));
  await page.addInitScript(`${src};window.dev=new Fake.FakeDevice({productId:0x76});dev.collections=[{usagePage:0xff1c}];window.rat=new FakeM.FakeMouse();const hid=new EventTarget();hid.getDevices=async()=>[dev,rat];Object.defineProperty(navigator,'hid',{value:hid});
   const n=async()=>{},on={};window.on=on;const base={prefs:async()=>({autostart:false,keepRunning:true,native:true,version:'3.0.0',panicKey:true}),displays:async()=>[{id:1,name:'1. képernyő',primary:true}],outputs:async()=>[],games:async()=>null,hotkeys:async()=>[],hubRunning:async()=>false,audio:async()=>true,watch(){},tray(){},resume(){},useDisplay(){},
    update:async()=>{window.tries=(window.tries??0)+1;for(let i=0;i<=10;i++){on.Update({done:i*1e7,total:1e8});await new Promise(r=>setTimeout(r,20));}if(tries===1)throw new Error("Error invoking remote method 'update': Error: A letöltött fájl sérült, ezért nem telepítem. Próbáld újra.");on.Update({done:1e8,total:1e8,stage:'install'});}};
   window.bt=new FakeB.FakeBt();bt.add('aabbccddeeff',{name:'WH-1000XM4 fejhallgató'});bt.add('0a0b0c0d0e0f',{name:'JBL Charge 5',cls:0x240414,services:1,battery:null});bt.add('112233445566',{name:'Nagyon hosszú nevű vadonatúj fülhallgató Pro Max',paired:false,pairable:true,services:0,battery:15});
   const btLib=new BtLib.Bluetooth(bt,{sleep:async(ms)=>{await bt.sleep(ms);await new Promise(r=>setTimeout(r,Math.min(60,ms/40)));},now:bt.now});window.muted=0;
   base.bt=async(cmd,args)=>{try{return {value:cmd==='log'?btLib.lines.join('\\n'):await btLib[cmd](...args)}}catch(e){return {error:e.message,code:e.code}}};base.mic=async(w)=>{if(w)muted=w===1?1:0;return muted;};window.osds=[];base.osd=async(d)=>{osds.push(d);return true;};
   window.desktop=new Proxy(base,{get:(t,k)=>k in t?t[k]:String(k).startsWith('on')?(f)=>{on[k.slice(2)]=f;}:n});`);
  await page.goto(pathToFileURL('dist/arclight.html').href); await page.getByText('Thock csatlakoztatva').waitFor(); await page.getByText('G102', { exact: true }).waitFor({ timeout: 6000 }); return page;
}
const click = (page, name) => page.getByRole('button', { name, exact: true }).first().click();
const problems = [];
await Promise.all([[1320, 900], [1600, 1000], [1060, 720], [900, 640], [760, 560], [420, 800]].map(async ([w, h]) => {
  const page = await open(w, h);
  for (const v of VIEWS) for (const tab of { Fények: ['Beépített effekt', 'Festés', 'Élő effekt'], Extrák: ['Időzítő', 'Játékok', 'Statisztika', 'Kopogáshang'] }[v] ?? ['']) {
    await click(page, v); if (tab) await click(page, tab);
    if (v === 'Kiosztás') { await page.locator('.key[data-id="15"]').click(); await click(page, 'Okos billentyű'); }
    await page.waitForTimeout(380);
    const bad = await page.evaluate(() => {
      const out = [], W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth > W + 1) out.push(`oldal ${document.documentElement.scrollWidth} > ${W}`);
      const s = document.getElementById('scroll'); if (s.scrollWidth > s.clientWidth + 1) out.push(`tartalom ${s.scrollWidth} > ${s.clientWidth}`);
      for (const el of document.querySelectorAll('.top *, #panel button, #panel select, #panel input, #panel p, #panel h2')) { const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) out.push(`${el.tagName} ${el.textContent.slice(0, 30)} ${Math.round(r.left)}..${Math.round(r.right)}`); if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 2) out.push(`levágott gomb: ${el.textContent.slice(0, 30)}`); }
      const kids = [...document.querySelectorAll('.top > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width); for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 1 && Math.abs(kids[i].top - kids[i - 1].top) < 20) out.push('a fejléc részei egymásra csúsznak');
      return out;
    });
    if (bad.length) problems.push(`${w}×${h} ${v} ${tab}: ${bad.slice(0, 4).join('; ')}`);
    if (shots) await page.screenshot({ path: `${shots}/ui-${w}-${VIEWS.indexOf(v)}${tab.slice(0, 3)}.png` });
  }
  assert.deepEqual(page.errs, []); await page.close();
}));
assert.deepEqual(problems, []); console.log('méretek rendben');
// Frissítés: első próbára sérült fájl, másodikra sikerül; közben nem zárható be
const page = await open(1320, 900); await page.getByText('Megjelent a 99.0.0').click(); await page.getByText('Új: próba').first().waitFor(); if (shots) await page.screenshot({ path: `${shots}/ui-frissites.png` });
await click(page, 'Frissítés és újraindítás'); await page.waitForTimeout(80); await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.getElementById('dialog').open), true);
await page.getByText('A letöltött fájl sérült, ezért nem telepítem. Próbáld újra.', { exact: true }).waitFor(); await click(page, 'Újra'); await page.getByText('mindjárt újraindul').waitFor(); assert.deepEqual(page.errs, []);
console.log('frissítés rendben'); // Bluetooth: választás, csatlakozás, keresés, párosítás, vizsgálat, okos billentyűk
const b = await open(1320, 900); await click(b, 'Bluetooth'); const dev = (n) => b.getByRole('group', { name: n, exact: true });
await dev('WH-1000XM4 fejhallgató').getByRole('button', { name: 'Ez az enyém' }).click(); await dev('WH-1000XM4 fejhallgató').getByRole('button', { name: 'Csatlakozás' }).click(); await dev('WH-1000XM4 fejhallgató').getByText('itt szól a hang').waitFor();
assert.equal(await b.evaluate(() => bt.def), 'zene-aabbccddeeff'); assert.ok(await b.evaluate(() => osds.some((o) => o.icon === 'headset' && /80%/.test(o.text)))); await b.locator('#headset-status').getByText('80%').waitFor();
await click(b, 'Keresés'); await dev('Nagyon hosszú nevű vadonatúj fülhallgató Pro Max').getByRole('button', { name: 'Párosítás' }).waitFor(); if (shots) await b.screenshot({ path: `${shots}/ui-bt.png` });
await dev('Nagyon hosszú nevű vadonatúj fülhallgató Pro Max').getByRole('button', { name: 'Párosítás' }).click(); await dev('Nagyon hosszú nevű vadonatúj fülhallgató Pro Max').getByRole('button', { name: 'Leválasztás' }).waitFor();
await click(b, 'Vizsgálat indítása'); await b.getByText('A gép hangja most máshol szól.').waitFor(); if (shots) { await b.waitForTimeout(300); await b.screenshot({ path: `${shots}/ui-bt2.png` }); }
await b.getByRole('listitem').filter({ hasText: 'Hangkimenet' }).getByRole('button', { name: 'Hang átváltása' }).click(); await b.getByText('A gép hangja a fejhallgatón szól.').waitFor();
await b.getByLabel('Csak zene').check(); await b.waitForFunction(() => bt.devs.get('aabbccddeeff').services === 1);
await click(b, 'Kiosztás'); await b.waitForTimeout(500); const smart = async (id, what) => { await b.locator(`.key[data-id="${id}"]`).click(); await click(b, 'Okos billentyű'); await b.getByLabel('Mit csináljon').selectOption(what); }; await smart(15, 'headset'); await smart(14, 'mic');
await b.evaluate(() => on.Hotkey('15')); await b.waitForFunction(() => !bt.devs.get('aabbccddeeff').live && bt.def === 'hangszoro'); await b.waitForTimeout(400); await b.evaluate(() => on.Hotkey('15')); await b.waitForFunction(() => bt.def === 'zene-aabbccddeeff');
await click(b, 'Fények'); await click(b, 'Élő effekt'); const red = () => b.waitForFunction((want) => { const c = [...(window.dev.live ?? []).slice((125 - 14) * 3, (125 - 14) * 3 + 3)].join(); return (c === '255,0,0') === want; }, red.want, { timeout: 5000 });
await b.evaluate(() => on.Hotkey('14')); red.want = true; await red(); await b.evaluate(() => on.Hotkey('14')); red.want = false; await red(); assert.deepEqual(b.errs, []);
// Magától megszakad, és ha kérted, visszajön
await click(b, 'Bluetooth'); await b.getByLabel('Visszacsatlakozás').check(); await b.evaluate(() => { bt.devs.get('aabbccddeeff').live = false; bt.def = 'hangszoro'; }); await b.waitForFunction(() => bt.devs.get('aabbccddeeff').live && bt.def === 'zene-aabbccddeeff', null, { timeout: 20000 });
await b.evaluate(() => { bt.on = false; bt.state = 2; }); await b.getByText('A Bluetooth ki van kapcsolva').waitFor(); await click(b, 'Bluetooth bekapcsolása'); await b.getByText('Eszközeid').waitFor(); assert.deepEqual(b.errs, []);
console.log('bluetooth rendben'); await browser.close();
