// Az egér: kapcsolat, fény, DPI, gombok és mentés a saját memóriájába.
import { h, select, slider, toast } from '../app/ui.js';
import { hexToRgb, hsl, rgbToHex } from '../lights/effects.js';
import { DPI_LEVELS, GamingMouse, MOUSE_PRODUCTS, MOUSE_USAGE_PAGE, MOUSE_VENDOR, memory } from './protocol.js';
import { BUTTON_NAMES, CLICKS, MOUSE_MEDIA, SPECIAL, decodeButton, describeButton, encodeButton } from './buttons.js';
import { CLICK_EFFECTS, DPI_COLORS, clickMouse } from '../lights/reactions.js';
import { boost } from '../lights/color.js';
import { unseen } from '../app/seen.js';
import { OWN_EFFECTS, mouseZones, ownZones } from './lights.js';

const SVG = `<svg viewBox="0 0 100 172" aria-hidden="true">
<g class="halo"><path data-zone="0" d="M13 96c0 30 6 50 22 61"/><path data-zone="1" d="M35 157c9 6 21 6 30 0"/><path data-zone="2" d="M65 157c16-11 22-31 22-61"/></g>
<path class="body" d="M50 7C27 7 15 24 14 52c-1 22-3 34-1 52 3 34 16 60 37 60s34-26 37-60c2-18 0-30-1-52C85 24 73 7 50 7z"/>
<path class="line" d="M50 8v18M50 48v22M17 72c10-4 21-3 33-2 12-1 23-2 33 2"/><rect class="wheel" x="45" y="26" width="10" height="22" rx="5"/><rect class="line" x="46" y="54" width="8" height="8" rx="3"/><path class="line" d="M12 84l1 13M13 102l2 12"/>
<g class="strip"><path data-zone="0" d="M13 96c0 30 6 50 22 61"/><path data-zone="1" d="M35 157c9 6 21 6 30 0"/><path data-zone="2" d="M65 157c16-11 22-31 22-61"/></g></svg>`;
const LIGHTS = [['sync', 'Együtt a billentyűzettel'], ['own', 'Saját élő fény'], ['hw', 'Beépített effekt'], ['off', 'Kikapcsolva']];
const HW = { cycle: 'Színkör', wave: 'Hullám', breathing: 'Lélegzés', mix: 'Színkeverés', static: 'Állandó' };

