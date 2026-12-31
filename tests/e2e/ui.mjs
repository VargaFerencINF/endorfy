// A felület próbája: minden oldal, több ablakméretben. Semmi nem lóghat ki, nem lehet hiba, és a frissítés végigmegy.
//   node tests/e2e/ui.mjs [képek mappája]
import assert from 'node:assert/strict';
import { browser, click, open } from '../helpers/page.mjs';
const shots = process.argv[2];
const VIEWS = ['Fények', 'Egér', 'Bluetooth', 'Játékfények', 'War Thunder', 'Kiosztás', 'Makrók', 'Automatika', 'Extrák', 'Beállítások'];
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
