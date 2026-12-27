// Végigkattintja a kész arclight.html-t szimulált billentyűzettel: node tests/e2e/browser.mjs [képek mappája]
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2];
const fake = (await build({ entryPoints: ['tests/helpers/fake.js'], bundle: true, write: false, format: 'iife', globalName: 'Fake' })).outputFiles[0].text;
const fakeMouse = (await build({ entryPoints: ['tests/helpers/fake-mouse.js'], bundle: true, write: false, format: 'iife', globalName: 'FakeM' })).outputFiles[0].text;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 950 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript(`${fake};${fakeMouse};
  window.rat = new FakeM.FakeMouse();
  window.dev = new Fake.FakeDevice({ productId: 0x79, model: 'thock', layout: 'iso' });
  const hid = new EventTarget(); hid.requestDevice = async ({ filters }) => [filters[0].vendorId === 0x046d ? rat : dev]; hid.getDevices = async () => [];
  Object.defineProperty(navigator, 'hid', { value: hid });`);
await page.route('https://api.github.com/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: [{ tag_name: 'v99.0.0', published_at: '2027-01-02T00:00:00Z', assets: [{ name: 'a.exe' }], body: '- **Új**: próba <img src=x>\n\n### Telepítés\n- nem ez' }, { tag_name: 'v98.0.0', draft: true }, { tag_name: 'v2.2.0', published_at: '2026-12-27T00:00:00Z', assets: [], body: '- régi' }] }));
await page.goto(pathToFileURL('dist/arclight.html').href);
assert.ok(await page.evaluate(() => isSecureContext));
const shot = async (n, o) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png`, ...o }); };
const click = (name) => page.getByRole('button', { name, exact: true }).click();
const dev = (fn) => page.evaluate(fn);
const wait = (fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 4000 });

await page.waitForTimeout(300); await shot('1-proba');
await click('Csatlakozás');
await page.getByText('Thock csatlakoztatva').waitFor();
assert.equal(await dev(() => dev.log.some((l) => [6, 9, 11, 21].includes(l.cmd))), false, 'csatlakozáskor nem ír');
assert.equal(await page.locator('.key').count(), 105);

await click('Örvény'); await wait(() => dev.config[1] === 3);
await shot('2-beepitett');

await click('Festés'); await page.waitForTimeout(450); // a rajz mérete animálva vált
const box = async (id) => { const b = await page.locator(`.key[data-id="${id}"]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
await page.mouse.move(...await box(43)); await page.mouse.down(); await page.mouse.move(...await box(49), { steps: 20 }); await page.mouse.up();
await click('WASD');
const led = 125 - 43;
await page.waitForFunction((l) => dev.live && dev.live[l * 3] === 255 && dev.live[l * 3 + 1] === 0x3d, led);
await page.waitForFunction(() => [44, 64, 65, 66].every((id) => dev.live[(125 - id) * 3] === 255));
await shot('3-festes');
await click('Mentés a billentyűzetre'); await wait(() => dev.config[1] === 0x14);
assert.equal(await page.evaluate((l) => dev.colors[l * 3], led), 255);

await click('Élő effekt');
for (const n of ['Hullám', 'Plazma', 'Lélegzés', 'Parázs', 'Eső', 'Csillagok', 'Gyűrűk', 'Hangsáv', 'Képernyő', 'Saját képlet', 'Sarki fény']) { await click(n); await page.waitForTimeout(90); }
await wait(() => dev.live?.some((v) => v > 60));
const rate = await page.evaluate(async () => { const f = () => dev.log.filter((l) => l.cmd === 18 && l.offset === 0).length; const a = f(); await new Promise((r) => setTimeout(r, 1000)); return f() - a; });
console.log('Élő képkocka másodpercenként:', rate); assert.ok(rate >= 12);
await shot('4-elo');
await click('Saját képlet'); await page.getByLabel('Képlet', { exact: true }).fill('hibas('); await page.locator('#formula-error').filter({ hasText: /./ }).waitFor();
await page.getByLabel('Képlet', { exact: true }).fill('[255, 0, x * 255]'); await wait(() => dev.live?.[(125 - 43) * 3] === 255); await shot('5-keplet');

for (const n of ['Tankpárbaj', 'Légicsapás', 'Aknamező', 'Atombomba', 'Tanklövés', 'Robbanás', 'Tankcsata', 'Óceán', 'Lávalámpa', 'Mátrix', 'Tűzijáték', 'Pásztázó', 'Szívverés', 'Diszkó', 'Futó felirat', 'Felhevülés', 'Kereszt', 'Szikrák', 'Hanglüktetés', 'Lepj meg', 'Tábortűz']) { await click(n); await page.waitForTimeout(90); }
await click('Futó felirat'); await page.waitForTimeout(4200); await shot('10-felirat');
await click('Robbanás'); await page.waitForTimeout(2500); await click('Lejátszás hanggal'); await page.waitForFunction(() => dev.live.filter((v) => v > 90).length > 150, null, { timeout: 4000 }); // a villanás szinte mindenhol fehér
await page.waitForTimeout(2500);
// Minden effekt a saját színeivel indul, akármit választottál előtte; utána átszínezhető
const colors = () => page.getByLabel(/^\d\. szín$/).evaluateAll((l) => l.map((x) => x.value).join());
await click('Óceán'); assert.equal(await colors(), '#020a3a,#0061ff,#3af0ff'); await click('2. paletta'); assert.equal(await colors(), '#ff2d55,#ff9500,#ffe14d');
await click('Mátrix'); assert.equal(await colors(), '#00ff41'); await click('Óceán'); assert.equal(await colors(), '#020a3a,#0061ff,#3af0ff'); await click('2. paletta'); await click('Eredeti színek'); assert.equal(await colors(), '#020a3a,#0061ff,#3af0ff');
await shot('25-szinek', { fullPage: true }); await click('Tanklövés 2'); await click('Lejátszás hanggal'); await page.waitForTimeout(4250); await shot('26-tank2'); await page.waitForTimeout(4900); await shot('27-tank2');
// Zene: 120-as ütemű mű-dob a megosztott hangban
await page.evaluate(() => { navigator.mediaDevices.getDisplayMedia = async () => { const a = new AudioContext(), out = a.createMediaStreamDestination(); window.stopMusic = () => a.close(); for (let i = 0; i < 40; i++) { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + 0.2 + i * 0.5; o.frequency.value = 70; g.gain.setValueAtTime(0, t - 0.01); g.gain.linearRampToValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g).connect(out); o.start(t - 0.01); o.stop(t + 0.3); } return out.stream; }; });
await click('Zenevillogás'); await click('Figyelés indítása');
const flashes = await page.evaluate(async () => { let n = 0, high = false; const end = performance.now() + 4000; while (performance.now() < end) { const s = dev.live.reduce((a, b) => a + b, 0) / 312; if (s > 70 && !high) { n++; high = true; } if (s < 35) high = false; await new Promise((r) => setTimeout(r, 15)); } return n; });
console.log('Villanás 4 mp alatt (120 BPM):', flashes); assert.ok(flashes >= 6 && flashes <= 9);
await shot('15-zene'); await click('Figyelés leállítása');
await click('Utánfény'); await page.locator('h1').click(); await page.keyboard.press('KeyQ');
await page.waitForFunction((l) => Math.max(...dev.live.subarray(l * 3, l * 3 + 3)) > 120, led);
await click('Neonváros'); await page.getByLabel('Leütésre', { exact: true }).selectOption('rings'); await page.getByLabel('F-sor').selectOption('hour'); await page.getByLabel('Számsor').selectOption('minute');
await page.waitForTimeout(100); await shot('11-retegek', { fullPage: true });
await click('Extrák'); await page.getByLabel('Hang minden leütésre').check(); for (const n of ['Kattogós', 'Írógép', 'Buborék', 'Fakocka', 'Lézer', 'Mély kopogás']) await click(n);
await page.getByLabel('Hang minden leütésre').uncheck();
await click('Időzítő'); await click('Indítás'); await page.locator('#timer-left').filter({ hasText: /^(25:00|24:5)/ }).waitFor(); await click('Leállítás');
await click('Játékok'); await click('Kígyó'); await page.waitForTimeout(900); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
await page.waitForFunction(() => [22, 43, 64, 85].some((r) => Array.from({ length: 10 }, (_, i) => dev.live[(125 - r - i) * 3]).includes(190))); await shot('12-kigyo');
await page.keyboard.press('Escape'); await click('Statisztika'); await page.getByLabel('Leütések számolása').check(); await page.locator('h1').click();
for (const k of 'szervusz') await page.keyboard.press(`Key${k.toUpperCase()}`);
await click('Automatika'); await click('Extrák'); await page.getByText('Összesen 8 leütés').waitFor(); await shot('13-statisztika');
await click('Automatika'); await page.getByLabel('Program neve').fill('Csgo'); await click('Hozzáadás'); await page.getByText('csgo.exe').first().waitFor(); await shot('14-automatika');
await click('Makrók'); await page.waitForTimeout(150); assert.ok(await dev(() => dev.live), 'az élő fény a többi fülön is fut');
await click('Új makró'); await page.locator('dialog input').fill('Köszönés'); await click('Létrehozás');
await click('Felvétel indítása'); await page.keyboard.down('Shift'); await page.keyboard.press('KeyA'); await click('Felvétel leállítása'); await page.keyboard.up('Shift');
await page.getByLabel('Beírandó szöveg').fill('Üdv, Ő'); await click('Szöveg hozzáfűzése');
await shot('6-makro');