export function createMouse(app) {
  const { state, persist, render, input } = app;
  let ms = null, busy = false, sending = false, tried = false, off = false, warned = false, draft = null, dpi = 0, picked = null, shownEffect = '', last = '', repeat = 0, lastAt = 0;
  // closing: épp zárja az eszközt; stopping: vészleállítás; attaching, saving: a futó művelet; confirming: a visszaszámláló ablak
  let scene = '', checkedAt = 0, sentAt = 0, retakes = 0;
  let effectAt = 0, halted = false; // egy sikertelen javítás után nem írja újra magától a memóriát
  let failing = 0, closing = false, stopping = false, attaching = null, saving = null, confirming = null;
  const clone = (o) => structuredClone(o);
  const holder = document.getElementById('mouse');
  holder.innerHTML = SVG;
  const paths = [...holder.querySelectorAll('[data-zone]')];
  const light = () => app.profile().mouse;
  const dirty = () => !!(ms?.info && draft && draft.some((v, i) => i < draft.length - 2 && v !== ms.profile[i]));

  /* ---------- Kapcsolat ---------- */
  const filters = MOUSE_PRODUCTS.map((productId) => ({ vendorId: MOUSE_VENDOR, productId, usagePage: MOUSE_USAGE_PAGE }));
  const matches = (d) => d.vendorId === MOUSE_VENDOR && MOUSE_PRODUCTS.includes(d.productId) && (d.collections ?? []).some((c) => c.usagePage === MOUSE_USAGE_PAGE);
  // A G HUB és az Arclight egyszerre nem kezelheti az egeret
  const hubRuns = async () => !!(await window.desktop?.hubRunning?.().catch(() => false));
  let hub = false;
  function attach(device) {
    if (ms || busy || closing || stopping) return Promise.resolve();
    busy = true; // már itt foglalt: két egyszerre érkező csatlakozás egymás válaszait venné el
    attaching = join(device).finally(() => { busy = false; attaching = null; });
    return attaching.then(afterAttach);
  }
  async function join(device) {
    const was = hub; hub = await hubRuns();
    if (hub !== was) render(); // csak változáskor: különben a félig beírt szöveg is elveszne
    if (hub || stopping || off) return;
    const next = new GamingMouse(device);
    next.onRepair = (raw) => { state.mouse.broken[device.productId] = raw; persist(); }; // a javítás előtti tartalom megmarad
    try {
      await next.open();
      const healed = await next.heal();
      // Egy meg nem erősített mentés után húzták ki, vagy közben bezárult a program: visszaáll az előző
      const undo = state.mouse.unconfirmed;
      if (undo?.pid === device.productId && next.info && undo.profile.length === next.info.size && next.profile.some((v, i) => i < undo.profile.length - 2 && v !== undo.profile[i])) {
        await next.saveProfile(Uint8Array.from(undo.profile));
        state.mouse.saved = undo.saved; toast('Visszaállt az egér előző, működő beállítása.');
      } else if (healed.includes('memória')) { state.mouse.saved = {}; toast('Az egér memóriája hibás volt. Megjavítottam, már magától is működik.'); } else if (healed.includes('gombok')) toast('Visszakapcsoltam az egér gombjait, már a G HUB nélkül is kattint.');
      state.mouse.unconfirmed = null; confirming?.close();
      next.onLevel = (i) => { const list = ms?.info ? memory.levels(ms.profile) : []; if (list.length && i >= list.length) { ms.setDpiLevel(0).catch(() => {}); return; } if (list[i]) changed(list[i], i, list.length); };
      dpi = next.index.dpi ? await next.currentDpi() : 0;
      ms = next; tried = true; shownEffect = ''; last = ''; failing = 0;
      state.mouse.off = false; state.mouse.smart = clone(state.mouse.saved);
      if (ms.info) { draft = ms.profile.slice(); if (!state.mouse.broken[device.productId]) state.mouse.backup[device.productId] ??= [...ms.profile]; }
      persist();
    } catch (e) { if (next.wrote && !halted) { halted = true; render(); } await next.close().catch(() => {}); throw e; }
  }
  async function afterAttach() {
    if (stopping || !ms) return;
    app.refreshSlots(); render();
  }
  async function fix() {
    if (!ms || busy) return;
    const mine = ms; busy = true;
    try { await mine.factoryReset(); draft = mine.profile?.slice() ?? null; last = ''; shownEffect = ''; state.mouse.smart = {}; state.mouse.saved = {}; state.mouse.unconfirmed = null; if (mine.index.dpi) dpi = await mine.currentDpi(); toast('Az egér gyári gombokkal és DPI-vel működik.'); } catch (e) { app.fail(e); } finally { busy = false; }
    app.refreshSlots(); persist(); render();
  }
  // Magától csatlakozik, hacsak le nem választottad. Ha elindul a G HUB, elengedi az egeret; ha leáll, visszaveszi és rendbe teszi.
  async function auto() {
    if (busy || closing || stopping || saving || !navigator.hid) return;
    if (ms) { if (await hubRuns() && ms && !busy && !saving) { hub = true; await drop('Elindult a Logitech G HUB, ezért elengedtem az egeret. Ha bezárod, magától visszaveszem.'); } return; }
    if (off || state.mouse.off || halted) return;
    try { const d = (await navigator.hid.getDevices()).find(matches); if (d) await attach(d); } catch (e) { if (!warned) { warned = true; app.fail(e); } }
  }
  async function connect() {
    warned = false; off = false; halted = false;
    hub = await hubRuns();
    if (hub) { render(); return; }
    const [d] = await navigator.hid.requestDevice({ filters });
    if (d) await attach(d);
  }
  async function drop(message) {
    const old = ms; if (!old || stopping) return;
    ms = null; draft = null; picked = null; closing = true; failing = 0;
    if (message) toast(message, true);
    render();
    await old.close().catch(() => {});
    closing = false;
  }
  // Elköszönéskor a beépített effekt marad az egéren, minden másnál visszakapja a saját fényét
  async function leaveLight() {
    const w = light().hw;
    // Akkor is visszaadja, ha épp újra át akarta venni: olyankor az egér még a program színén áll
    try { if (light().light !== 'hw') await ms.releaseLights(); else if (!shownEffect || !ms.owned) await ms.setEffect({ ...w, color: hexToRgb(w.color) }); } catch { /* magától is visszaáll */ }
  }
  async function disconnect() {
    if (busy || saving) { toast('Az egér még ment. Próbáld újra egy pillanat múlva.', true); return; }
    off = true; state.mouse.off = true; persist();
    busy = true; // közben a fényküldés nem veheti vissza
    try { await leaveLight(); await drop(); } finally { busy = false; }
  }
  navigator.hid?.addEventListener('disconnect', (e) => { if (ms?.device === e.device) drop('Az egér lecsatlakozott.'); });
  navigator.hid?.addEventListener('connect', (e) => { if (!e.device || matches(e.device)) { halted = false; warned = false; } setTimeout(auto, 500); });
  setInterval(auto, 2500);

  /* ---------- DPI-váltás jelzése ---------- */
  let shown = null, dpiTimer = null;
  const gone = new Set(); // szintek, amelyeket ebben a munkamenetben kivettél
  // A DPI és a gyakoriság magától mentődik: kattintani ezekkel mindig lehet, ezért nem kell külön jóváhagyni.
  // Az utolsó változtatás után vár egy kicsit, hogy húzás közben ne írja fölöslegesen a memóriát.
  function dpiChanged() { clearTimeout(dpiTimer); dpiTimer = setTimeout(saveDpi, 900); }
  function saveDpi() {
    if (!ms?.info || !draft || stopping) return;
    if (busy || saving) { dpiChanged(); return; }
    const next = memory.withDpi(ms.profile, draft); if (next.every((v, i) => v === ms.profile[i])) return;
    const before = memory.levels(ms.profile), after = memory.levels(next); for (const v of before) if (!after.includes(v)) gone.add(v); for (const v of after) gone.delete(v);
    const mine = ms, m = state.mouse, undo = { pid: ms.device.productId, profile: [...ms.profile], saved: clone(m.saved) };
    saving = (async () => {
      m.unconfirmed = undo; persist(); // ha közben kihúzod, a következő csatlakozás helyreállítja
      const ok = await write(next, true);
      if (ok || (ms === mine && mine.onboard && mine.used && !mine.damaged)) { m.unconfirmed = null; persist(); }
      if (ok) toast(`DPI elmentve az egérre: ${after.join(', ')}`);
    })().finally(() => { saving = null; render(); });
    render();
  }
  function changed(value, level, count) {
    if (value === dpi) return;
    dpi = value;
    const note = document.getElementById('dpi-now'); if (note) note.textContent = dpiText();
    app.osd('dpi', `${value} DPI`, { level, count, tone: level >= 0 ? rgbToHex(DPI_COLORS[level % DPI_COLORS.length]) : undefined });
    if (state.dpiLight && level >= 0) shown = { level, count, until: performance.now() + 1500 };
  }
  // Az egér jelzi a váltást; ha egy változata mégsem, a ritka lekérdezés akkor is észreveszi
  setInterval(async () => {
    if (!ms?.info || !ms.index.dpi || busy) return;
    const mine = ms;
    try { const v = await mine.currentDpi(); if (ms === mine && !busy) { const list = memory.levels(ms.profile); if (gone.has(v) && !list.includes(v)) await mine.setDpiLevel(0); else changed(v, list.indexOf(v), list.length); } failing = 0; } catch (e) { if (ms === mine && !busy) trouble(e); }
  }, 1000);
  const dpiShow = (now) => (shown && now < shown.until ? shown : null);
  const dpiText = () => `Most: ${dpi} DPI.`;

  // Egy-egy kimaradt válasz nem szakadás; ha négy másodpercig semmi nem megy át, újracsatlakozik
  function trouble(e) {
    failing ||= performance.now(); console.warn('Egér:', e.message);
    if (performance.now() - failing > 4000) { failing = 0; drop(`Megszakadt a kapcsolat az egérrel: ${e.message}`); }
  }

  /* ---------- Fény ---------- */
  function preview(m, t) {
    const w = m.hw, c = hexToRgb(w.color), k = w.brightness / 100, s = t * (5000 / w.period) * 0.2;
    return [0, 1, 2].map((i) => (w.mode === 'static' ? c : w.mode === 'breathing' ? c.map((v) => v * Math.sin(Math.PI * (s % 1)) ** 2) : hsl(s + (w.mode === 'cycle' ? 0 : i * (w.right ? -0.12 : 0.12)))).map((v) => v * k));
  }
  function tick(colors, keys, now, dark, clicks = []) {
    const m = light(), t = now / 1000, level = dark ? null : dpiShow(now);
    let zones = dark || m.light === 'off' ? [[0, 0, 0], [0, 0, 0], [0, 0, 0]] : m.light === 'sync' ? mouseZones(colors, keys).map((c) => boost(c, m.bright / 100).map(Math.round)) : m.light === 'own' ? ownZones(m, t * m.speed, input) : preview(m, t);
    if (level) zones = [0, 1, 2].map(() => DPI_COLORS[level.level % DPI_COLORS.length]);
    else if (!dark && ['sync', 'own'].includes(m.light)) zones = clickMouse(zones, clicks, t).map((c) => c.map(Math.round));
    if (!unseen() && !holder.hidden) for (const p of paths) p.style.stroke = `rgb(${zones[p.dataset.zone].map((v) => 34 + Math.round(v * 0.867))})`;
    if (!ms || busy || sending) return;
    // Téma- vagy profilváltáskor újra átveszi a fényt, közben pedig másodpercenként ellenőrzi, hogy nála van-e
    const now2 = performance.now(), name = `${app.profile().id}/${app.profile().light}/${app.profile().live.effect}/${m.light}`;
    if (name !== scene) { scene = name; ms.owned = false; last = ''; shownEffect = ''; }
    const effect = m.light === 'hw' && !dark && !level ? JSON.stringify(m.hw) : '';
    // Pihenés, ébredés vagy egy másik program közbeszólása után azonnal újraküldi a saját színét, nem várja ki a másodpercet
    if (ms.stale) { ms.stale = false; last = ''; }
    // A beépített effekt minden újraküldéskor elölről indul, ezért azt csak akkor küldi, ha tényleg átírták, és legfeljebb másodpercenként
    if (ms.invaded && now2 - effectAt > 1000) { ms.invaded = false; shownEffect = ''; }
    if (ms.recheck && now2 - checkedAt > 200) { ms.recheck = false; checkedAt = 0; }
    let job = null, asked = true;
    if (now2 - checkedAt > 1000) { checkedAt = now2; job = async () => { const lost = await ms.checkLights(); asked = lost !== null; if (lost) { retakes++; last = ''; if (lost !== 'again') shownEffect = ''; } }; } else if (effect) { if (effect !== shownEffect || !ms.owned) job = async () => { await ms.setEffect({ ...m.hw, color: hexToRgb(m.hw.color) }); shownEffect = effect; effectAt = now2; last = ''; }; } else {
      const key = zones.join();
      // Az egér egy képkockát késik, ezért változás után még kétszer elküldi az utolsót
      if (key !== last) repeat = 2; else if (repeat > 0) repeat--; else if (now - lastAt < 1000) return;
      job = async () => { await ms.setZones(zones); last = key; lastAt = now; shownEffect = ''; };
    }
    if (!job) return;
    sending = true;
    job().then(() => { if (asked) { failing = 0; sentAt = performance.now(); } }).catch(trouble).finally(() => { sending = false; });
  }
  // Kilépéskor a meg nem erősített mentés visszaáll, a futó írás befejeződik
  async function quit() {
    off = true;
    await attaching?.catch(() => {});
    confirming?.close(); await saving?.catch(() => {});
    if (!ms) return;
    busy = true;
    await leaveLight();
    await ms.close().catch(() => {});
  }

  /* ---------- Mentés ---------- */
  // keep: a többi, még el nem mentett módosítás megmarad a tervezetben
  async function write(next, keep = false) {
    const mine = ms; busy = true;
    try { await mine.saveProfile(next); if (ms === mine) draft = keep && draft ? memory.withDpi(draft, mine.profile) : mine.profile.slice(); await mine.setDpiLevel(memory.start(mine.profile)).catch(() => {}); if (mine.index.dpi) dpi = await mine.currentDpi(); return true; } catch (e) { if (!stopping) app.fail(e); return false; } finally { busy = false; }
  }
  function save(next = draft, done = 'Az egér beállításai elmentve', smart = clone(state.mouse.smart)) {
    if (!ms || busy || saving) return;
    if (!memory.usable(next, ms.info.buttons)) { toast('Maradjon legalább egy bal és egy jobb kattintás a gombokon, különben nem tudnád használni az egeret.', true); return; } // semmi nem íródott, nincs mit visszaállítani
    saving = saveNow(next, done, smart).finally(() => { saving = null; render(); });
    render();
  }
  async function saveNow(next, done, smart) {
    const undo = { pid: ms.device.productId, profile: [...ms.profile], saved: clone(state.mouse.saved) }, m = state.mouse;
    // Írás előtt feljegyzi, mire álljon vissza: áramszünet vagy kihúzás után is megvan
    m.unconfirmed = undo; persist();
    if (!await write(next)) { if (ms?.onboard && ms.used && !ms.damaged && undo.profile.every((v, i) => i >= undo.profile.length - 2 || v === ms.profile[i])) { m.unconfirmed = null; persist(); } render(); return; } // ha az előző ép maradt, nincs teendő; különben a feljegyzés megmarad: a következő csatlakozás biztosan helyreállítja
    m.saved = smart; m.smart = clone(smart); app.refreshSlots(); persist(); render();
    // Ha a gombok nem működnek, nem tudnál kattintani: ezért jóváhagyás nélkül magától visszaáll
    const kept = await keepIt();
    if (stopping || m.unconfirmed !== undo) return; // vészleállítás, vagy az újracsatlakozás már visszaállította
    if (kept) { m.unconfirmed = null; toast(done); persist(); render(); return; }
    if (!ms) return; // kihúzták: a következő csatlakozáskor áll vissza
    m.saved = undo.saved; m.smart = clone(undo.saved); app.refreshSlots();
    if (await write(Uint8Array.from(undo.profile))) { m.unconfirmed = null; toast('Visszaállt az előző beállítás.'); }
    persist(); render();
  }
  function discard() { state.mouse.smart = clone(state.mouse.saved); app.refreshSlots(); draft = ms.profile.slice(); persist(); render(); }
  function keepIt(seconds = 15) {
    const dlg = document.getElementById('confirm'); // külön ablak: egy épp nyitott másikat nem írhat felül
    return new Promise((resolve) => {
      let left = seconds, answer = false;
      const text = h('p', { class: 'soft' }, ''), show = () => { text.textContent = `Próbáld ki a gombokat. Ha nem erősíted meg, ${left} másodperc múlva visszaáll az előző beállítás.`; };
      const timer = setInterval(() => { left--; if (left <= 0) dlg.close(); else show(); }, 1000);
      show();
      dlg.replaceChildren(h('div', { class: 'stack' }, h('h2', {}, 'Működnek az egér gombjai?'), text, h('div', { class: 'row' }, h('button', { class: 'cap strong', onclick: () => { answer = true; dlg.close(); } }, 'Igen, megtartom'), h('button', { class: 'cap', onclick: () => dlg.close() }, 'Visszaállítás'))));
      dlg.onclose = () => { clearInterval(timer); confirming = null; resolve(answer); };
      dlg.showModal(); confirming = dlg;
    });
  }
  // Vészleállításhoz: ha kell, csatlakozik is, és gyári állapotba teszi. Szöveget ad vissza, ha nem sikerült.
  async function emergency() {
    stopping = true; off = true;
    await attaching?.catch(() => {});
    if (await hubRuns()) await window.desktop.hubClose().catch(() => {}); // különben közben felülírná
    confirming?.close(); await saving?.catch(() => {}); // a félkész mentést megvárja, a visszaállást kihagyja
    let mine = ms;
    try {
      busy = true;
      if (!mine) { const d = (await navigator.hid?.getDevices() ?? []).find(matches); if (!d) return ''; mine = new GamingMouse(d); await mine.open(); }
      mine.stopped = true;
      await mine.factoryReset();
      return '';
    } catch (e) { return `Egér: ${e.message}`; } finally {
      Object.assign(state.mouse, { smart: {}, saved: {}, unconfirmed: null });
      await mine?.close().catch(() => {});
      ms = null; draft = null; busy = false; stopping = !!window.desktop; // a telepített program rögtön kilép
    }
  }
  function restore() {
    const old = state.mouse.backup[ms.device.productId];
    if (!old || old.length !== ms.info.size) { toast('Ehhez az egérhez nincs mentett eredeti beállítás.', true); return; }
    save(Uint8Array.from(old), 'Az egér eredeti beállításai visszaállítva', {});
  }
  // Az okos gombok jelkódja a Beállításokban változhat: ilyenkor a tervezet is követi
  function syncSmart() {
    if (!draft || !ms?.info) return;
    for (const i of Object.keys(state.mouse.smart)) { const code = app.slotCode(`m${i}`); if (code) memory.setButton(draft, Number(i), encodeButton({ type: 'key', mods: code[1], usage: code[2] })); }
  }

  /* ---------- Más program is írja a fényt ---------- */
  // A Windows Update felrakja a Logitech LampArray szolgáltatást, ami a G HUB nélkül is fut, és a Windows Dinamikus megvilágítását küldi az egérre.
  let rivals = { names: [], dynamic: false, lamp: false }, told = false, solving = false, noted = '';
  const fought = () => !!ms && (ms.contested || (rivals.lamp && rivals.dynamic));
  setInterval(async () => {
    if (!ms || solving || !window.desktop?.lightRivals) return;
    try { rivals = await window.desktop.lightRivals() ?? rivals; } catch { return; }
    if (fought() && !told) { told = true; toast('Más is vezérli az egér fényét. Az Egér oldalon egy gombbal kikapcsolhatod.', true); }
    if (JSON.stringify([rivals, fought()]) !== noted) { noted = JSON.stringify([rivals, fought()]); render(); }
  }, 4000);
  async function calm(step, done) {
    solving = true; render();
    try { await window.desktop.lightRivalFix(step); state.mouse.calmed = step !== 'undo'; persist(); if (ms) { ms.intruders = []; ms.owned = false; } rivals = await window.desktop.lightRivals(); toast(done); } catch (e) { app.fail(e); } finally { solving = false; render(); }
  }
  function rivalNote() {
    const fix = !!window.desktop?.lightRivalFix;
    if (!fought()) return fix && state.mouse.calmed && h('div', { class: 'row' }, h('span', { class: 'soft' }, 'A Windows nem szól bele az egér fényébe.'), h('button', { class: 'quiet', disabled: solving, onclick: () => calm('undo', 'A Windows Dinamikus megvilágítása újra működik') }, 'Visszakapcsolás'));
    const other = rivals.names.join(', ');
    return h('div', { class: 'stack wide', role: 'status' }, h('b', {}, 'Más is vezérli az egér fényét'),
      h('p', {}, rivals.lamp ? (rivals.dynamic ? 'A Windows Dinamikus megvilágítása a saját színeit küldi az egérre. Ettől villog, vagy vált néha magától színt.' : 'A Dinamikus megvilágítás már ki van kapcsolva, de a Logitech fényszolgáltatása még mindig küldi a színeit. A leállításához a Windows engedélyt kér.') : other ? `Ez a program is fut, és szintén írja az egér fényét: ${other}. Zárd be, a tálcáról is.` : 'Egy másik program is küld színeket az egérre. Zárd be a többi fényvezérlő programot, a tálcáról is.'),
      fix && rivals.lamp && h('button', { class: 'cap strong', disabled: solving, onclick: () => (rivals.dynamic ? calm('windows', 'A Dinamikus megvilágítás kikapcsolva') : calm('service', 'A Logitech fényszolgáltatása leállítva')) }, solving ? 'Egy pillanat…' : rivals.dynamic ? 'Kikapcsolom a Windows fényeit' : 'Logitech fényszolgáltatás leállítása'));
  }

  /* ---------- Felület ---------- */
  const setting = (title, text, control) => h('div', { class: 'setting' }, h('span', {}, title), h('p', { class: 'soft' }, text), control);
  const color = (value, set, label) => h('input', { type: 'color', value, 'aria-label': label, oninput: (e) => { set(e.target.value); persist(); } });
  function lightCard() {
    const m = light(), w = m.hw, percent = (v) => `${v}%`;
    const body = {
      sync: () => [h('p', { class: 'soft' }, 'Az egér három fényzónája a billentyűzet bal, középső és jobb harmadát követi. Minden effekt, jelenet, zene és játék átmegy rá.'), slider('Fényerő', m.bright, [5, 200, 5], (v) => (v > 100 ? `${v}% ⚡` : `${v}%`), (v) => { m.bright = v; persist(); })],
      own: () => [h('div', { class: 'choices' }, Object.entries(OWN_EFFECTS).map(([id, name]) => h('button', { class: 'cap', pressed: m.effect === id, onclick: () => { m.effect = id; persist(); render(); } }, name))),
        m.effect === 'static' ? h('div', { class: 'row' }, ['Bal', 'Közép', 'Jobb'].map((n, i) => h('label', { class: 'row' }, n, color(m.zones[i], (v) => { m.zones[i] = v; }, `${n} zóna színe`))))
          : m.effect !== 'spectrum' && h('div', { class: 'row' }, 'Színek', m.stops.map((c, i) => color(c, (v) => { m.stops[i] = v; }, `Egér ${i + 1}. szín`))),
        m.effect === 'flash' && app.audioPicker(),
        !['static', 'flash'].includes(m.effect) && slider('Sebesség', m.speed, [0.2, 4, 0.1], (v) => `${v.toFixed(1)}×`, (v) => { m.speed = v; persist(); }), slider('Fényerő', m.bright, [5, 200, 5], (v) => (v > 100 ? `${v}% ⚡` : `${v}%`), (v) => { m.bright = v; persist(); })],
      hw: () => [h('div', { class: 'choices' }, Object.entries(HW).map(([id, name]) => h('button', { class: 'cap', pressed: w.mode === id, onclick: () => { w.mode = id; persist(); render(); } }, name))),
        ['static', 'breathing'].includes(w.mode) && h('label', { class: 'row' }, 'Szín', color(w.color, (v) => { w.color = v; }, 'Egér színe')),
        w.mode !== 'static' && [slider('Sebesség', 21 - w.period / 1000, [1, 20, 1], (v) => `${v}/20`, (v) => { w.period = (21 - v) * 1000; persist(); }), slider('Fényerő', w.brightness, [5, 100, 5], percent, (v) => { w.brightness = v; persist(); })],
        w.mode === 'wave' && h('div', { class: 'row' }, 'Irány', [[true, 'Jobbra'], [false, 'Balra']].map(([v, n]) => h('button', { class: 'cap', pressed: w.right === v, onclick: () => { w.right = v; persist(); render(); } }, n))),
        h('p', { class: 'soft' }, 'Az egér maga futtatja, az Arclight bezárása után is megmarad, amíg ki nem húzod.'),
        ms?.info && ['static', 'breathing', 'cycle'].includes(w.mode) && h('button', { class: 'cap', onclick: () => { memory.setLight(draft, { ...w, color: hexToRgb(w.color) }); render(); toast('Bekerült a tervezetbe. A mentéshez kattints lent a Mentés az egérre gombra.'); } }, 'Ezt jegyezze meg az egér is')],
      off: () => [h('p', { class: 'soft' }, 'Az egér sötét marad, amíg az Arclight fut.')],
    };
    return h('div', { class: 'card stack' }, h('h2', {}, 'Fény'), rivalNote(), h('div', { class: 'segments', role: 'group', 'aria-label': 'Egér fénye' }, LIGHTS.map(([id, name]) => h('button', { class: 'segment', pressed: m.light === id, onclick: () => { m.light = id; persist(); render(); } }, name))), body[m.light]());
  }
  function reactCard() {
    const c = state.click, check = (label, on, set) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => { set(e.target.checked); persist(); render(); } }), label);
    return h('div', { class: 'card stack' }, h('h2', {}, 'Reagálás'),
      check('Kattintásra fény indul az egérből a billentyűzetre', c.on, (v) => { c.on = v; }),
      c.on && [['left', 'Bal klikk'], ['right', 'Jobb klikk']].map(([id, name]) => h('div', { class: 'row' }, h('b', {}, name), Object.entries(CLICK_EFFECTS).map(([k, label]) => h('button', { class: 'cap', 'aria-label': `${name}: ${label}`, pressed: c[id] === k, onclick: () => { c[id] = k; persist(); render(); } }, label)))),
      c.on && h('p', { class: 'soft' }, 'Élő effekt és Festés közben működik. A csatás jelenetekben a kattintás az egérre lő: a tank eltalálja, és felrobban.'),
      check('DPI-váltáskor színnel és a számsorral jelzi a fokozatot', state.dpiLight, (v) => { state.dpiLight = v; }));
  }
  const roles = new Map(); // a kikapcsolt szint szerepe: visszakapcsoláskor visszakapja
  function dpiCard() {
    const list = memory.levels(draft), start = memory.start(draft), shift = memory.shift(draft), r = ms.dpiRange ?? { min: 200, max: 8000, step: 50 };
    const put = (l, s = start, x = shift) => { memory.setLevels(draft, l, s, x); dpiChanged(); render(); };
    // A kikapcsolt szintek nincsenek az egéren, csak a program jegyzi meg őket. Ugyanoda kerülnek vissza, növekvő sorrendben.
    const store = state.mouse, parked = store.parked.filter((v) => !list.includes(v)).sort((a, b) => a - b);
    const rows = list.map((value, i) => ({ value, i })); for (const value of parked) { const at = rows.findIndex((x) => x.value > value); rows.splice(at < 0 ? rows.length : at, 0, { value, i: -1 }); }
    const park = (...v) => { store.parked = [...new Set([...store.parked, ...v])].slice(-8); persist(); }, unpark = (v) => { store.parked = store.parked.filter((x) => x !== v); persist(); };
    const without = (i) => put(list.filter((_, j) => j !== i), start > i || start === list.length - 1 ? Math.max(0, start - 1) : start, shift > i || shift === list.length - 1 ? Math.max(0, shift - 1) : shift);
    const flip = (x) => {
      if (x.i >= 0) { roles.set(x.value, { start: x.i === start, shift: x.i === shift }); park(x.value); without(x.i); return; }
      const role = roles.get(x.value);
      const at = list.findIndex((v) => v > x.value), i = at < 0 ? list.length : at; put([...list.slice(0, i), x.value, ...list.slice(i)], role?.start ? i : start >= i ? start + 1 : start, role?.shift ? i : shift >= i ? shift + 1 : shift);
    };
    const three = [400, 800, 1600].filter((v) => v >= r.min && v <= r.max);
    const snap = (v) => Math.max(r.min, Math.min(r.max, Math.round(v / r.step) * r.step));
    return h('div', { class: 'card stack' }, h('h2', {}, 'DPI'), h('p', { class: 'soft', id: 'dpi-now' }, dpiText()),
      h('p', { class: 'soft' }, 'A DPI gomb csak a bekapcsolt szintek között lépked. Amit itt átállítasz, magától elmentődik az egérre.'),
      h('div', { class: 'levels' }, rows.map((x, n) => {
        const { value: v, i } = x, on = i >= 0, set = (to) => { if (on) { if (to !== v) unpark(v); put(list.map((y, j) => (j === i ? to : y))); } else if (to !== v) { unpark(v); park(to); render(); } };
        const box = h('input', { type: 'number', min: r.min, max: r.max, step: r.step, value: v, 'aria-label': `${n + 1}. szint DPI`, onchange: (e) => set(snap(Number(e.target.value) || v)) });
        return h('div', { class: on ? 'level' : 'level idle' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on, disabled: on ? list.length < 2 : list.length >= DPI_LEVELS, 'aria-label': `${v} DPI bekapcsolva`, onchange: () => flip(x) }), h('b', {}, `${n + 1}.`)),
          h('input', { type: 'range', min: r.min, max: r.max, step: r.step, value: v, 'aria-label': `${n + 1}. szint csúszka`, oninput: (e) => { box.value = e.target.value; }, onchange: (e) => set(Number(e.target.value)) }), box,
          h('label', { class: 'check' }, h('input', { type: 'radio', name: 'dpi-start', 'aria-label': `${v} DPI legyen az induló`, checked: i === start, disabled: !on, onchange: () => put(list, i) }), 'Induló'),
          h('label', { class: 'check' }, h('input', { type: 'radio', name: 'dpi-shift', 'aria-label': `${v} DPI legyen a célzó`, checked: i === shift, disabled: !on, onchange: () => put(list, start, i) }), 'Célzó'),
          rows.length > 1 && (!on || list.length > 1) && h('button', { class: 'quiet', 'aria-label': `${n + 1}. szint törlése`, onclick: () => { unpark(v); if (on) without(i); else render(); } }, 'Törlés'));
      })),
      h('div', { class: 'row' }, three.length === 3 && list.join() !== three.join() && h('button', { class: 'cap', onclick: () => { park(...list.filter((v) => !three.includes(v))); put(three, 1, 0); } }, 'Csak 400, 800 és 1600'),
        rows.length < DPI_LEVELS && h('button', { class: 'cap', onclick: () => put([...list, snap(Math.min(r.max, Math.max(...rows.map((x) => x.value)) * 2))]) }, 'Szint hozzáadása')),
      h('p', { class: 'soft' }, 'A célzó szint akkor él, amíg nyomva tartod a hozzá rendelt gombot. A gombot lent, a Gomboknál állíthatod be.'),
      ms.rates?.length > 0 && setting('Lekérdezési gyakoriság', 'Milyen sűrűn jelenti az egér a mozgást.', select(memory.rate(draft), ms.rates.map((x) => [x, `${1000 / x} Hz`]), (v) => { memory.setRate(draft, Number(v)); dpiChanged(); render(); }, { 'aria-label': 'Egér lekérdezési gyakorisága' })));
  }
  function buttonsCard() {
    const count = Math.min(ms.info.buttons, BUTTON_NAMES.length), action = (i) => state.mouse.smart[i] ?? decodeButton(memory.button(draft, i));
    const describe = (i) => { const a = action(i); return a.type === 'smart' ? app.describe(a) : describeButton(a, state.legend); };
    return h('div', { class: 'card stack' }, h('h2', {}, 'Gombok'), h('div', { class: 'mouse-buttons' }, Array.from({ length: count }, (_, i) => h('button', { class: 'mouse-button', pressed: picked === i, onclick: () => { picked = picked === i ? null : i; render(); } }, h('b', {}, BUTTON_NAMES[i]), h('span', {}, describe(i))))),
      picked === null ? h('p', { class: 'soft' }, 'Válaszd ki a gombot, amelyiknek más feladatot adnál.') : editor(picked, action(picked)));
  }
  function editor(i, a) {
    const put = (next) => {
      if (typeof next === 'function') next = next(state.mouse.smart[i] ?? decodeButton(memory.button(draft, i))); // a legfrissebb állapotot módosítja
      if (next.type === 'smart') { state.mouse.smart[i] = next; app.refreshSlots(); if (!app.slotCode(`m${i}`)) { delete state.mouse.smart[i]; return; } if (state.mouse.saved[i]) state.mouse.saved[i] = clone(next); syncSmart(); } else { if (state.mouse.smart[i]) { delete state.mouse.smart[i]; app.refreshSlots(); } memory.setButton(draft, i, encodeButton(next)); }
      persist(); render();
    };
    const kinds = [['click', 'Kattintás', () => ({ type: 'click', bit: [1, 2, 4, 8, 16][i] ?? 1 })], ['special', 'DPI', () => ({ type: 'special', code: 5 })], ['key', 'Billentyű vagy kombináció', () => ({ type: 'key', usage: 0x06, mods: 1 })], ['raw', 'Média', () => ({ type: 'raw', code: MOUSE_MEDIA[0][2] })],
      ['smart', 'Okos gomb', () => ({ type: 'smart', do: 'next', value: '', trusted: true })], ['off', 'Kikapcsolva', () => ({ type: 'off' })]];
    return h('div', { class: 'stack wide' }, h('div', { class: 'choices' }, kinds.map(([id, name, make]) => h('button', { class: 'cap', pressed: a.type === id, onclick: () => { if (a.type === id) return; if (id === 'smart' && !window.desktop) { toast('Az okos gombok a telepített Windows-programban működnek.', true); return; } put(make()); } }, name))),
      a.type === 'click' && select(a.bit, CLICKS.map(([n, b]) => [b, n]), (v) => put({ type: 'click', bit: Number(v) }), { 'aria-label': 'Kattintás' }),
      a.type === 'special' && select(a.code, SPECIAL.map(([n, c]) => [c, n]), (v) => put({ type: 'special', code: Number(v) }), { 'aria-label': 'DPI funkció' }),
      a.type === 'raw' && select(a.code.join(), MOUSE_MEDIA.map((m) => [m[2].join(), m[0]]), (v) => put({ type: 'raw', code: v.split(',').map(Number) }), { 'aria-label': 'Médiafunkció' }),
      a.type === 'key' && app.keyEditor(a, put), a.type === 'smart' && app.smartEditor(a, put));
  }
  function panel() {
    if (!navigator.hid) return [h('p', {}, 'Ez a böngésző nem éri el az egeret. Nyisd meg Chrome-ban vagy Edge-ben.')];
    syncSmart();
    const intro = ms ? h('div', { class: 'row' }, h('p', {}, `${ms.device.productName || 'G102 LIGHTSYNC'} csatlakoztatva.`), h('button', { class: 'cap', onclick: async () => { if (await app.ask({ title: 'Megjavítod az egeret?', text: 'Gyári gombok és DPI kerül a memóriájába, így bármilyen program nélkül is működik.', ok: 'Javítás' })) await fix(); } }, 'Egér javítása'), h('button', { class: 'cap', onclick: disconnect }, 'Egér leválasztása'))
      : hub ? h('div', { class: 'card stack' }, h('h2', {}, 'Fut a Logitech G HUB'), h('p', {}, 'A két program egyszerre nem kezelheti az egeret, mert összekeverik a gombjait. Zárd be a G HUB-ot, és magától átveszem.'), h('div', { class: 'row' }, h('button', { class: 'cap strong', onclick: async () => { await window.desktop.hubClose().catch(app.fail); await new Promise((done) => setTimeout(done, 1500)); connect().catch(app.fail); } }, 'G HUB bezárása és csatlakozás'), h('button', { class: 'cap', onclick: () => { hub = false; render(); } }, 'Mégse')))
      : halted ? h('div', { class: 'card stack' }, h('h2', {}, 'Az egér memóriáját nem sikerült megjavítani'), h('p', {}, 'Nem próbálom újra magamtól, mert minden írás koptatja. A gombok program nélkül is kattintanak. Húzd ki, várj 10 másodpercet, és dugd vissza, vagy próbáld újra itt.'), h('button', { class: 'cap strong', onclick: () => connect().catch(app.fail) }, 'Újrapróbálás'))
      : h('div', { class: 'card stack' }, h('h2', {}, 'Logitech G102 / G203 LIGHTSYNC'), h('p', {}, 'Csatlakoztasd az egeret, és innen állíthatod a fényét, a DPI-t és a gombjait. A G HUB nem kell hozzá: zárd be, a tálcáról is, mert a kettő egymás beállításait írná felül.'), h('button', { class: 'cap strong', onclick: () => connect().catch(app.fail) }, 'Egér csatlakoztatása'));
    if (!ms) return [intro, h('div', { class: 'cols even' }, lightCard(), reactCard())];
    return [intro, h('div', { class: 'cols even' }, lightCard(), ms.info ? h('div', { inert: !!saving, class: 'fill' }, dpiCard()) : h('div', { class: 'card stack' }, h('h2', {}, 'DPI és gombok'), h('p', {}, 'Ennek a változatnak a memóriáját nem ismerem, ezért nem írom. A fény működik. A hibakeresési adatokból be tudom tanítani.'))),
      h('div', { class: 'below' }, reactCard()), ms.info && h('div', { class: 'below', inert: !!saving }, buttonsCard()),
      h('div', { class: 'pending' }, ms.info && h('button', { class: 'cap strong', disabled: !dirty() || !!saving, onclick: () => save() }, 'Mentés az egérre'), ms.info && h('button', { class: 'cap', disabled: !dirty() || !!saving, onclick: discard }, 'Elvetés'),
        h('span', {}, !ms.info ? '' : saving ? 'Mentés az egérre…' : dirty() ? 'A módosítások még nincsenek az egéren.' : 'Az egér naprakész.'), ms.info && h('button', { class: 'quiet', onclick: async () => { if (await app.ask({ title: 'Visszaállítod az egér eredeti beállításait?', text: 'Az első csatlakozáskor talált DPI, gombok és fény kerül vissza.', ok: 'Visszaállítás' })) restore(); } }, 'Eredeti beállítások'),
        h('button', { class: 'quiet', onclick: () => navigator.clipboard.writeText(diagnostics()).then(() => toast('Vágólapra másolva'), app.fail) }, 'Hibakeresési adatok másolása'))];
  }
  const diagnostics = () => JSON.stringify({ eger: ms.device.productName, pid: ms.device.productId.toString(16), funkciok: ms.index, memoria: ms.info, javitasElott: state.mouse.broken[ms.device.productId], onboard: ms.onboard, hasznalt: ms.used, fenyVissza: retakes, idegen: ms.intruders.length, vetelytars: rivals, jelzesek: ms.events.map(([t, fn, v]) => [Math.round((Date.now() - t) / 1000), fn, v]), latja: !!ms.seen, vak: !!ms.blind, utolsoFeny: Math.round(performance.now() - sentAt), konyvtar: ms.directory && [...ms.directory.subarray(0, 32)].map((v) => v.toString(16).padStart(2, '0')).join(''), serult: ms.damaged, szektor: ms.sector, dpi: ms.dpiRange, profil: ms.profile && [...ms.profile].map((v) => v.toString(16).padStart(2, '0')).join('') });
  return { panel, dpiShow, tick, auto, quit, emergency, connected: () => !!ms, needsAudio: () => light().light === 'own' && light().effect === 'flash', tried: () => tried };
}
