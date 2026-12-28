// Bluetooth oldal: keresés, párosítás, csatlakozás, a kedvenc fejhallgató és a hibakeresés.
import { h, toast } from '../app/ui.js';

const ICON = { gamepad: '<path d="M7.5 7h9A4.5 4.5 0 0 1 21 11.5l.6 4.6a2.3 2.3 0 0 1-4.2 1.5L16 15.5H8l-1.4 2.1a2.3 2.3 0 0 1-4.2-1.5L3 11.5A4.5 4.5 0 0 1 7.5 7zM8 9.5v4M6 11.5h4M15.5 10.5h.01M17.5 12.5h.01"/>', headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13.5" width="4.5" height="6.5" rx="2"/><rect x="16.5" y="13.5" width="4.5" height="6.5" rx="2"/>', speaker: '<rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="14.5" r="3"/><path d="M12 7.500h.01"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>', input: '<rect x="3" y="7" width="18" height="10" rx="2.5"/><path d="M7 11h.01M12 11h.01M17 11h.01M9 14h6"/>', other: '<path d="M8 8l8 8-4 4V4l4 4-8 8"/>' };
ICON.audio = ICON.headset; ICON.computer = ICON.input;
const glyph = (kind) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[kind] ?? ICON.other}</svg>`; return t.content.firstChild; };
// A PlayStation játékosszínei: név, a képernyőn, a fénysávon, a billentyűzeten
const PLAYERS = [['kék', '#4d86ff', 0x000080, [40, 90, 255]], ['piros', '#ff5a5a', 0x800000, [255, 40, 40]], ['zöld', '#3ddc84', 0x008000, [40, 255, 90]], ['rózsaszín', '#ff7ad9', 0x600060, [255, 60, 200]]];
const AUDIO = ['headset', 'speaker', 'audio'], LOW = 20;

export function createBluetooth(app) {
  const { state, persist, render, osd, pulse } = app, fav = state.headset;
  let snap = null, found = null, busy = null, failed = '', missing = '', wasMain = true, queued = false, stage = '', padsOn = null, lighting = false, lightNote = '', pairedAt = -1e9, checks = null, polling = false, asked = 0, tries = 0, nextTry = 0, leaving = false, dropped = false, wasReady = false, readyAt = 0, auto = false, code = '', warned = false, seconds = 0;
  const ready = () => !!window.desktop?.bt && app.native(), visible = () => app.view() === 'bluetooth';
  const call = async (cmd, ...args) => { const r = await window.desktop.bt(cmd, args); if (r.error) { const e = new Error(r.error); e.code = r.code; throw e; } return r.value; };
  const mine = () => snap?.devices.find((d) => d.addr === fav.addr) ?? null;
  const redraw = () => { app.status(); if (visible()) render(); };

  // Egy hosszabb művelet: közben a gombok várnak, a végén friss állapot
  async function run(addr, text, job) {
    if (busy) { toast(`Várj egy pillanatot: ${busy.text.toLowerCase()}`, true); return undefined; }
    busy = { addr, text }; failed = ''; redraw();
    try { return await job(); } catch (e) { failed = e.message; toast(e.message, true); return undefined; } finally { busy = null; await refresh(true); }
  }
  async function refresh(force = false) {
    if (!ready() || polling || (busy && !force)) return;
    polling = true; asked = performance.now();
    const old = JSON.stringify([snap, failed, missing]);
    try { const had = !!snap?.adapter; note(await call('snapshot')); missing = ''; if (had !== !!snap.adapter) failed = ''; } catch (e) { missing = e.message; } finally { polling = false; }
    if (force || old !== JSON.stringify([snap, failed, missing])) redraw(); // csak változáskor rajzol újra
  }
  // Kontrollerek: szól, ha be- vagy kikapcsol, és megjegyzi, melyik adapterrel működött utoljára
  function padNews(next) {
    const pads = next.devices.filter((d) => d.kind === 'gamepad'), now = new Map(pads.map((d) => [d.addr, d.connected]));
    for (const d of pads) {
      const was = padsOn?.get(d.addr);
      // Mindegyik állandó sorszámot kap: a nevük egyforma, csak erről ismerhetők meg
      if (!state.pads[d.addr]?.no) { const taken = new Set(Object.values(state.pads).map((x) => x.no)); let no = 1; while (taken.has(no)) no++; state.pads[d.addr] = { adapter: '', ...state.pads[d.addr], name: d.name, no }; persist(); }
      if (padsOn && d.connected && !was) { osd('gamepad', padName(d), { text: 'Kontroller csatlakoztatva', tone: player(d.addr)[1] }); pulse(player(d.addr)[3]); } else if (was && !d.connected) {
        lit.delete(d.addr); osd('gamepad', padName(d), { text: 'Kontroller kikapcsolva', tone: player(d.addr)[1] });
        if (!offs.delete(d.addr) && performance.now() - pairedAt < 60000 && pads.some((x) => x.connected && x.addr !== d.addr)) toast(`A(z) ${padName(d)} leszakadt, amikor a másik csatlakozott. Nyomd meg rajta a PS gombot. Ha ez ismétlődik, a Bluetooth-adapter gyenge a kettőhöz: tedd másik USB-portba, a géphez közel.`, true);
      }
      if (d.connected && d.paired && next.adapter && state.pads[d.addr]?.adapter !== next.adapter.address) { state.pads[d.addr] = { ...state.pads[d.addr], name: d.name, adapter: next.adapter.address }; persist(); }
    }
    padsOn = now; light(pads.filter((d) => d.connected && d.paired && d.hid));
  }
  const unlit = () => { const on = [...(padsOn ?? [])].filter(([, v]) => v).map(([a]) => a); return state.padLight && on.length > 1 && on.some((a) => !lit.has(a) || (lit.get(a).rgb < 0 && lit.get(a).tries < 8)); };
  const lit = new Map(), offs = new Set(); // melyik milyen színt kapott már; melyiket kapcsoltad ki te
  const player = (addr) => PLAYERS[((state.pads[addr]?.no || 1) - 1) % PLAYERS.length], padName = (d) => `${state.pads[d.addr]?.no || 1}. ${d.name}`;
  // Két vagy több kontrollernél mindegyik fénysávja a saját színét kapja. Egyetlen kontrollerhez nem nyúl.
  async function light(on) {
    if (lighting || !state.padLight || on.length < 2) return;
    const clash = new Set(on.map((d) => player(d.addr)[2])).size < on.length; // négynél több ismert kontrollernél két élő is kaphatna egyforma színt
    lighting = true;
    try {
      for (const [i, d] of on.entries()) {
        const rgb = clash ? PLAYERS[i % PLAYERS.length][2] : player(d.addr)[2], was = lit.get(d.addr) ?? { rgb: -1, tries: 0 }; if (was.rgb === rgb || was.tries >= 8) continue;
        const done = await call('padColor', d.addr, rgb).catch(() => false); lightNote = done === 'ds4windows' ? 'A fénysávot most a DS4Windows állítja, ott választhatsz neki színt.' : '';
        lit.set(d.addr, done === true ? { rgb, tries: 0 } : { rgb: -1, tries: typeof done === 'string' ? was.tries : was.tries + 1 }); // a beviteli eszköz csak pár másodperccel a kapcsolat után jelenik meg
      }
    } finally { lighting = false; }
  }
  async function pad(d) {
    stage = ''; pairedAt = performance.now(); setTimeout(() => { const el = document.querySelector('.guide'); if (el) document.getElementById('scroll').scrollTop = 0; el?.scrollIntoView({ block: 'nearest' }); }, 60); // az útmutató az oldal tetején jelenik meg
    const done = await run(d?.addr ?? '', 'Kontroller csatlakoztatása', () => call('pad', d?.addr ?? '', state.pads[d?.addr]?.adapter ?? '').catch((e) => { if (e.message === 'Megszakítva.') return null; throw e; })); stage = '';
    if (done) { state.pads[done.addr] = { ...state.pads[done.addr], name: done.name, adapter: done.adapter }; persist(); toast(`${padName(done)} csatlakoztatva. Legközelebb elég a PS gombot megnyomni.`); }
    redraw();
  }
  const STAGES = {
    ps: ['Nyomd meg a PS gombot', 'Ha elsőre kialszik, nyomd meg még egyszer. Megvárom, hogy magától visszajön-e.'],
    share: ['Tartsd nyomva egyszerre a Share és a PS gombot', 'Kb. 5 másodpercig, amíg a fénysáv gyorsan, duplán villogni kezd. Utána engedd el, a többit elvégzem. Ha a közelben van a PS4, legyen áramtalanítva.'],
    pair: ['Megvan, csatlakoztatom…', 'Pár másodperc az egész, ne nyomj rajta semmit.'],
  };
  function padGuide() {
    const [title, text] = STAGES[stage] ?? ['Előkészítés…', 'Megnézem, milyen állapotban van a párosítás.'];
    return h('div', { class: 'card stack guide', role: 'status' }, h('h2', {}, title), h('p', {}, text), h('div', { class: 'row' }, stage === 'ps' && h('button', { class: 'cap', onclick: () => call('skip').catch(() => {}) }, 'Nem jön vissza, tovább'), h('button', { class: 'quiet', onclick: () => call('cancel').catch(() => {}) }, 'Mégse')));
  }
  // Az állapotváltozások jelzése a kedvenc fejhallgatónál
  function note(next) {
    padNews(next); const first = !snap; snap = next; const d = mine(), before = wasReady;
    if (found) { const known = new Set(snap.devices.filter((x) => x.paired).map((x) => x.addr)); found = found.filter((x) => !known.has(x.addr)); }
    if (snap.output && !snap.output.bt && fav.addr && fav.back !== snap.output.id) { fav.back = snap.output.id; persist(); } // mindig a legutóbbi másik kimenet jön vissza
    if (!d) return; // az adapter is eltűnhet egy pillanatra (alvás): az utolsó ismert állapot megmarad
    wasReady = d.ready; if (d.ready) wasMain = d.main;
    if (fav.name !== d.name) { fav.name = d.name; persist(); }
    if (!first && d.ready && !before) { readyAt = performance.now(); tries = 0; leaving = dropped = false; osd('headset', d.name, { text: d.battery === null ? 'Csatlakoztatva' : `Csatlakoztatva · ${d.battery}%` }); pulse([60, 130, 255]); }
    if (!first && !d.ready && before) { osd('headset', d.name, { text: 'Lecsatlakozott' }); tries = 0;
      dropped = !leaving && !(auto && performance.now() - readyAt < 60000); /* amit épp visszahozott, és rögtön elment, azt szándékosan vitted át máshová */ auto = false; nextTry = performance.now() + 2500; }
    if (d.battery !== null && d.battery <= LOW && d.ready) { if (!warned) { warned = true; osd('headset', `${d.battery}% töltöttség`, { text: d.name, value: d.battery, tone: '#ff5a4d' }); toast(`${d.name}: ${d.battery}% töltöttség, tedd töltőre.`, true); } } else if (d.battery > LOW + 5) warned = false;
    // Ha magától szakadt meg, legfeljebb háromszor, egyre ritkábban próbálja vissza
    if (fav.keep && dropped && !d.ready && !busy && tries < 3 && performance.now() > nextTry) { tries++; nextTry = performance.now() + [8000, 25000, 60000][tries - 1]; auto = true; setTimeout(() => connect(d, true, wasMain), 50); }
  }
  window.desktop?.onBtStage?.((s) => { stage = String(s); redraw(); });
  window.desktop?.onBtCode?.((c) => { code = String(c); redraw(); });
  setInterval(() => { if (ready() && !busy && (visible() || fav.addr || Object.keys(state.pads).length) && performance.now() - asked > (visible() || unlit() ? 3000 : 8000)) refresh(); }, 1000);

  async function connect(d, quiet = false, makeDefault = true) {
    if (quiet) { if (busy) return; busy = { addr: d.addr, text: 'Visszacsatlakozás', quiet: true }; redraw(); try { await call('connect', d.addr, { gentle: true, makeDefault }); } catch { /* a következő próba jön, vagy feladja */ } finally { busy = null; await refresh(true); } if (queued) { queued = false; if (!mine()?.ready || !mine().main) await toggle(); } return; } // közben megnyomtad a gombot
    leaving = auto = false; await run(d.addr, 'Csatlakozás', () => call('connect', d.addr, {}));
  }
  const disconnect = async (d) => { leaving = true; dropped = false; const done = await run(d.addr, 'Leválasztás', () => call('disconnect', d.addr, d.addr === fav.addr ? fav.back : '')); if (done === undefined) leaving = false; };
  const toHeadset = async (d) => { const ok = await run(d.addr, 'Hang átváltása', () => call('output', d.out)) === true; if (!ok) toast('A hangot nem sikerült átváltani. Próbáld újra.', true); return ok; };
  // Okos billentyű: csatlakoztat és átteszi rá a hangot; ha már azon szól, leválaszt, és visszaadja az előző kimenetnek
  async function toggle() {
    if (!ready()) return;
    if (!fav.addr) { toast('Előbb válaszd ki a fejhallgatódat a Bluetooth oldalon.', true); return; }
    if (busy) { osd('headset', fav.name, { text: `${busy.text}…` }); if (busy.quiet) queued = true; return; }
    await refresh(); // a gomb a mostani állapotra feleljen, ne a pár másodperccel ezelőttire
    const d = mine() ?? { addr: fav.addr, name: fav.name, ends: [] };
    if (d.ready && d.main) { await disconnect(d); return; }
    if (d.ready) { if (await toHeadset(d)) osd('headset', d.name, { text: 'Itt szól a hang' }); else osd('headset', d.name, { text: 'Nem sikerült átváltani', tone: '#ff5a4d' }); return; }
    osd('headset', d.name, { text: 'Csatlakozás…' }); await connect(d);
    if (!mine()?.ready) osd('headset', d.name, { text: 'Nem sikerült csatlakozni', tone: '#ff5a4d' });
  }
  async function search() {
    found = []; seconds = 10; const timer = setInterval(() => { seconds = Math.max(0, seconds - 1); const el = document.getElementById('bt-left'); if (el) el.textContent = seconds; }, 1000);
    const list = await run('', 'Keresés', () => call('search', 10)); clearInterval(timer);
    found = list ? list.filter((d) => !d.paired) : null; redraw();
  }
  async function pair(d) {
    code = ''; const done = await run(d.addr, 'Párosítás', () => call('pair', d.addr)); code = '';
    if (!done) return;
    found = (found ?? []).filter((x) => x.addr !== d.addr); if (!found.length) found = null; if (done.failed) toast(`${done.name} párosítva, de még nem csatlakozott. ${done.failed}`, true); else toast(`${done.name} párosítva`);
    if (AUDIO.includes(done.kind) && !fav.addr) choose(done);
    redraw();
  }
  // Másik fejhallgatónál az előző kapcsolati múltja nem számít
  const fresh = (addr) => { dropped = auto = leaving = queued = false; tries = nextTry = 0; const d = snap?.devices.find((x) => x.addr === addr); wasReady = !!d?.ready; wasMain = d?.main ?? true; readyAt = performance.now(); };
  function choose(d) { fresh(d.addr); Object.assign(fav, { addr: d.addr, name: d.name, back: snap?.output && !snap.output.bt ? snap.output.id : fav.back }); warned = false; tries = 0; persist(); app.changed(); redraw(); }
  async function forget(d) {
    if (!await app.ask({ title: `Elfelejted ezt: ${d.name}?`, text: 'A párosítás törlődik. Később újra megkeresheted és párosíthatod.', ok: 'Elfelejtés' })) return;
    if (!await run(d.addr, 'Eltávolítás', () => call('forget', d.addr))) return;
    if (state.pads[d.addr]) { delete state.pads[d.addr]; lit.delete(d.addr); persist(); }
    if (fav.addr === d.addr) { fresh(''); Object.assign(fav, { addr: '', name: '', keep: false }); persist(); app.changed(); } redraw();
  }
  async function diagnose() { checks = null; checks = await run('', 'Vizsgálat', () => call('diagnose', fav.addr)) ?? null; redraw(); }
  const FIX = {
    power: ['Bluetooth bekapcsolása', () => run('', 'Bekapcsolás', () => call('power', true))], search: ['Keresés', search], connect: ['Csatlakozás', () => connect(mine())],
    repair: ['Kapcsolat javítása', () => run(fav.addr, 'Javítás', () => call('repair', fav.addr))], output: ['Hang átváltása', () => toHeadset(mine() ?? { addr: fav.addr, out: '' })], music: ['„Csak zene” mód', () => run(fav.addr, 'Átállítás', () => call('calls', fav.addr, false))],
  };
  async function copyLog() { try { await navigator.clipboard.writeText(`${JSON.stringify({ adapter: snap?.adapter && { nev: snap.adapter.name, gyarto: snap.adapter.maker }, eszkozok: snap?.devices.map(({ name, kind, connected, paired, ready: r, music, calls, battery, ends }) => ({ name, kind, connected, paired, ready: r, music, calls, battery, vegpontok: ends.map((e) => `${e.mic ? 'mik' : 'ki'}:${e.live ? 'él' : 'nem'}`) })) })}\n${(checks ?? []).map((c) => `[${c.state}] ${c.title}: ${c.text}`).join('\n')}\n${await call('log')}`); toast('Vágólapra másolva'); } catch (e) { toast(e.message, true); } }

  /* ---------- Felület ---------- */
  const setting = (title, text, control) => h('div', { class: 'setting' }, h('span', {}, title), h('p', { class: 'soft' }, text), control);
  const box = (label, on, set, disabled = false) => h('input', { type: 'checkbox', 'aria-label': label, checked: on, disabled, onchange: (e) => set(e.target.checked) });
  function row(d, fresh = false) {
    const working = busy?.addr === d.addr, audio = AUDIO.includes(d.kind), star = d.addr === fav.addr;
    const game = d.kind === 'gamepad', other = game && snap?.adapter && state.pads[d.addr]?.adapter && state.pads[d.addr].adapter !== snap.adapter.address;
    const meta = working ? `${busy.text}…` : fresh ? 'Párosítható' : game && !d.connected ? (!d.paired || !d.hid ? 'Hibásan van párosítva, ezért nem csatlakozik' : other ? 'Másik Bluetooth-adapterhez volt párosítva' : 'Kapcsold be a PS gombbal') : [d.ready ? (d.main ? 'Csatlakoztatva, itt szól a hang' : 'Csatlakoztatva') : d.connected ? 'Csatlakoztatva' : 'Nincs csatlakoztatva', d.battery !== null && `${d.battery}%`].filter(Boolean).join(' · ');
    return h('div', { class: `device${d.ready || d.connected ? ' live' : ''}`, role: 'group', 'aria-label': game && state.pads[d.addr] ? padName(d) : d.name }, glyph(d.kind), h('div', { class: 'who' }, h('b', {}, game && state.pads[d.addr] ? [h('i', { class: 'player', style: `background:${player(d.addr)[1]}`, role: 'img', 'aria-label': player(d.addr)[0] }), padName(d)] : d.name), h('span', { class: working ? 'work' : '' }, meta)),
      h('div', { class: 'row' }, fresh ? h('button', { class: 'cap strong', disabled: !!busy, onclick: () => (game ? pad(d) : pair(d)) }, 'Párosítás') : [
        game && (d.connected ? h('button', { class: 'cap', disabled: !!busy, onclick: () => { offs.add(d.addr); run(d.addr, 'Kikapcsolás', () => call('off', d.addr)); } }, 'Kikapcsolás') : h('button', { class: `cap${d.paired && d.hid && !other ? '' : ' strong'}`, disabled: !!busy, onclick: () => pad(d) }, 'Javítás')),
        audio && !star && h('button', { class: 'quiet', disabled: !!busy, onclick: () => choose(d) }, 'Ez az enyém'), h('button', { class: 'quiet', disabled: !!busy, onclick: () => forget(d) }, 'Elfelejtés'),
        audio && (d.ready ? h('button', { class: 'cap', disabled: !!busy, onclick: () => disconnect(d) }, 'Leválasztás') : h('button', { class: 'cap strong', disabled: !!busy, onclick: () => connect(d) }, 'Csatlakozás'))]));
  }
  function panel() {
    if (!ready()) return [h('p', {}, 'A Bluetooth-kezelés a telepített Windows-programban működik.')];
    if (!snap) { if (!polling) refresh(); return [h('p', { class: 'soft' }, missing || failed || 'Bluetooth-eszközök betöltése…')]; }
    if (!snap.adapter) return [h('div', { class: 'cols even' }, h('div', { class: 'card stack' }, h('h2', {}, snap.power === 2 ? 'A Bluetooth ki van kapcsolva' : 'Nem látok Bluetooth-adaptert'), h('p', {}, snap.power === 2 ? 'Egy kattintással bekapcsolhatod.' : 'Ebben a gépben nincs Bluetooth, vagy hiányzik az illesztőprogramja. Asztali géphez egy USB-s Bluetooth-adapter is elég.'), snap.power === 2 && h('button', { class: 'cap strong', disabled: !!busy, onclick: FIX.power[1] }, 'Bluetooth bekapcsolása'), failed && h('p', { class: 'error' }, failed)), trouble())];
    const list = [...snap.devices].sort((a, b) => (b.addr === fav.addr) - (a.addr === fav.addr) || b.connected - a.connected || a.name.localeCompare(b.name, 'hu')), d = mine(), searching = busy?.text === 'Keresés';
    return [h('div', { class: 'cols even' },
      h('div', { class: 'stack wide' },
        busy?.text === 'Kontroller csatlakoztatása' && padGuide(),
        h('div', { class: 'card stack' }, h('div', { class: 'row between' }, h('h2', {}, 'Eszközeid'), h('span', { class: 'soft' }, snap.adapter.name || 'Bluetooth bekapcsolva')), list.length ? h('div', { class: 'device-list' }, list.map((x) => row(x))) : h('p', { class: 'soft' }, 'Még nincs párosított eszközöd.')),
        h('div', { class: 'card stack' }, h('h2', {}, 'Új eszköz'), h('p', { class: 'soft' }, 'Tedd a fejhallgatót párosítás módba: általában a Bluetooth vagy a bekapcsoló gombot kell pár másodpercig nyomva tartani, amíg villogni kezd.'),
          code && h('p', { role: 'alert' }, 'Írd be ezt az új billentyűzeten, majd nyomj Entert: ', h('b', { class: 'code' }, code)),
          found?.length > 0 && h('div', { class: 'device-list' }, found.map((x) => row(x, true))), found && !found.length && !searching && h('p', {}, 'Nem találtam új eszközt. Ellenőrizd, hogy párosítás módban van-e, és próbáld újra.'),
          h('button', { class: 'cap strong', disabled: !!busy, onclick: search }, searching ? ['Keresés… ', h('span', { id: 'bt-left' }, String(seconds))] : 'Keresés')),
        h('div', { class: 'card stack' }, h('h2', {}, 'PS4-kontrollerek'), h('p', { class: 'soft' }, 'Végigvezet a párosításon, és a gép felől építi fel a kapcsolatot. Így utána elég a PS gombot megnyomni. A Windows „Eszköz hozzáadása” értesítésére ne kattints: attól lesz hibás a párosítás.'), h('button', { class: 'cap', disabled: !!busy, onclick: () => pad(null) }, 'Kontroller hozzáadása'),
          h('p', { class: 'soft' }, 'A kontroller csak az utolsó gépét jegyzi meg. Ha közben PS4-hez csatlakoztattad, a „Javítás” gomb hozza vissza. A másodikat ugyanígy add hozzá, amíg az első be van kapcsolva.'),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.padLight, onchange: (e) => { state.padLight = e.target.checked; lit.clear(); persist(); if (snap) padNews(snap); render(); } }), 'Két kontrollernél külön színnel világítson a fénysáv'),
          h('p', { class: 'soft' }, lightNote || 'Az 1. kék, a 2. piros, a 3. zöld, a 4. rózsaszín. Ettől a kontroller bővített módra vált. Ha egy régebbi játék emiatt nem látja, kapcsold ki ezt, és kapcsold ki-be a kontrollert.'))),
      h('div', { class: 'stack wide' },
        h('div', { class: 'card stack' }, h('h2', {}, fav.addr ? fav.name : 'A fejhallgatód'),
          !fav.addr ? h('p', { class: 'soft' }, 'Válaszd ki az eszközeid közül az „Ez az enyém” gombbal. Utána egyetlen billentyűvel csatlakoztathatod.') : [
            d?.ready && d.battery !== null && h('div', { class: 'wide' }, h('div', { class: 'progress', style: `--p:${d.battery}%`, role: 'img', 'aria-label': `Töltöttség ${d.battery}%` })),
            h('div', { class: 'wide' },
              setting('Gyorsgomb', 'A Kiosztásban adj egy billentyűnek „Fejhallgató be és ki” okos funkciót: csatlakozik, és átteszi rá a hangot.', h('button', { class: 'cap', onclick: app.toKeys }, 'Kiosztás')),
              setting('Visszacsatlakozás', 'Ha magától szakad meg a kapcsolat, háromszor megpróbálja visszahozni.', box('Visszacsatlakozás', fav.keep, (v) => { fav.keep = v; tries = 0; persist(); })),
              setting('Játék indításakor', 'Ha ismert játék indul, magától csatlakozik.', box('Játék indításakor', fav.game, (v) => { fav.game = v; persist(); })),
              setting('Csak zene', 'Kikapcsolja a fejhallgató mikrofonját, így a hang sosem válik tompa, telefonos minőségűvé.', box('Csak zene', d ? !d.calls : false, (v) => run(fav.addr, 'Átállítás', () => call('calls', fav.addr, !v)), !d || !!busy)))]),
        trouble()))];
  }
  function trouble() {
    const mark = { ok: 'Rendben', warn: 'Figyelj rá', bad: 'Hiba' };
    return h('div', { class: 'card stack' }, h('h2', {}, 'Hibakeresés'), h('p', { class: 'soft' }, 'Sorban végignézi az adaptert, a párosítást, a hangmeghajtót és a kapcsolatot, és amit tud, egy gombbal meg is javít.'),
      checks && h('ul', { class: 'checks' }, checks.map((c) => h('li', { class: c.state }, h('i', { role: 'img', 'aria-label': mark[c.state] }), h('div', {}, h('b', {}, c.title), h('span', {}, c.text)), c.fix && FIX[c.fix] && h('button', { class: 'cap', disabled: !!busy, onclick: async () => { await FIX[c.fix][1](); if (c.fix !== 'search') await diagnose(); } }, FIX[c.fix][0])))),
      h('div', { class: 'row' }, h('button', { class: 'cap', disabled: !!busy, onclick: diagnose }, busy?.text === 'Vizsgálat' ? 'Vizsgálat…' : 'Vizsgálat indítása'), fav.addr && snap?.adapter && h('button', { class: 'cap', disabled: !!busy, onclick: FIX.repair[1] }, 'Kapcsolat javítása'), h('button', { class: 'quiet', disabled: !!busy, onclick: copyLog }, 'Napló másolása')));
  }
  return { panel, toggle, battery: () => { const d = mine(); return d?.ready && d.battery !== null ? d.battery / 100 : 0; }, status: () => { const d = mine(); return d?.ready ? { name: d.name, battery: d.battery } : null; },
    gameStarted: () => { if (ready() && fav.game && fav.addr && !busy && !mine()?.ready) connect({ addr: fav.addr, name: fav.name }, true); } };
}