await click('Kiosztás');
await page.locator('.key[data-id="63"]').click(); await click('Billentyű vagy kombináció'); await click('Beállítás leütéssel'); await page.keyboard.press('Escape');
await page.locator('.key[data-id="15"]').click(); await click('Makró'); await page.getByLabel('Ismétlés, amíg nyomva tartom').check();
await page.getByRole('button', { name: 'Tekerő megnyomása' }).click(); await click('Média és rendszer');
await shot('7-kiosztas');
await click('Feltöltés a billentyűzetre'); await wait(() => dev.keymap[63 * 3 + 2] === 0x29 && dev.keymap[104 * 3 + 1] === 0xcd && !dev.writable);
assert.deepEqual(await dev(() => [15, 104].map((p) => [...dev.keymap.subarray(p * 3, p * 3 + 3)])), [[0x70, 0, 1], [0x30, 0xcd, 0]]);
assert.deepEqual(await dev(() => [...dev.macros.subarray(0, 2), dev.macros[4]]), [0xaa, 0x55, 1]);

await click('Beállítások'); await page.getByLabel('Windows billentyű zárolása').check(); await wait(() => dev.config[0x15] === 1);
await page.getByText('Megjelent a 99.0.0').click(); await page.getByText('Új: próba <img src=x>').waitFor(); assert.equal(await page.locator('.releases details').count(), 2);
await shot('8-beallitasok', { fullPage: true });
// Alvásból ébredés: a billentyűzet egyszer elakad, aztán magától visszajön
await page.evaluate(() => { dev.collections = [{ usagePage: 0xff1c }]; navigator.hid.getDevices = async () => [dev]; window.realSend = dev.sendReport; window.notes = []; new MutationObserver(() => notes.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true });
  let n = 0; dev.sendReport = function (...a) { if (++n % 5 === 0 || (n > 40 && n < 60)) throw new Error('Failed to write the report.'); return realSend.apply(dev, a); }; });
