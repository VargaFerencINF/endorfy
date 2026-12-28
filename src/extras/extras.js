// Az Automatika és az Extrák fül, az okos billentyűk és az időzítő.
import { h, select, slider, toast } from '../app/ui.js';
import { SOUND_STYLES, playChime, playCues, playKey, stopCues } from './sounds.js';
import { NUKE_HIT } from '../lights/battle.js';
import { GAMES, startGame } from './games.js';
import { MOODS, LIVE_EFFECTS } from '../lights/effects.js';

export const SMART = {
  open: ['Program, fájl vagy mappa megnyitása', 'Indít'], url: ['Weboldal megnyitása', 'Web'], text: ['Szöveg beírása', 'Szöveg'],
  profile: ['Váltás egy profilra', 'Profil'], next: ['Következő profil', 'Prof+'], dark: ['Fények le- és felkapcsolása', 'Fény'],
  brighter: ['Fény világosabb', 'Fény+'], dimmer: ['Fény sötétebb', 'Fény-'], surprise: ['Meglepetés hangulat', 'Lepj meg'],
  tank: ['Tanklövés lejátszása', 'Tank'], tank2: ['Tanklövés 2 lejátszása', 'Tank2'], boom: ['Robbanás lejátszása', 'Bumm'], duel: ['Tankpárbaj lejátszása', 'Párbaj'], air: ['Légicsapás lejátszása', 'Légi'],
  mines: ['Aknamező lejátszása', 'Akna'], nuke: ['Atombomba lejátszása', 'Atom'], huey: ['Helikopterek lejátszása', 'Heli'], jungle: ['Dzsungelharc lejátszása', 'Dzsung'], napalm: ['Napalm lejátszása', 'Napalm'],
  headset: ['Fejhallgató be és ki', 'Fejh.'], mic: ['Mikrofon némítása', 'Mik.'],
  timer: ['Időzítő indítása vagy leállítása', 'Időzítő'],
};
export const RISKY = ['open', 'url', 'text'];

// Jelzőkód, amelyet a billentyűzet küld, és a hozzá tartozó Windows-gyorsbillentyű.
export const SLOT_COUNT = { f13: 36, combo: 22 };
export function slotCode(n, signal) {
  if (signal === 'combo') return [0x20, 0x07, n < 12 ? 0x3a + n : 0x1e + n - 12];
  return [0x20, [0, 0x01, 0x05][Math.floor(n / 12)], 0x68 + (n % 12)];
}
export function slotKeys(n, signal) {
  if (signal === 'combo') return `Control+Alt+Shift+${n < 12 ? `F${n + 1}` : (n - 11) % 10}`;
  return `${['', 'Control+', 'Control+Alt+'][Math.floor(n / 12)]}F${13 + (n % 12)}`;
}
// Minden okos billentyű minden profilban ugyanazt a jelzőkódot kapja, így profilváltáskor nem kell újra feltölteni.
// fit: ha nem fér el mind, amennyi elfér, azt akkor is kiosztja
export function assignSlots(profiles, old, signal, extra = [], fit = false) {
  const used = new Set([...extra, ...profiles.flatMap((p) => Object.entries(p.keymap).filter(([, a]) => a.type === 'smart').map(([id]) => id))]);
  const slots = {}, taken = new Set(), max = SLOT_COUNT[signal];
  for (const id of used) if (Number.isInteger(old[id]) && old[id] < max && !taken.has(old[id])) { slots[id] = old[id]; taken.add(old[id]); }
  for (const id of used) {
    if (slots[id] !== undefined) continue;
    let n = 0; while (taken.has(n)) n++;
    if (n >= max && fit) continue;
    if (n >= max) throw new Error(`Legfeljebb ${max} okos billentyűd lehet.`);
    slots[id] = n; taken.add(n);
  }
  return slots;
}

