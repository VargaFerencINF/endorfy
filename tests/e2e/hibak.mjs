// A 3.2.0 átnézésekor talált hibák próbái: egyik sem jöhet vissza.
//   node tests/e2e/hibak.mjs [próbák nevei vesszővel]
import assert from 'node:assert/strict';
import { browser, click, open } from '../helpers/page.mjs';
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.kopogo)), keep = (o) => `if(!localStorage.kopogo)localStorage.kopogo=${JSON.stringify(JSON.stringify(o))};`;
const key = (p, id) => p.locator(`.key[data-id="${id}"]`).click(), sleep = (p, ms) => p.waitForTimeout(ms), menu = (p, n) => p.locator('#views').getByRole('button', { name: n, exact: true }).click();
const two = [{ id: 'a', name: 'Alap' }, { id: 'b', name: 'Játék' }], done = async (p) => { assert.deepEqual(p.errs, []); await p.close(); };
const T = {
  async dpi() {
    const p = await open(1320, 1000); await menu(p, 'Egér'); const on = (v) => p.getByLabel(`${v} DPI bekapcsolva`);
    await on(3200).click(); assert.equal(await on(3200).isChecked(), false); await on(1600).click(); await on(400).click(); assert.equal(await on(800).isDisabled(), true, 'egy mindig marad'); await on(1600).click(); await on(400).click();
    assert.equal(await p.getByLabel('800 DPI legyen az induló').isChecked(), true); await click(p, 'Mentés az egérre'); await click(p, 'Igen, megtartom'); await p.getByText('Az egér naprakész.').waitFor();
    const levels = () => p.evaluate(() => { const b = rat.sectors.get(1); return [0, 1, 2, 3, 4].map((i) => b[3 + i * 2] | (b[4 + i * 2] << 8)); }); assert.deepEqual(await levels(), [400, 800, 1600, 0, 0]);
    await menu(p, 'Fények'); await menu(p, 'Egér'); assert.ok((await stored(p)).mouse.parked.includes(3200)); assert.equal(await on(3200).isChecked(), false, 'a kikapcsolt szint megmarad a listában'); await on(3200).click(); assert.equal(await on(3200).isChecked(), true);
    await click(p, 'Csak 400, 800 és 1600'); await sleep(p, 50); assert.deepEqual([await on(400).isChecked(), await on(800).isChecked(), await on(1600).isChecked(), await on(3200).isChecked()], [true, true, true, false]); if (process.argv[3]) await p.screenshot({ path: `${process.argv[3]}/dpi.png` }); await done(p);
  },
  async screen() {
    const p = await open(1320, 900, { before: `navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=80;c.height=40;const g=c.getContext('2d');setInterval(()=>{g.fillStyle='#ff8000';g.fillRect(0,0,80,40);},40);return c.captureStream(20);};` });
    await click(p, 'Élő effekt'); await click(p, 'Képernyő'); await click(p, 'Képernyő megosztása'); await p.waitForFunction(() => { const l = dev.live; return l && Math.max(...l) > 200 && l[(125 - 40) * 3] > 150 && l[(125 - 40) * 3 + 2] < 60; }, null, { timeout: 6000 }); await done(p);
  },
  async typing() { // S6, S7, K14
    const p = await open(1320, 1000, { before: 'base.hubRunning=async()=>!!window.hub;window.pages=0;' }); await menu(p, 'Makrók'); await click(p, 'Új makró'); await p.locator('dialog').getByRole('button', { name: 'Létrehozás' }).click();
    const box = p.getByLabel('Beírandó szöveg'); await box.click(); await p.keyboard.type('Szia'); await p.evaluate(() => { hub = true; }); await sleep(p, 5600); await p.keyboard.type('sztok'); await p.evaluate(() => on.Safe('jatek.exe')); await p.keyboard.type('!'); assert.equal(await box.inputValue(), 'Sziasztok!');
    await click(p, 'Szöveg hozzáfűzése'); await p.locator('.events tbody tr').nth(15).waitFor({ timeout: 2000 }); /* az első kattintás is számít */ await p.evaluate(() => { hub = false; on.Safe(null); });
    await menu(p, 'Kiosztás'); await key(p, 15); await click(p, 'Okos billentyű'); await p.getByLabel('Mit csináljon').selectOption('url'); await p.getByLabel('Webcím').fill('https://pelda.hu'); await click(p, 'Feltöltés a billentyűzetre'); await p.getByText('A kiosztás a billentyűzetre mentve').waitFor({ timeout: 4000 });
    await menu(p, 'Extrák'); await click(p, 'Időzítő'); await p.getByLabel('Más idő percben').fill('7'); await click(p, 'Indítás'); await p.getByText('7 perces időzítő fut').waitFor({ timeout: 2000 });
    await menu(p, 'Automatika'); await p.getByLabel('Program neve').fill('jatek'); await p.getByLabel('Program neve').blur(); await p.evaluate(() => on.Safe('x.exe')); await sleep(p, 100); assert.equal(await p.getByLabel('Program neve').inputValue(), 'jatek');
    // csúszka húzása közben érkező háttéresemények
    await menu(p, 'Fények'); await click(p, 'Élő effekt'); const s = p.getByLabel(/^Fényerő/), r = await s.boundingBox(), y = r.y + r.height / 2; await p.mouse.move(r.x + 8, y); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(r.x + (r.width * i) / 10, y); if (i === 3) await p.evaluate(() => on.Safe(null)); if (i === 5) await p.evaluate(() => on.Safe('y.exe')); await sleep(p, 30); } await p.mouse.up();
    assert.ok((await stored(p)).profiles[0].live.bright >= 75); await done(p);
  },
  async capture() { // S8
    const p = await open(1320, 1000), map = async () => (await stored(p)).profiles[0].keymap; await menu(p, 'Kiosztás'); await key(p, 15); await click(p, 'Billentyű vagy kombináció');
    await click(p, 'Beállítás leütéssel'); await p.keyboard.press('Escape'); assert.equal((await map())[15].usage, 0x29, 'az Esc is beállítható');
    await click(p, 'Beállítás leütéssel'); await p.keyboard.press('k'); assert.equal((await map())[15].usage, 0x0e);
    await click(p, 'Beállítás leütéssel'); await click(p, 'Mégse'); await click(p, 'Beállítás leütéssel'); await click(p, 'Átnevezés'); await p.keyboard.type('jatek'); assert.equal(await p.locator('dialog input').inputValue(), 'jatek'); await p.keyboard.press('Enter'); assert.equal((await map())[15].usage, 0x0e);
    await click(p, 'Beállítás leütéssel'); await click(p, 'Okos billentyű'); await p.getByLabel('Mit csináljon').selectOption('text'); await p.locator('#panel textarea').click(); await p.keyboard.type('Szia'); await p.keyboard.press('Tab'); await sleep(p, 50);
    assert.equal((await map())[15].value, 'Szia'); assert.notEqual(await p.evaluate(() => document.activeElement.tagName), 'BODY'); await done(p);
  },
  async macros() { // K13, K15, K16, K19, A20
    const events = Array.from({ length: 60 }, (_, i) => ({ down: i % 2 === 0, usage: 4 + (i >> 1) % 20, delay: 5 }));
    const p = await open(1320, 900, { before: keep({ profiles: [{ id: 'a', name: 'Alap', macros: [{ id: 'm', name: 'Régi', events }], keymap: { 15: { type: 'macro', macro: 'm', mode: 'once', count: 2 }, 14: { type: 'smart', do: 'profile', value: 'nincs' } } }], current: 'a' }) });
    const len = async () => (await stored(p)).profiles[0].macros[0].events.length; await menu(p, 'Makrók'); await click(p, 'Újrafelvétel'); await menu(p, 'Fények'); assert.equal(await len(), 60, 'üres felvétel nem törli a régit'); await menu(p, 'Makrók');
    await p.locator('.events-wrap').evaluate((e) => { e.scrollTop = 600; }); await p.getByLabel('50. esemény törlése', { exact: true }).evaluate((e) => e.click()); assert.ok(await p.locator('.events-wrap').evaluate((e) => e.scrollTop) > 500); assert.equal(await len(), 59);
    await click(p, 'Újrafelvétel'); await p.keyboard.type('ab'); await p.locator('#panel').getByRole('button', { name: 'Átnevezés' }).click(); await p.keyboard.type('Uj nev'); await p.keyboard.press('Enter'); assert.equal((await stored(p)).profiles[0].macros[0].name, 'Uj nev'); assert.equal(await len(), 4);
    await click(p, 'Újrafelvétel'); await p.keyboard.type('xyz'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Újrafelvétel' }).waitFor(); assert.equal(await len(), 6);
    await menu(p, 'Kiosztás'); await key(p, 15); const modes = p.locator('[role=radiogroup] input'); await modes.first().focus(); for (let i = 1; i < await modes.count(); i++) { await p.keyboard.press('ArrowDown'); await sleep(p, 30); assert.equal(await modes.nth(i).isChecked(), true, `${i}. mód`); }
    await key(p, 14); assert.equal(await p.getByLabel('Profil', { exact: true }).last().evaluate((e) => e.selectedOptions[0].textContent), 'Törölt profil, válassz másikat'); await p.locator('#panel').getByLabel('Profil', { exact: true }).selectOption({ label: 'Alap' }); assert.equal((await stored(p)).profiles[0].keymap[14].value, 'a'); await done(p);
  },
  async profiles() { // K18, A17, A18, A21, A24
    let p = await open(1320, 900, { before: keep({ profiles: [null, ...two], current: 'a', auto: { rules: [{ app: 'jatek.exe', profile: 'b' }] } }) });
    await p.getByText('egy része megsérült').waitFor(); assert.ok(await p.evaluate(() => localStorage['kopogo-serult'])); const cur = async () => (await stored(p)).current;
    await p.evaluate(() => on.App('jatek.exe')); assert.equal(await cur(), 'b'); { const s = await stored(p); await p.close(); p = await open(1320, 900, { before: keep(s) }); } await p.evaluate(() => on.App('jatek.exe')); await p.evaluate(() => on.App('explorer.exe')); assert.equal(await cur(), 'a', 'újraindítás után is visszatalál');
    await menu(p, 'Beállítások'); for (const [text, ok] of [['{"name":"react","version":"1"}', false], ['[1,2]', false], ['{"name":"Jó","light":"live"}', true]]) { const pick = p.waitForEvent('filechooser'); await click(p, 'Importálás'); await (await pick).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await p.getByText(ok ? 'Jó betöltve' : 'nem Arclight-profil').waitFor(); }
    assert.equal((await stored(p)).profiles.length, 3);
    // Fényerő billentyű beépített effektnél
    { const s = await stored(p); s.profiles[0].keymap = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 22, { type: 'smart', do: i ? 'next' : 'dimmer', value: '' }])); s.current = 'a'; await p.close(); p = await open(1320, 900, { before: keep(s) }); }
    await p.evaluate(() => on.Hotkey('22')); await p.waitForFunction(() => dev.config[2] === 3, null, { timeout: 5000 }); assert.equal(await p.evaluate(() => osds.at(-1).value), 75);
    await menu(p, 'Beállítások'); await p.getByLabel('Okos billentyűk jelzése').selectOption('combo'); await p.getByText('Legfeljebb 22').waitFor(); assert.equal((await stored(p)).signal, 'f13'); await done(p);
  },
  async paint() { // K17, A22
    const p = await open(1320, 900, { before: keep({ profiles: [{ id: 'a', name: 'Alap', light: 'live', paint: { 44: '#123456' } }], current: 'a' }) }); const paint = async () => (await stored(p)).profiles[0].paint;
    await click(p, 'Pillanatkép a Festésbe'); assert.ok(Object.keys(await paint()).length > 50); await click(p, 'Visszavonás'); assert.deepEqual(await paint(), { 44: '#123456' }); await click(p, 'Festés törlése'); assert.deepEqual(await paint(), {}); await click(p, 'Visszavonás'); assert.deepEqual(await paint(), { 44: '#123456' });
    await click(p, 'Élő effekt'); await click(p, 'Robbanás'); await click(p, 'Lejátszás hanggal'); await click(p, 'Festés'); await p.waitForFunction(() => dev.live && dev.live[(125 - 44) * 3] === 0x12, null, { timeout: 2000 }); await done(p);
  },
  async rival() { // az egér fényét más is írja; pihenés és ébredés
    const p = await open(1320, 900, { before: "window.dyn=true;window.lampOn=true;base.lightRivals=async()=>({names:[],lamp:lampOn,dynamic:lampOn&&dyn});window.steps=[];base.lightRivalFix=async(s)=>{steps.push(s);if(s==='windows')dyn=false;if(s==='service'){lampOn=false;clearInterval(war);}if(s==='undo'){dyn=lampOn=true;}};" + keep({ profiles: [{ id: 'a', name: 'Alap', light: 'paint', paintBase: '#00ff00' }], current: 'a' }) });
    await p.waitForFunction(() => rat.shown?.[1]?.[1] === 255); await p.evaluate(() => { window.bad = window.all = 0; setInterval(() => { all++; if (rat.shown[1][0] === 255) bad++; }, 10); window.war = setInterval(() => rat.rival([255, 0, 0]), 500); });
    await sleep(p, 5000); const share = await p.evaluate(() => bad / all); console.log(`idegen szín az idő ${Math.round(share * 100)}%-ában`); assert.ok(share < 0.2, String(share));
    await menu(p, 'Egér'); await p.getByText('Más is vezérli az egér fényét', { exact: true }).waitFor({ timeout: 6000 }); if (process.argv[3]) await p.screenshot({ path: `${process.argv[3]}/rival.png` }); await click(p, 'Kikapcsolom a Windows fényeit'); await p.evaluate(() => { for (let i = 0; i < 4; i++) rat.rival([255, 0, 0]); });
    await click(p, 'Logitech fényszolgáltatás leállítása'); await p.getByText('A Windows nem szól bele az egér fényébe.').waitFor({ timeout: 6000 }); await click(p, 'Visszakapcsolás'); assert.deepEqual(await p.evaluate(() => steps), ['windows', 'service', 'undo']);
    // Ébredéskor egyszer veszi vissza, nem nyolcszor, és rögtön a saját színe látszik
    await p.evaluate(() => { lampOn = false; }); await sleep(p, 2200); const takes = await p.evaluate(async () => { const f = rat.features[0x8071], run = rat.process.bind(rat); let n = 0; rat.process = (a, fn, x, o) => { if (a === f && fn === 5 && x[0] === 1) n++; return run(a, fn, x, o); }; await rat.activity(0); rat.control = 0; rat.shown = { 1: [9, 9, 9], 2: [9, 9, 9], 3: [9, 9, 9] }; await rat.activity(1); await new Promise((r) => setTimeout(r, 1300)); return n; });
    assert.ok(takes >= 1 && takes <= 2, `visszavétel: ${takes}`); assert.deepEqual(await p.evaluate(() => rat.shown[2]), [0, 255, 0]); await done(p);
  },
  async stuck() { // K2, K3, K4, A2, A4
    const p = await open(1320, 900); const mode = () => p.evaluate(() => dev.config[1]);
    await p.evaluate(() => { dev.config[1] = 5; }); await click(p, 'Hullám'); await p.waitForTimeout(700); const picked = (await stored(p)).profiles[0].hw.mode; assert.equal(await mode(), picked);
    await p.evaluate(() => { dev.config[1] = picked2 = 5; }).catch(() => p.evaluate(() => { dev.config[1] = 5; })); await click(p, 'Hullám'); await p.waitForFunction((m) => dev.config[1] === m, picked, { timeout: 3000 }); await sleep(p, 300);
    await p.evaluate(() => { dev.config[0] = 1; }); await p.getByLabel(/^Fényerő/).fill('2'); await p.waitForFunction(() => dev.config[1 + 0x40 + 1] === 2, null, { timeout: 3000 }); await p.evaluate(() => { dev.config[0] = 0; });
    // Elakad, és nem jön megszakadás-jelzés: magától veszi észre, és az új effekt sem vész el
    await p.evaluate(() => { const s = dev.sendReport.bind(dev); window.jam = true; dev.sendReport = async (i, d) => { if (jam) throw new Error('Failed to write the report.'); return s(i, d); }; }); await click(p, 'Lélegzés'); await p.getByText('Nincs billentyűzet, próbamód').waitFor({ timeout: 12000 }); await p.evaluate(() => { jam = false; });
    await p.getByText('Thock csatlakoztatva').waitFor({ timeout: 6000 }); const want = (await stored(p)).profiles[0].hw.mode; await p.waitForFunction((m) => dev.config[1] === m, want, { timeout: 4000 }); assert.notEqual(want, picked);
    // Egér: a beépített effekt visszajön ébredés után, és sötéten kilépve is
    await menu(p, 'Egér'); await click(p, 'Beépített effekt'); await p.waitForFunction(() => rat.effect); await p.evaluate(() => { rat.effect = null; rat.control = 0; }); await p.waitForFunction(() => rat.effect && rat.control === 3, null, { timeout: 4000 });
    await p.evaluate(() => { const s = rat.sendReport.bind(rat); window.mute = true; rat.sendReport = async (i, d) => { if (mute) throw new Error('Failed to write the report.'); return s(i, d); }; }); await p.waitForFunction(() => !rat.opened, null, { timeout: 9000 }); await p.evaluate(() => { mute = false; }); await p.waitForFunction(() => rat.opened, null, { timeout: 6000 }); await sleep(p, 800);
    await p.evaluate(() => { rat.effect = null; on.Tray({ dark: true }); }); await sleep(p, 500); await p.evaluate(() => on.Quit()); await p.waitForFunction(() => rat.effect && !rat.opened); assert.deepEqual(p.errs, []); await p.close();
  },
  async flash() { // S2
    const p = await open(1320, 900, { ready: false, before: 'rat.sectors.get(1)[40]^=1;{const run=rat.process.bind(rat);rat.process=(f,fn,p,o)=>{const r=run(f,fn,p,o);if(f===9&&fn===8)rat.sectors.get(1)[60]^=0x55;return r;};}' });
    await sleep(p, 7000); const first = await p.evaluate(() => rat.writes); await sleep(p, 7000); assert.equal(await p.evaluate(() => rat.writes), first, 'nem írja újra magától'); assert.ok(first <= 8); await menu(p, 'Egér'); await click(p, 'Újrapróbálás').catch(() => {}); await p.getByRole('heading', { name: 'Az egér memóriáját nem sikerült megjavítani' }).waitFor(); assert.ok((await stored(p)).mouse.broken[0xc092].profile.length); await p.close();
  },
  async header() { // K12: hely a Windows ablakgombjainak, fejhallgatóval és frissítésjelzővel is
    for (const [w, h] of [[1320, 900], [1180, 700], [1060, 560], [1001, 640], [900, 560], [830, 700], [760, 560]]) {
      const p = await open(w, h, { before: `bt.devs.get('aabbccddeeff').live=true;${keep({ headset: { addr: 'aabbccddeeff', name: 'WH-1000XM4 fejhallgató' } })}addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--controls','138px'));` });
      await p.locator('#headset-status').getByText('80%').waitFor({ state: 'attached' }); await p.locator('#update').waitFor(); await sleep(p, 100); const check = () => p.evaluate((W) => { const r = [...document.querySelectorAll('.brand, .profiles select, .profiles button, .devices > :not([hidden])')].map((e) => [e.id || e.className, e.getBoundingClientRect()]).filter(([, x]) => x.width), out = [];
        for (const [n, a] of r) { if (a.right > W - 137 && a.top < 48) out.push(`${n} az ablakgombok alatt`); for (const [m, b] of r) if (n < m && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`${n} és ${m} egymáson`); } return out; }, w);
      assert.deepEqual(await check(), [], `${w}×${h}`); if (process.argv[3]) await p.screenshot({ path: `${process.argv[3]}/fej-${w}.png` }); await p.evaluate(() => scrollTo(0, 300)); assert.equal(await p.evaluate(() => Math.round(document.querySelector('.top').getBoundingClientRect().top)), 0); await p.close();
    }
  },
  async rest() { // A3, A16, A19, A23, a Bluetooth háttérbeli visszacsatlakozása
    const p = await open(1320, 900, { before: "base.open=async()=>{throw new Error(\"Error invoking remote method 'open': Error: Nincs megadva, mit nyisson meg.\")};base.outputs=async()=>[{id:'x',name:'Egyik',main:true,peak:0},{id:'b',name:'Másik',main:false,peak:0}];window.aud=[];base.audio=async(i)=>{aud.push(i);if(i!==null)await new Promise(r=>setTimeout(r,120));window.live=i;return true;};base.update=async()=>{for(let i=0;i<40;i++)await new Promise(r=>setTimeout(r,50));throw new Error('vége');};" });
    await menu(p, 'Kiosztás'); await key(p, 15); await click(p, 'Okos billentyű'); await p.evaluate(() => on.Hotkey('15')); await p.getByText('Nincs megadva, mit nyisson meg.', { exact: true }).waitFor();
    await menu(p, 'Fények'); await click(p, 'Élő effekt'); await click(p, 'Hanglüktetés'); const src = p.getByLabel('Hangforrás'); await sleep(p, 400); await src.selectOption('out:b'); await sleep(p, 40); await src.selectOption('auto'); await sleep(p, 700); assert.equal(await p.evaluate(() => aud.at(-1)), '', 'az utolsó választás szól'); await p.getByText('Ezt hallom: Egyik').waitFor();
    await p.locator('#update').click(); await click(p, 'Frissítés és újraindítás'); for (let i = 0; i < 5; i++) { await p.keyboard.press('Escape'); await sleep(p, 40); } assert.equal(await p.evaluate(() => document.getElementById('dialog').open), true); await p.getByText('vége', { exact: true }).waitFor(); await click(p, 'Később'); await done(p);
    // Két böngészőlap
    const ctx = await browser.newContext(), q = await ctx.newPage(), r = await ctx.newPage(), url = p.url === undefined ? '' : new URL('../../dist/arclight.html', import.meta.url).href; for (const x of [q, r]) { await x.route('https://api.github.com/**', (y) => y.fulfill({ json: [] })); await x.goto(url); }
    await click(q, 'Új'); await q.locator('dialog input').fill('Második'); await q.keyboard.press('Enter'); await r.locator('#profile option', { hasText: 'Második' }).waitFor({ state: 'attached' }); await click(r, 'Festés'); assert.equal((await stored(q)).profiles.length, 2); await ctx.close();
  },
};
const only = process.argv[2] && process.argv[2] !== 'mind' ? process.argv[2].split(',') : Object.keys(T), bad = [];
for (let i = 0; i < only.length; i += 3) await Promise.all(only.slice(i, i + 3).map(async (n) => { try { await T[n](); console.log(`ok: ${n}`); } catch (e) { bad.push(n); console.log(`HIBA: ${n}: ${String(e.message).slice(0, 700)}\n${e.stack.split('\n').filter((l) => l.includes('hibak.mjs')).slice(0, 2).join('\n')}`); } }));
await browser.close(); assert.deepEqual(bad, []); console.log('hibapróbák rendben');