// Gyakori, rövid küldési hibák: a kapcsolat megmarad, és nincs üzenet
await page.waitForTimeout(3500); assert.deepEqual(await dev(() => notes), []); await page.getByText('Thock csatlakoztatva').waitFor(); assert.ok(await dev(() => dev.live || dev.opened));
await page.evaluate(() => { dev.sendReport = async () => { throw new Error('elaludt'); }; setTimeout(() => { dev.sendReport = realSend; }, 6500); });
await page.getByText('Nincs billentyűzet, próbamód').waitFor({ timeout: 9000 }); await page.getByText('Thock csatlakoztatva').waitFor({ timeout: 12000 });
// Egér: közös fény, saját fény, DPI, gombok, mentés
await click('Egér'); await click('Egér csatlakoztatása'); await page.getByText('Most: 800 DPI').waitFor(); assert.equal(await dev(() => rat.writes), 0);
await wait(() => rat.shown && Object.values(rat.shown).flat().some((v) => v > 80)); await shot('16-eger');
await click('Saját élő fény'); await click('Három szín'); await wait(() => rat.shown[1].join() === '255,45,85' && rat.shown[3].join() === '0,200,255');
await click('Beépített effekt'); await click('Hullám'); await wait(() => rat.effect?.[1] === 3);
await page.getByLabel('2. szint DPI').fill('1230'); await page.getByLabel('2. szint DPI').press('Tab'); await click('4. szint törlése');
await page.getByRole('button', { name: /^Hátsó oldalgomb/ }).click(); await click('Billentyű vagy kombináció'); await shot('17-gombok', { fullPage: true });
await click('Mentés az egérre'); await click('Visszaállítás'); await page.getByText('Visszaállt az előző beállítás.').waitFor(); assert.equal(await dev(() => rat.sectors.get(1)[47]), 8);
await page.getByRole('button', { name: /^Hátsó oldalgomb/ }).click().catch(() => {}); await page.getByLabel('2. szint DPI').fill('1230'); await page.getByLabel('2. szint DPI').press('Tab'); await click('4. szint törlése'); if (!await page.getByRole('button', { name: 'Billentyű vagy kombináció' }).isVisible()) await page.getByRole('button', { name: /^Hátsó oldalgomb/ }).click(); await click('Billentyű vagy kombináció');
await click('Mentés az egérre'); await click('Igen, megtartom'); await page.getByText('Az egér naprakész.').waitFor();
assert.deepEqual(await dev(() => [...rat.sectors.get(1).subarray(3, 11), ...rat.sectors.get(1).subarray(44, 48)]), [0x90, 1, 0xe2, 4, 0x40, 6, 0, 0, 0x80, 2, 1, 6]);
// DPI-váltás: az egér és a számsor színnel jelzi, aztán visszaáll
await dev(() => rat.pressDpi(2)); await wait((l) => rat.shown[2].join() === '30,230,110' && [...dev.live.subarray(l * 3, l * 3 + 3)].join() === '30,230,110', 125 - 24); await page.getByText('Most: 1600 DPI').waitFor(); await shot('18-dpi');
await wait(() => rat.log.filter(([f, fn]) => (f === 14 && fn === 1) || f === 18).at(-1)[0] === 14); // visszakapja a beépített effektet
await dev(() => { rat.level = 0; }); await page.getByText('Most: 400 DPI').waitFor(); // jelzés nélkül is észreveszi
// Kattintás: az egér felvillan, a fény jobbról balra végigfut
await click('Együtt a billentyűzettel'); await click('Fények'); await click('Festés'); await page.locator('h1').click();
await wait(() => { const v = (id) => Math.max(...dev.live.subarray((125 - id) * 3, (125 - id) * 3 + 3)); return [64, 65, 85, 86].some((id) => v(id) > 200); });
// Tanknál a kattintás az egeret találja el: előbb a lövedék ér a jobb szélre, utána robban az egér
await click('Fények'); await click('Élő effekt'); await click('Tanklövés'); await page.waitForTimeout(400); await page.locator('h1').click();
const order = await dev(async () => { const t0 = performance.now(); let hit = 0; while (performance.now() - t0 < 1500 && !hit) { if (rat.shown[2].every((v) => v > 235)) hit = performance.now() - t0; await new Promise((r) => setTimeout(r, 8)); } return hit; });
console.log('az egér becsapódása ms:', Math.round(order)); assert.ok(order > 200 && order < 800); await click('Festés');
await click('Egér'); await click('Jobb klikk: Robbanás'); await page.waitForTimeout(1200); await page.locator('h1').click({ button: 'right' }); await page.waitForTimeout(330); await shot('19-kattintas');
// Játékfények bemutatója
await click('Játékfények'); await click('Counter-Strike 2 bemutató'); await wait(() => dev.live[(125 - 1) * 3 + 1] > 150); await page.waitForTimeout(1700); await shot('20-cs2');
await click('World of Tanks bemutató'); await page.waitForTimeout(2150); await shot('22-wot'); await page.waitForTimeout(2300); await shot('23-wot'); await page.waitForTimeout(3700); await shot('24-wot');
await click('EA SPORTS WRC bemutató'); await page.waitForTimeout(3900); await shot('21-wrc'); await click('EA SPORTS WRC bemutató');
await click('Fények'); await click('Élő effekt'); await click('Robbanás'); await page.waitForTimeout(2600); await click('Lejátszás hanggal'); await wait(() => rat.shown[2].every((v) => v > 180));
await page.evaluate(() => { const g = navigator.hid.getDevices; navigator.hid.getDevices = async () => [...await g(), rat]; });
await click('Beállítások');
await page.locator('.setting', { hasText: 'Vészleállítás' }).getByRole('button').click(); await page.locator('dialog').getByRole('button', { name: 'Visszaállítás' }).click();
await page.getByText('gyári beállításokkal működik').waitFor(); assert.ok(await dev(() => rat.clicks && rat.sectors.get(1)[47] === 8 && rat.control === 0 && dev.live === null && dev.keymap.every((v, i) => v === dev.factory[i]) && dev.config[0x15] === 0));
await page.reload(); await page.waitForTimeout(200); await click('Kiosztás');
assert.equal(await page.locator('.key.changed').count(), 2, 'újratöltés után is megvan a profil');
await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(150);
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'keskeny ablakban nem lóg ki');
await shot('9-keskeny');
assert.deepEqual(errors, []);
await browser.close();
console.log('Böngészős próba rendben');