export function isNight({ on, from, to }, now = new Date()) {
  if (!on) return false;
  const m = now.getHours() * 60 + now.getMinutes(), [a, b] = [from, to].map((s) => { const [hh, mm] = s.split(':').map(Number); return hh * 60 + mm; });
  return a <= b ? m >= a && m < b : m >= a || m < b;
}
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function createExtras(app) {
  const { state, persist, render } = app;
  const desktop = window.desktop;
  let tab = 'sound', game = null, gameId = null, timer = null, alarmUntil = 0, appDraft = '', target = null, seenApps = [], reported = false;

  /* ---------- Időzítő ---------- */
  function startTimer(minutes, repeat = false, rest = false) {
    timer = { length: minutes * 60000, end: Date.now() + minutes * 60000, minutes, repeat, rest };
    render();
  }
  function stopTimer() { timer = null; alarmUntil = 0; render(); }
  function checkTimer() {
    if (!timer) return;
    // Atombombás befejezés: a robbanás pont a lejáratkor következik be
    if (state.timerNuke && !timer.nuked && timer.end - Date.now() <= NUKE_HIT * 1000) { timer.nuked = true; playScene('nuke'); }
    if (Date.now() < timer.end) return;
    const { minutes, repeat, rest, work } = timer;
    if (!timer.nuked) { alarmUntil = performance.now() + 6000; playChime(); }
    const text = rest ? 'Vége a szünetnek, folytathatod.' : repeat ? 'Letelt az idő, tarts 5 perc szünetet.' : 'Letelt az idő.';
    toast(text);
    try { new Notification('Arclight', { body: text, silent: true }); } catch { /* böngészőben engedély nélkül nincs értesítés */ }
    if (repeat) { const w = work ?? minutes; startTimer(rest ? w : 5, true, !rest); timer.work = w; } else { timer = null; render(); }
  }
  const timerLeft = () => (timer ? Math.max(0, timer.end - Date.now()) / timer.length : 0);
  const clockText = () => { const s = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  /* ---------- Leütések ---------- */
  let unsaved = 0;
  function countKey(usage) {
    const s = state.stats, day = dayKey();
    s.total++; s.keys[usage] = (s.keys[usage] ?? 0) + 1; s.days[day] = (s.days[day] ?? 0) + 1;
    if (++unsaved >= 50) { unsaved = 0; persist(); }
  }
  addEventListener('pagehide', () => { if (unsaved) persist(); });
  function keySound(usage, x, release = false) {
    const s = state.sound;
    if (!s.on || (release && !s.release)) return;
    playKey(s.style, s.volume, x, [0x2c, 0x28, 0x2a, 0xe1, 0xe5, 0x58].includes(usage), release);
  }

  /* ---------- Egyszer lejátszott jelenetek ---------- */
  let scene = null;
  function playScene(id) {
    scene = { id, at: performance.now(), length: LIVE_EFFECTS[id].length * 1000 };
    playCues(LIVE_EFFECTS[id].cues);
  }
  function stopScene() { if (scene) { scene = null; stopCues(); } }
  // Az éppen futó jelenet, vagy null
  function currentScene(now) {
    if (scene && now - scene.at > scene.length) scene = null;
    return scene && { id: scene.id, t: (now - scene.at) / 1000 };
  }

  /* ---------- Okos billentyűk ---------- */
  async function runSmart(a) {
    if (!a || a.type !== 'smart') return;
    if (RISKY.includes(a.do) && !a.trusted) { toast('Ez az okos billentyű importált profilból jött. A Kiosztás fülön engedélyezheted.', true); return; }
    switch (a.do) {
      case 'open': case 'url': await desktop.open(a.value); break;
      case 'text': await desktop.type(a.value); break;
      case 'profile': if (state.profiles.some((p) => p.id === a.value)) app.switchProfile(a.value); else toast('Ez a profil már nem létezik.', true); break;
      case 'next': { const i = state.profiles.findIndex((p) => p.id === state.current); app.switchProfile(state.profiles[(i + 1) % state.profiles.length].id); break; }
      case 'dark': app.setDark(!app.isDark()); break;
      case 'brighter': case 'dimmer': { const v = app.dim(a.do === 'brighter' ? 1 : -1); app.osd('light', v > 100 ? `Overdrive ${v}%` : 'Fényerő', { value: v > 100 ? v - 100 : v }); } persist(); render(); break;
      case 'tank': case 'tank2': case 'boom': case 'duel': case 'air': case 'mines': case 'nuke': case 'huey': case 'jungle': case 'napalm': playScene(a.do); break;
      case 'headset': await app.headset(); break;
      case 'mic': await app.toggleMic(); break;
      case 'surprise': surprise(); break;
      case 'timer': if (timer) stopTimer(); else startTimer(Number(a.value) || 25); break;
      default:
    }
  }
  function applyMood(mood) { stopScene(); const p = app.profile(); Object.assign(p.live, structuredClone(mood)); p.light = 'live'; app.settleSource(); persist(); render(); }
  function surprise() {
    const ids = Object.keys(LIVE_EFFECTS).filter((id) => !LIVE_EFFECTS[id].needs && !LIVE_EFFECTS[id].scene && !['code', 'text'].includes(id));
    const hue = Math.random(), pal = Array.from({ length: 2 + Math.floor(Math.random() * 3) }, (_, i) => app.hslHex(hue + i * (0.09 + Math.random() * 0.25), 1, 0.45 + Math.random() * 0.2));
    applyMood({ effect: ids[Math.floor(Math.random() * ids.length)], stops: pal, speed: 0.5 + Math.random() * 1.3, scale: 0.7 + Math.random() * 0.8, angle: Math.floor(Math.random() * 72) * 5 });
  }
  function smartEditor(a, put) {
    const kinds = Object.entries(SMART).map(([id, [name]]) => [id, name]);
    const initial = { profile: state.profiles[0].id, timer: '25', url: 'https://', open: '', text: '' };
    const field = (props) => h('input', { type: 'text', value: a.value ?? '', style: 'width:min(100%,420px)', onchange: (e) => put((c) => ({ ...c, value: e.target.value.trim() })), ...props });
    return [
      select(a.do, kinds, (v) => put({ type: 'smart', do: v, value: initial[v] ?? '', trusted: true }), { 'aria-label': 'Mit csináljon' }),
      a.do === 'open' && [field({ 'aria-label': 'Elérési út', placeholder: 'C:\\Program Files\\…' }), h('button', { class: 'cap', onclick: async () => { const f = await desktop?.pickFile(); if (f) put((c) => ({ ...c, value: f, trusted: true })); } }, 'Tallózás')],
      a.do === 'url' && field({ 'aria-label': 'Webcím' }),
      a.do === 'text' && [h('textarea', { rows: 3, maxlength: 2000, 'aria-label': 'Beírandó szöveg', value: a.value ?? '', onchange: (e) => put((c) => ({ ...c, value: e.target.value })) }), h('p', { class: 'soft' }, 'Bármilyen kiosztással működik, emojikkal is. Jelszót ne tegyél ide: titkosítás nélkül tárolódik.')],
      a.do === 'profile' && select(a.value, state.profiles.map((p) => [p.id, p.name]), (v) => put((c) => ({ ...c, value: v })), { 'aria-label': 'Profil', missing: 'Törölt profil, válassz másikat' }),
      a.do === 'timer' && h('label', { class: 'row' }, 'Hány perc', h('input', { type: 'number', min: 1, max: 600, value: a.value, onchange: (e) => put((c) => ({ ...c, value: String(Math.max(1, Math.min(600, Number(e.target.value) || 25))) })) })),
      RISKY.includes(a.do) && !a.trusted && h('div', { class: 'stack' }, h('p', {}, 'Ez importált profilból jött. Nézd meg, mit csinál, és csak akkor engedélyezd, ha megbízol benne.'), h('button', { class: 'cap', onclick: () => put((c) => ({ ...c, trusted: true })) }, 'Engedélyezés')),
      a.do === 'headset' && h('p', { class: 'soft' }, state.headset.addr ? `Ezt kapcsolja: ${state.headset.name}. Csatlakozik, és átteszi rá a hangot; ha már azon szól, leválasztja.` : 'Előbb válaszd ki a fejhallgatódat a Bluetooth oldalon.'),
      a.do === 'mic' && h('p', { class: 'soft' }, 'Amíg a mikrofon néma, ez a billentyű pirosan világít (Élő effekt és Festés közben).'),
      h('p', { class: 'soft' }, 'Csak akkor működik, amikor az Arclight fut. A háttérben is futhat.'),
    ];
  }

  /* ---------- Automatika ---------- */
  const setting = (title, text, control) => h('div', { class: 'setting' }, h('span', {}, title), h('p', { class: 'soft' }, text), control);
  const check = (label, value, set, disabled = false) => h('input', { type: 'checkbox', 'aria-label': label, checked: value, disabled, onchange: (e) => { set(e.target.checked); persist(); render(); } });
  function autoPanel() {
    const a = state.auto, native = app.native();
    const name = h('input', { type: 'text', 'aria-label': 'Program neve', placeholder: 'például chrome.exe', value: appDraft, oninput: (e) => { appDraft = e.target.value; }, list: 'apps', style: 'width:200px' });
    if (!state.profiles.some((p) => p.id === target)) target = state.profiles[0].id;
    const add = () => {
      let exe = name.value.trim().toLowerCase().replace(/^"|"$/g, '').split(/[\\/]/).pop();
      if (!exe) { toast('Add meg a program nevét, vagy válassz a listából.', true); return; }
      if (!exe.endsWith('.exe')) exe += '.exe';
      a.rules = [...a.rules.filter((r) => r.app !== exe), { app: exe, profile: target }]; appDraft = '';
      persist(); render();
    };
    return [
      !native && h('p', {}, 'A programhoz kötött profil és az elalvás a telepített Windows-programban működik, böngészőben nem.'),
      h('div', { class: 'cols' },
        h('div', { class: 'stack card' }, h('h2', {}, 'Profil programonként'),
          h('p', { class: 'soft' }, 'Ha a megadott program kerül előtérbe, az Arclight átvált a hozzá tartozó profilra, utána pedig vissza.'),
          a.rules.length > 0 && h('table', { class: 'events' }, h('tbody', {}, a.rules.map((r) => h('tr', {}, h('td', {}, r.app), h('td', {}, state.profiles.find((p) => p.id === r.profile)?.name ?? 'Törölt profil'),
            h('td', {}, h('button', { class: 'quiet', 'aria-label': `${r.app} szabály törlése`, onclick: () => { a.rules = a.rules.filter((x) => x !== r); persist(); render(); } }, 'Törlés')))))),
          h('div', { class: 'row' }, name, h('datalist', { id: 'apps' }, seenApps.map((x) => h('option', { value: x }))), select(target, state.profiles.map((p) => [p.id, p.name]), (v) => { target = v; }, { 'aria-label': 'Profil ehhez a programhoz' }), h('button', { class: 'cap', onclick: add }, 'Hozzáadás')),
          seenApps.length > 0 && h('div', { class: 'row' }, 'Nemrég használt', seenApps.map((x) => h('button', { class: 'quiet', onclick: () => { name.value = appDraft = x; } }, x))),
          h('label', { class: 'check' }, check('Kiosztás feltöltése is', a.upload, (v) => { a.upload = v; }), 'A kiosztást is töltse fel váltáskor'),
          h('p', { class: 'soft' }, 'Csak akkor kapcsold be, ha a profilok kiosztása eltér. Minden váltás a billentyűzet memóriájába ír, és egy pillanatra megakasztja a fényeket.')),
        h('div', { class: 'card' }, h('h2', {}, 'Fények'),
          setting('Elalvás', 'Ha ennyi ideig nem nyúlsz a géphez, a billentyűzet elsötétül. Az első mozdulatra visszajön.', select(a.sleep, [[0, 'Soha'], [2, '2 perc'], [5, '5 perc'], [10, '10 perc'], [30, '30 perc']], (v) => { a.sleep = Number(v); persist(); render(); }, { 'aria-label': 'Elalvás', disabled: !native })),
          setting('Éjszakai halványítás', 'Az élő effekteket halványítja a megadott időszakban.', check('Éjszakai halványítás', a.night.on, (v) => { a.night.on = v; })),
          a.night.on && h('div', { class: 'stack' }, h('div', { class: 'row' }, h('input', { type: 'time', 'aria-label': 'Mettől', value: a.night.from, onchange: (e) => { if (e.target.value) a.night.from = e.target.value; persist(); } }), 'és', h('input', { type: 'time', 'aria-label': 'Meddig', value: a.night.to, onchange: (e) => { if (e.target.value) a.night.to = e.target.value; persist(); } }), 'között'),
            slider('Fényerő', a.night.level, [5, 100, 5], (v) => `${v}%`, (v) => { a.night.level = v; persist(); })))),
    ];
  }

  /* ---------- Extrák ---------- */
  const TABS = { sound: 'Kopogáshang', timer: 'Időzítő', games: 'Játékok', stats: 'Statisztika' };
  function extrasPanel() {
    return [h('div', { class: 'segments', role: 'group', 'aria-label': 'Extrák' }, Object.entries(TABS).map(([id, name]) => h('button', { class: 'segment', pressed: id === tab, onclick: () => { endGame(); tab = id; render(); } }, name))),
      ...{ sound: soundTab, timer: timerTab, games: gamesTab, stats: statsTab }[tab]()];
  }
  function soundTab() {
    const s = state.sound, set = (k, v) => { s[k] = v; persist(); render(); };
    return [h('div', { class: 'cols' },
      h('div', { class: 'stack card' }, h('label', { class: 'check' }, check('Hang minden leütésre', s.on, (v) => { s.on = v; }), 'Hang minden leütésre'),
        h('div', { class: 'choices' }, Object.entries(SOUND_STYLES).map(([id, name]) => h('button', { class: 'cap', pressed: s.style === id, onclick: () => { set('style', id); playKey(id, s.volume); } }, name))),
        h('p', { class: 'soft' }, app.native() ? 'Minden programban szól, a hang onnan jön, ahol a billentyű van: balról vagy jobbról.' : 'Böngészőben csak akkor szól, amikor ez az ablak van elöl. A telepített program mindenhol megszólaltatja.')),
      h('div', { class: 'stack card' }, slider('Hangerő', s.volume, [5, 100, 5], (v) => `${v}%`, (v) => { s.volume = v; persist(); }), h('label', { class: 'check' }, check('Hang felengedéskor', s.release, (v) => { s.release = v; }), 'Felengedéskor is szóljon, halkabban')))];
  }
  let minutes = 25, repeat = false;
  function timerTab() {
    return [h('div', { class: 'cols' },
      h('div', { class: 'stack card' }, timer ? [h('p', { class: 'big', id: 'timer-left' }, clockText()), h('p', { class: 'soft' }, timer.rest ? 'Szünet' : `${timer.minutes} perces időzítő fut`), h('button', { class: 'cap strong', onclick: stopTimer }, 'Leállítás')]
        : [h('div', { class: 'choices' }, [5, 10, 15, 25, 50].map((m) => h('button', { class: 'cap', pressed: m === minutes, onclick: () => { minutes = m; render(); } }, `${m} perc`))),
          h('label', { class: 'row' }, 'Más idő percben', h('input', { type: 'number', min: 1, max: 600, value: minutes, onchange: (e) => { minutes = Math.max(1, Math.min(600, Number(e.target.value) || 25)); render(); } })),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: repeat, onchange: (e) => { repeat = e.target.checked; } }), 'Pomodoro: 5 perc szünettel ismétlődjön'),
          h('label', { class: 'check' }, check('Atombomba a végén', state.timerNuke, (v) => { state.timerNuke = v; }), 'A végén atombomba robbanjon'),
          h('button', { class: 'cap strong', onclick: () => startTimer(minutes, repeat) }, 'Indítás')]),
      h('p', { class: 'soft' }, 'Amikor lejár, a billentyűzet felvillan és megszólal egy hang. A hátralévő időt a billentyűkön is láthatod: a Fények fülön, az Élő effektnél válaszd az F-sorhoz vagy a számsorhoz az Időzítőt.'))];
  }
  function endGame() { game = null; gameId = null; }
  function play(id) { gameId = id; game = startGame(id); reported = false; render(); document.activeElement?.blur(); }
  function gamesTab() {
    return [h('div', { class: 'cols' },
      h('div', { class: 'stack card' }, h('div', { class: 'choices' }, Object.entries(GAMES).map(([id, [name]]) => h('button', { class: 'cap', pressed: id === gameId, onclick: () => play(id) }, name))),
        h('p', { class: 'soft' }, 'A játékok magán a billentyűzeten futnak. Közben ez az ablak legyen elöl.')),
      h('div', { class: 'stack card' }, game ? [h('p', { class: 'big', id: 'score' }, String(game.score)), h('p', { id: 'game-text' }, game.over ? 'Vége a játéknak.' : game.text), h('p', { class: 'soft' }, `Eddigi legjobb: ${state.best[gameId] ?? 0}`),
        h('div', { class: 'row' }, h('button', { class: 'cap', onclick: () => play(gameId) }, 'Újra'), h('button', { class: 'cap', onclick: () => { endGame(); render(); } }, 'Befejezés'))] : h('p', {}, 'Válassz egy játékot.')))];
  }
  function gameTick() {
    if (!game) return;
    const s = document.getElementById('score');
    if (s && s.textContent !== String(game.score)) s.textContent = game.score;
    if (game.over && !reported) { reported = true; if (game.score > (state.best[gameId] ?? 0)) { state.best[gameId] = game.score; persist(); toast(`Új rekord: ${game.score}`); } render(); }
  }
  function statsTab() {
    const s = state.stats, top = Object.entries(s.keys).sort((a, b) => b[1] - a[1]).slice(0, 8), days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return [d, s.days[dayKey(d)] ?? 0]; });
    const max = Math.max(1, ...days.map((d) => d[1])), fmt = (n) => n.toLocaleString('hu-HU');
    return [h('div', { class: 'cols' },
      h('div', { class: 'stack card' }, h('label', { class: 'check' }, check('Leütések számolása', s.on, (v) => { s.on = v; }), 'Leütések számolása'),
        h('p', { class: 'soft' }, 'Csak azt számolja, melyik billentyűt hányszor nyomtad le. Sorrendet és szöveget nem tárol, és semmit nem küld sehová.'),
        h('p', {}, `Összesen ${fmt(s.total)} leütés, ma ${fmt(s.days[dayKey()] ?? 0)}.`),
        s.total > 0 && h('button', { class: 'quiet', onclick: async () => { if (await app.ask({ title: 'Törlöd a statisztikát?', text: 'A számlálók nulláról indulnak.', ok: 'Törlés' })) { Object.assign(s, { total: 0, keys: {}, days: {} }); persist(); render(); } } }, 'Statisztika törlése')),
      h('div', { class: 'stack card' }, s.total ? [h('h2', {}, 'Elmúlt két hét'), h('div', { class: 'bars', role: 'img', 'aria-label': days.map(([d, n]) => `${d.getDate()}-án ${n}`).join(', ') }, days.map(([d, n]) => h('div', { title: `${d.toLocaleDateString('hu-HU')}: ${fmt(n)}` }, h('i', { style: `height:${Math.max(n ? 3 : 0, (n / max) * 90)}px` }), String(d.getDate())))),
        h('h2', {}, 'Leggyakoribb billentyűk'), h('p', {}, top.map(([u, n]) => `${app.usageName(Number(u))} ${fmt(n)}`).join(', '))] : h('p', { class: 'soft' }, 'Itt jelenik meg a hőtérképed, ha bekapcsolod a számolást.')))];
  }
  setInterval(() => { checkTimer(); const el = document.getElementById('timer-left'); if (el && timer) el.textContent = clockText(); }, 250);

  return {
    autoPanel, extrasPanel, smartEditor, runSmart, applyMood, surprise, keySound, countKey, timerLeft, gameTick, endGame,
    moods: MOODS, get game() { return game; }, get showStats() { return tab === 'stats' && state.stats.total > 0; },
    alarm: (now) => now < alarmUntil, currentScene, playScene, stopScene, sawApp: (name) => { seenApps = [name, ...seenApps.filter((x) => x !== name)].slice(0, 6); },
  };
}
