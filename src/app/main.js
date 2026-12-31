import { MODELS, FACTORY_CODES } from '../keyboard/models.js';
import { Keyboard, VENDOR_ID, USAGE_PAGE, CFG, macroBytes } from '../keyboard/protocol.js';
import { LIVE_EFFECTS, HARDWARE_MODES, palette, ramp, hsl, hexToRgb, rgbToHex, compileFormula } from '../lights/effects.js';
import { LEGENDS, MODIFIERS, MEDIA, SHORTCUTS, MACRO_MODES, PRODUCTS, usageLabel, usageName, usageList, encodeAction, describeAction, shortAction, codeUsage, eventUsage, textToEvents, releaseHeld } from '../keyboard/keys.js';
import { boost } from '../lights/color.js';
import { MusicAnalyser, spectrum } from '../lights/music.js';
import { h, select, slider, toast, ask as askUser, download } from './ui.js';
import { SLOT_COUNT, createExtras, assignSlots, slotCode, slotKeys, isNight } from '../extras/extras.js';
import { DEMO_LENGTH, GameLink, demoSound, demoState } from '../lights/gamelink.js';
import { MOUSE_AT, clickAlive, clickLight, cover, dpiLight } from '../lights/reactions.js';
import { createBluetooth } from '../bluetooth/panel.js';
import { createSkins } from '../skins/panel.js';
import { createMouse } from '../mouse/panel.js';
import { seen, unseen } from './seen.js';
import { clearTiles, drawTiles, tile } from './gallery.js';
import { RELEASES_URL, VERSION, fetchReleases, newer } from './updates.js';
import { STORE_KEY, load, save, newProfile, newMacro, cleanProfile, isProfile } from './store.js';

const $ = (id) => document.getElementById(id);
const state = load();
const desktop = window.desktop; // csak a telepített programban létezik
let prefs = null, displays = [], dark = false, system = { cpu: 0, ram: 0, idle: 0, caps: false }, battery = null;
const input = { hits: [], last: new Map(), heat: new Map(), bands: new Array(16).fill(0), screen: null, now: 0, music: new MusicAnalyser() };
input.bands = input.music.bands;
// Egérkattintások, a futó játék adatai, és hogy védett játék fut-e (a neve, vagy null)
let clicks = [], demo = null, safe = null, mic = 0;
const link = new GameLink(), linkError = {};
let view = 'light', brush = '#ff3d81', selected = null, macroId = null;
let kb = null, busy = false, liveOn = false, layout, keys = [], posOf = new Map(), ledOf = new Map();
let source = null, formula = { key: null, run: null, error: null };

const profile = () => state.profiles.find((p) => p.id === state.current);
const persist = () => { if (!save(state)) toast('A böngésző nem tudta elmenteni a profilt. Exportáld fájlba, hogy ne vesszen el.', true); };
// A böngésző és az USB-réteg angol hibái magyarul
const KNOWN = [[/device not found|NotFoundError/i, 'A kiválasztott eszköz nem található. Lehet, hogy kihúzták.'], [/permission denied|NotAllowedError/i, 'Nem kaptam engedélyt hozzá.'], [/could not start|NotReadableError/i, 'Az eszközt most egy másik program használja.'], [/failed to (write|receive|send) the.* report/i, 'Az USB-kapcsolat elakadt.'], [/failed to open the device/i, 'Az eszközt nem sikerült megnyitni. Lehet, hogy egy másik program használja.'], [/device (must be opened|has been|is closed)|disconnected/i, 'Az eszköz lecsatlakozott.']];
const clean = (e) => { const text = String(e?.message || e).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, ''); return KNOWN.find(([re]) => re.test(text) || re.test(e?.name ?? ''))?.[1] ?? text; };
const fail = (e) => { console.error(e); toast(clean(e), true); };
// Kérdés közben nem futhat felvétel: elvinné a beírt betűket
const ask = (o) => { if (recording || capturing) { stopRecording(); render(); } return askUser(o); };
const native = () => !!prefs?.native;
const guard = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { fail(e); return undefined; } };

/* ---------- Billentyűzet rajza ---------- */
function currentModel() {
  if (!kb) return state.demo;
  return state.models[kb.device.productId] ?? PRODUCTS.get(kb.device.productId) ?? state.demo;
}
function buildBoard() {
  const m = currentModel();
  layout = MODELS[m.model][m.layout] ?? MODELS[m.model].ansi;
  const pad = 13, W = layout.w + pad * 2, H = layout.h + pad * 2;
  const q = layout.keys.find((k) => k[0] === 43), w = layout.keys.find((k) => k[0] === 44);
  const grow = Math.max(0, w[1] - q[1] - q[3] - 1.6); // a rajzon túl keskeny kupakok kiegyenlítése
  const css = (v, total) => `${(v / total) * 100}%`;
  const box = (x, y, bw, bh) => `left:${css(x + pad, W)};top:${css(y + pad, H)};width:${css(bw, W)};height:${css(bh, H)}`;
  keys = layout.keys.map(([id, x, y, kw, kh]) => {
    const ww = kw + grow, hh = kh + Math.min(grow, 4);
    const label = h('span');
    const el = h('button', { class: ww < 26 ? 'key small' : 'key', type: 'button', style: box(x - grow / 2, y - Math.min(grow, 4) / 2, ww, hh), 'data-id': id }, label);
    return { id, el, label, x: (x + kw / 2) / layout.w, y: (y + kh / 2) / layout.h, v: (y + kh / 2) / layout.w, aspect: layout.h / layout.w, w: kw / layout.w };
  });
  // sorok alulról számozva, a futó felirathoz és a tankhoz
  const rows = [...new Set(keys.filter((k) => k.x < 0.6).map((k) => Math.round(k.y * layout.h / 8)))].sort((a, b) => b - a).filter((r, i, all) => !i || all[i - 1] - r > 1);
  for (const k of keys) k.fromBottom = rows.reduce((best, r, i) => (Math.abs(r * 8 - k.y * layout.h) < Math.abs(rows[best] * 8 - k.y * layout.h) ? i : best), 0);
  const gun = keys.find((k) => k.fromBottom === 3);
  for (const k of keys) { k.gunV = gun.v; k.top = rows.length - 1; }
  input.keys = keys;
  const plate = $('plate');
  plate.style.aspectRatio = `${W} / ${H}`;
  plate.replaceChildren(...keys.map((k) => k.el));
  if (layout.knob) {
    const [x, y, r] = layout.knob;
    plate.append(h('div', { class: 'knob', style: box(x - r, y - r, r * 2, r * 2), role: 'group', 'aria-label': 'Tekerő' },
      [[104, '●', 'Tekerő megnyomása'], [20, '↺', 'Tekerés balra'], [19, '↻', 'Tekerés jobbra']].map(([id, s, name]) => h('button', { type: 'button', 'data-id': id, 'data-sign': s, 'data-name': name }, s))));
  }
  locateKeys();
  drawLegends();
}

// A gyári kiosztás alapján megkeresi, hol lakik az egyes billentyűk kódja és LED-je.
function locateKeys() {
  posOf = new Map(); ledOf = new Map();
  if (!kb) return;
  const find = (id) => {
    const c = FACTORY_CODES[id];
    if (!c || (!c[1] && !c[2])) return;
    for (let p = 0; p < kb.mapSize; p++) {
      if (c.every((v, i) => kb.factoryMap[p * 3 + i] === v)) {
        posOf.set(id, p);
        const led = kb.ledMap[p];
        if (led < kb.mapSize) ledOf.set(id, led);
        return;
      }
    }
  };
  [...keys.map((k) => k.id), 19, 20, 104].forEach(find);
}

const factoryName = (id) => {
  const c = FACTORY_CODES[id], u = codeUsage(c);
  if (u) return usageName(u, state.legend);
  return MEDIA.find((m) => m[2].join() === c.join())?.[0] ?? 'Fn';
};
function drawLegends() {
  const p = profile();
  for (const el of $('plate').querySelectorAll('[data-id]')) {
    const id = Number(el.dataset.id), a = p.keymap[id], u = codeUsage(FACTORY_CODES[id]);
    const text = a ? shortAction(a, p.macros, state.legend) : el.dataset.sign ?? (u ? usageLabel(u, state.legend) : 'Fn');
    (el.querySelector('span') ?? el).textContent = text;
    el.classList.toggle('changed', !!a && view === 'keys');
    el.setAttribute('aria-label', (el.dataset.name ?? factoryName(id)) + (a ? `, most: ${describeAction(a, p.macros, state.legend)}` : ''));
    if (view === 'keys') el.setAttribute('aria-pressed', String(id === selected)); else el.removeAttribute('aria-pressed');
  }
  $('plate').classList.toggle('painting', view === 'light' && p.light === 'paint');
}

/* ---------- Fényszámítás ---------- */
function livePrep(l) {
  const pal = palette(l.stops);
  const key = l.code + l.stops + l.trusted;
  if (l.effect === 'code' && formula.key !== key) {
    formula = { key, run: null, error: null };
    if (l.trusted) { try { formula.run = compileFormula(l.code, pal); } catch (e) { formula.error = e.message; } }
    showFormulaError();
  }
  return { ...l, pal, ramp: ramp(l.stops), count: l.stops.length, code: formula.run };
}
const F_ROW = Array.from({ length: 12 }, (_, i) => 1 + i), N_ROW = Array.from({ length: 10 }, (_, i) => 22 + i);
const ROW_KINDS = [['none', 'Semmi'], ['hour', 'Óra'], ['minute', 'Perc'], ['cpu', 'Processzor'], ['ram', 'Memória'], ['battery', 'Akkumulátor'], ['headset', 'Fejhallgató töltöttsége'], ['timer', 'Időzítő']];
function drawRow(out, ids, kind, color) {
  if (kind === 'none') return;
  const now = new Date();
  if (kind === 'hour') { const n = (now.getHours() % 12 || 12) - 1; const lit = n < ids.length ? [n] : [9, n - 10]; ids.forEach((id, i) => out.has(id) && out.set(id, lit.includes(i) ? color : [6, 6, 8])); return; } // tíz billentyűn a 11: 1 és 0, a 12: 2 és 0
  const level = { minute: (now.getMinutes() + now.getSeconds() / 60) / 60, cpu: system.cpu, ram: system.ram, battery: battery?.level ?? 0, headset: bluetooth.battery(), timer: extras.timerLeft() }[kind] ?? 0;
  ids.forEach((id, i) => out.has(id) && out.set(id, color.map((v) => 5 + v * Math.max(0, Math.min(1, level * ids.length - i)))));
}
let phase = 0, lastTick = 0;
// plain: tartós mentéshez, éjszakai halványítás nélkül
function computeColors(now, plain = false) {
  const p = profile(), dt = Math.min(0.2, (now - lastTick) / 1000);
  lastTick = now;
  for (const [id, v] of input.heat) { const n = v * Math.exp(-dt / 7); if (n < 0.004) input.heat.delete(id); else input.heat.set(id, n); }
  const out = new Map();
  if (p.light === 'paint') {
    const base = hexToRgb(p.paintBase), k = p.paintBright / 100;
    for (const key of keys) out.set(key.id, boost(p.paint[key.id] ? hexToRgb(p.paint[key.id]) : base, k));
  } else if (p.light === 'hw') {
    const mode = HARDWARE_MODES.find((m) => m.id === p.hw.mode) ?? HARDWARE_MODES[0];
    phase += dt * (0.4 + p.hw.speed * 0.35);
    const set = { color: hexToRgb(p.hw.color), random: p.hw.random && !mode.noRandom, sign: p.hw.direction ? 1 : -1 }, k = p.hw.brightness / 4;
    for (const key of keys) out.set(key.id, mode.preview(key, phase, set).map((v) => v * k));
  } else {
    const fx = LIVE_EFFECTS[p.live.effect] ?? LIVE_EFFECTS.aurora, set = livePrep(p.live);
    const k = (p.live.bright / 100) * (!plain && isNight(state.auto.night) ? state.auto.night.level / 100 : 1);
    const second = LIVE_EFFECTS[p.live.second]?.reactive && !(LIVE_EFFECTS[p.live.second].scene && !LIVE_EFFECTS[p.live.second].layer) ? LIVE_EFFECTS[p.live.second] : null, top = hexToRgb(p.live.topColor), topSet = { ...set, pal: () => top, ramp: () => top, scale: 1, speed: 1, quiet: true };
    phase += dt * p.live.speed;
    input.now = now / 1000;
    // A leütés rétege és a lejátszott jelenet mindig 1-es sebességgel fut, az alapeffekt a sajátjával
    const recent = (speed) => ({ ...input, hits: input.hits.filter((x) => (input.now - x.at) * speed < 2.9) }), slowest = second || extras.currentScene(now) ? Math.min(1, p.live.speed) : p.live.speed;
    input.hits = input.hits.filter((x) => (input.now - x.at) * slowest < 2.9);
    const base = recent(p.live.speed), over1 = second && recent(1);
    try {
      for (const key of keys) {
        let c = fx.fn(key, phase, set, base);
        if (second) { const over = second.fn(key, phase, topSet, over1), w = Math.min(1, Math.max(...over) / 200); c = c.map((v, i) => v * (1 - w) + over[i] * w); }
        if (p.live.paintOver && p.paint[key.id]) c = hexToRgb(p.paint[key.id]);
        out.set(key.id, c);
      }
      const rowColor = hexToRgb(p.live.rowColor);
      drawRow(out, F_ROW, p.live.rowF, rowColor); drawRow(out, N_ROW, p.live.rowN, rowColor);
      if (p.live.caps && system.caps && out.has(63)) out.set(63, [255, 30, 30]);
      for (const [id, c] of out) out.set(id, boost(c.map((v) => Math.max(0, Math.min(255, v))), k));
    } catch (e) {
      formula.run = null; formula.error = e.message; showFormulaError();
    }
  }
  return out;
}
const colorBytes = (colors) => {
  const b = new Uint8Array(kb.mapSize * 3);
  for (const [id, c] of colors) { const led = ledOf.get(id); if (led !== undefined) b.set(c.map((v) => Math.max(0, Math.min(255, Math.round(v)))), led * 3); }
  return b;
};

function statColors() {
  const s = state.stats.keys, max = Math.max(1, ...Object.values(s)), heat = ramp(['#1b1c3a', '#2b5bff', '#00d5a0', '#ffd000', '#ff2d2d']);
  return new Map(keys.map((k) => [k.id, heat(Math.sqrt((s[codeUsage(FACTORY_CODES[k.id])] ?? 0) / max))]));
}
const glow = $('glow').getContext('2d');
let lampAt = 0;
function paintScreen(colors, now) {
  if (unseen()) return;
  glow.clearRect(0, 0, 96, 36);
  let sum = [0, 0, 0], weight = 0;
  for (const k of keys) {
    const c = (colors.get(k.id) ?? [0, 0, 0]).map(Math.round);
    k.el.style.setProperty('--c', c.map((v) => 26 + Math.round(v * 0.9)).join(','));
    glow.fillStyle = `rgb(${c})`;
    glow.fillRect(6 + k.x * 84 - 2.5, 4 + k.y * 28 - 3, 5, 6);
    const w = Math.max(...c) ** 2; weight += w; sum = sum.map((v, i) => v + c[i] * w);
  }
  if (now - lampAt > 400) { // a kezelőszervek a billentyűzet átlagos fényszínét veszik fel, olvasható világosságban
    lampAt = now;
    const c = weight ? sum.map((v) => v / weight) : [200, 200, 220], max = Math.max(...c, 1);
    document.documentElement.style.setProperty('--lamp', rgbToHex(c.map((v) => 122 + (v / max) * 133)));
  }
}

/* ---------- Ütemező: háttérben is fut, ezért külön szálból kapja az órajelet ---------- */
let sending = false, lastSend = 0;
// A játék fényei csak bekapcsolva és friss adatnál élnek; a bemutató ugyanezen az úton megy
let demoAt = 0, wasLinked = false, exeDraft = '';
function gameLights(now) {
  if (demo) {
    const t = (now - demo.from) / 1000;
    if (t > DEMO_LENGTH) { demo = null; link.reset(); return false; }
    if (now - demoAt > 60) { demoAt = now; link.update(demo.game, demoState(demo.game, t), now / 1000); }
    if (demo.game === 'wot') link.hear(demoSound(t), now / 1000);
    return link.active(now / 1000);
  }
  if (tanks()) link.hear(input.music, now / 1000);
  return !!link.game && state.games[link.game] && link.active(now / 1000);
}
function mouseClick(button) {
  const kind = state.click.on ? state.click[button] : 'none', p = profile(), at = performance.now() / 1000;
  if (!kind || kind === 'none' || dark) return;
  // A csatás jelenetek az egérre lőnek: a lövedék kirepül a jobb szélen, és akkor robban az egér, amikor odaér
  const playing = extras.currentScene(performance.now())?.id, layer = LIVE_EFFECTS[p.live.second], id = playing ?? (p.light !== 'live' ? null : LIVE_EFFECTS[p.live.effect]?.scene ? p.live.effect : layer?.scene ? p.live.second : null);
  if (id && keys.length) {
    const big = kind === 'boom', v = keys[0].aspect * MOUSE_AT.v;
    input.hits = [...input.hits.slice(-11), { id: -1, x: MOUSE_AT.x, v, at, tone: Math.random() }];
    clicks = [...clicks.slice(-5), { kind: 'hit', big, at: at + (LIVE_EFFECTS[id].flight ?? 0) / (!playing && id === p.live.effect ? p.live.speed : 1), tone: Math.random() }];
  }
  else clicks = [...clicks.slice(-5), { kind, at, tone: Math.random() }];
}
addEventListener('pointerdown', (e) => { if (!watching.click || safe) mouseClick(['left', '', 'right'][e.button] || null); }, true);
let failingSince = 0, pace = 0, lastFrameAt = 0;
async function tick() {
  const now = performance.now(), p = profile();
  input.now = now / 1000; clicks = clicks.filter((c) => clickAlive(c, input.now));
  const linked = !demo && link.active(now / 1000); // ha elhallgat a játék, a kiírás is kövesse
  if (linked !== wasLinked) { wasLinked = linked; if (view === 'games') render(); }
  readSource();
  // Kontrollerrel vagy kormánnyal játszva a Windows tétlennek látja a gépet, ezért játék közben nem alszik el
  const asleep = native() && !!state.auto.sleep && system.idle >= state.auto.sleep * 60 && !(link.game && state.games[link.game] && link.active(now / 1000));
  let colors = computeColors(now), shown = null, override = true, scene = null;
  if (extras.game) {
    const g = extras.game.colors(now); extras.gameTick();
    colors = new Map(keys.map((k) => [k.id, g.get(k.id) ?? [0, 0, 0]]));
  } else if (extras.alarm(now)) {
    const on = Math.floor(now / 250) % 2; colors = new Map(keys.map((k, i) => [k.id, (i + on) % 2 ? [255, 255, 255] : [255, 60, 0]]));
  } else if ((scene = extras.currentScene(now))) {
    const fx = LIVE_EFFECTS[scene.id], set = { pal: palette(fx.stops), ramp: ramp(fx.stops), count: fx.stops.length, scale: 1, speed: 1, once: true };
    colors = new Map(keys.map((k) => [k.id, fx.fn(k, scene.t, set, input).map((v) => Math.max(0, Math.min(255, v)))]));
  } else if (dark || asleep) {
    colors = new Map(keys.map((k) => [k.id, [0, 0, 0]]));
  } else if (gameLights(now)) {
    colors = link.colors(keys, now / 1000);
  } else {
    override = false;
    if (mic === 1) for (const id of micKeys()) if (colors.has(id)) colors.set(id, [255, 0, 0]);
    if (clicks.length && p.light !== 'hw') for (const k of keys) colors.set(k.id, clicks.reduce((c, x) => cover(c, clickLight(k, x, now / 1000)), colors.get(k.id)));
    if (view === 'extras' && extras.showStats) shown = statColors();
  }
  const level = !dark && !extras.game && mouse.dpiShow(now);
  if (level) { colors = dpiLight(colors, N_ROW, level); override = true; }
  paintScreen(shown ?? colors, now);
  drawTiles(keys, now);
  mouse.tick(colors, keys, now, dark || asleep, clicks);
  const wantLive = kb && !busy && (override || p.light === 'live' || p.light === 'paint');
  if (sending || !kb || busy || now - lastFrameAt < pace) return;
  sending = true; lastFrameAt = now;
  try {
    if (wantLive) {
      const keepAlive = now - lastSend > 180;
      const bytes = colorBytes(colors), changed = !kb.lastFrame || bytes.some((v, i) => v !== kb.lastFrame[i]);
      if (changed || keepAlive) { await kb.sendFrame(bytes, !changed); lastSend = now; }
      liveOn = true;
    } else if (liveOn) {
      await kb.endLive(); liveOn = false; // csak ha tényleg átment, különben a következő kör újra kéri
    }
    failingSince = 0; pace = pace < 5 ? 0 : pace * 0.8;
  } catch (e) {
    // Egy-egy kimaradt képkocka nem szakadás: lassabban próbálja tovább, és csak tartós hibánál engedi el
    failingSince ||= now; pace = Math.min(250, Math.max(50, pace * 2));
    console.warn('Billentyűzet:', e.message);
    if (performance.now() - failingSince > 4000) { failingSince = 0; await dropDevice(`Megszakadt a kapcsolat: ${e.message}`, true); }
  } finally { sending = false; }
}
const clock = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));

/* ---------- Hang és képernyő ---------- */
function stopSource() {
  sourceTry++;
  if (source?.kind === 'native' || nativeAsked) { nativeAsked = false; desktop.audio(null).catch(() => {}); }
  source?.stream?.getTracks().forEach((t) => t.stop());
  source?.audio?.close();
  source = null; input.screen = null; input.music.reset(); input.bands = input.music.bands;
}
// Effektváltáskor csak azt állítja le, amire már nincs szükség: az egér vagy ugyanaz az effekt tovább hallgathatja
function settleSource() { const kind = source ? (source.kind === 'screen' ? 'screen' : 'audio') : nativeAsked ? 'audio' : null; if (!kind) sourceTry++; else if (currentNeed() !== kind) stopSource(); }
// Mire van most szükség: 'audio', 'screen' vagy semmire. A zenére villogó egér is kérhet hangot.
const tanks = () => state.games.wot && link.game === 'wot' && link.active(performance.now() / 1000);
const currentNeed = () => (profile().light === 'live' && !(safe && LIVE_EFFECTS[profile().live.effect]?.needs === 'screen') && LIVE_EFFECTS[profile().live.effect]?.needs) || (mouse.needsAudio() || tanks() ? 'audio' : null);
let sourceTry = 0, nativeAsked = false, outputs = [], mics = [];
const nativeAudio = () => native() && !!desktop.audio;
// A választható hangforrások: Windowson minden kimenet, és mindenhol a mikrofonok
async function listSources() {
  if (nativeAudio()) outputs = await desktop.outputs().catch(() => []);
  mics = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId));
}
const audioChoices = () => [['auto', nativeAudio() ? `Automatikus: ami az alapértelmezett kimeneten szól${outputs.find((o) => o.main) ? ` (${outputs.find((o) => o.main).name})` : ''}` : 'A gépen szóló hang (megosztással)'],
  ...outputs.map((o) => [`out:${o.id}`, `Kimenet: ${o.name}${o.peak > 0.001 ? ' (most szól)' : ''}`]), ...mics.map((m, i) => [`mic:${m.deviceId}`, `Mikrofon: ${m.label || i + 1}`]), ...(mics.length ? [] : [['mic:', 'Mikrofon']])];
// A kiválasztott hangforrás elindítása
async function startAudio() {
  if (currentNeed() === 'screen') { toast('Egyszerre csak a képernyőt vagy a hangot tudja figyelni. Válts a billentyűzeten másik effektre, és utána indítsd el.', true); return undefined; }
  const pick = state.audioSource;
  if (pick.startsWith('mic:')) return startSource('mic', pick.slice(4));
  if (!nativeAudio()) return startSource('system');
  stopSource();
  const attempt = ++sourceTry, id = pick.startsWith('out:') ? pick.slice(4) : '', found = !id || (await desktop.outputs()).some((o) => o.id === id);
  if (attempt !== sourceTry) return undefined; // közben újat választottál
  if (!found) { state.audioSource = 'auto'; toast('A korábban választott hangkimenet most nem érhető el, ezért az alapértelmezettet figyelem.', true); return startAudio(); }
  nativeAsked = true;
  const ok = await desktop.audio(id);
  if (attempt !== sourceTry) return undefined; // az újabb indítás vagy a leállítás már intézkedett, azt nem állíthatja le
  if (!ok) { nativeAsked = false; throw new Error('Nem sikerült elindítani a hang figyelését. Indítsd újra az Arclightot.'); }
  if (currentNeed() !== 'audio') { nativeAsked = false; await desktop.audio(null); return undefined; }
  await listSources();
  if (attempt !== sourceTry) return undefined;
  const o = outputs.find((x) => (id ? x.id === id : x.main));
  source = { kind: 'native', an: true, label: o?.name ?? 'a gép hangkimenete', data: new Uint8Array(1024), packet: null };
  render();
  return undefined;
}
async function startSource(kind, micId) {
  stopSource();
  const attempt = ++sourceTry;
  const stream = kind === 'mic' ? await navigator.mediaDevices.getUserMedia({ audio: { ...(micId ? { deviceId: { exact: micId } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
    : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: kind === 'screen' ? 20 : 1 }, ...(desktop ? {} : { systemAudio: 'include' }), audio: kind === 'system' ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false });
  // Ha közben másik effektre váltottál, ez a megosztás már nem kell
  if (attempt !== sourceTry || !currentNeed() || (currentNeed() === 'screen') !== (kind === 'screen')) { stream.getTracks().forEach((t) => t.stop()); return; }
  if (kind === 'screen') {
    const video = h('video', { muted: true }); video.muted = true; video.srcObject = stream; await video.play();
    if (attempt !== sourceTry || safe || currentNeed() !== 'screen') { stream.getTracks().forEach((t) => t.stop()); return; } // közben indult el a védett játék
    const c = h('canvas', { width: 40, height: 14 });
    source = { kind, stream, video, ctx: c.getContext('2d', { willReadFrequently: true }) };
  } else {
    if (!stream.getAudioTracks().length) { stream.getTracks().forEach((t) => t.stop()); throw new Error('A megosztásban nem volt hang. Próbáld újra, és pipáld be a hang megosztását.'); }
    const audio = new AudioContext(), an = audio.createAnalyser();
    an.fftSize = 2048; an.smoothingTimeConstant = 0.35; an.minDecibels = -85; an.maxDecibels = -15;
    audio.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an);
    source = { kind, stream, audio, an, data: new Uint8Array(an.frequencyBinCount) };
  }
  stream.getTracks().forEach((t) => t.addEventListener('ended', () => { if (source?.stream === stream) { stopSource(); resumed = ''; setTimeout(render, 800); } }));
  render();
}
function readSource() {
  if (source?.video) {
    source.ctx.drawImage(source.video, 0, 0, 40, 14);
    input.screen = source.ctx.getImageData(0, 0, 40, 14);
  } else if (source?.kind === 'native') {
    const p = source.packet, meter = $('music-level'), note = $('music-note');
    if (!p) return;
    source.packet = null;
    if (p.state === 2) p.samples.fill(p.samples instanceof Uint8Array ? 128 : 0); // eltűnt a kimenet: csend, nem az utolsó hang ismétlése
    input.music.update(spectrum(p.samples, source.data), p.rate / p.samples.length, performance.now() / 1000);
    input.bands = input.music.bands;
    if (meter) meter.value = Math.min(1, Math.max(...input.bands));
    if (note) note.textContent = p.state === 2 ? `Ezt a kimenetet most nem tudom figyelni (${p.fault}). Válassz másikat a listából.` : '';
  } else if (source?.an) {
    source.an.getByteFrequencyData(source.data);
    input.music.update(source.data, source.audio.sampleRate / source.an.fftSize, performance.now() / 1000);
    input.bands = input.music.bands;
    const meter = $('music-level');
    if (meter) meter.value = Math.min(1, Math.max(...input.bands));
  }
}

/* ---------- Kapcsolat ---------- */
function setStatus() {
  const el = $('status');
  el.classList.toggle('on', !!kb);
  const m = currentModel();
  el.replaceChildren(...(kb ? [MODELS[m.model].name, h('span', { class: 'more' }, ' csatlakoztatva')] : [])); el.title = kb ? `${MODELS[m.model].name} csatlakoztatva` : '';
  if (!kb) el.textContent = navigator.hid ? 'Nincs billentyűzet, próbamód' : 'Ez a böngésző nem éri el a billentyűzetet. Nyisd meg Chrome-ban vagy Edge-ben.';
  $('connect').textContent = kb ? 'Leválasztás' : 'Csatlakozás';
  $('connect').disabled = !navigator.hid;
}
async function attach(device) {
  if (busy || kb) return;
  busy = true;
  const next = new Keyboard(device);
  try {
    await next.open();
    kb = next;
    const id = device.productId;
    if (!state.backups[id]) state.backups[id] = { profile: kb.profile, config: [...kb.config] };
    if (!PRODUCTS.has(id) && !state.models[id]) toast('Ezt a változatot nem ismerem név szerint. A Beállításokban válaszd ki a modellt.', true);
    adoptConfig();
    persist();
  } catch (e) {
    await next.close().catch(() => {});
    throw e;
  } finally { busy = false; }
  clearTimeout(lostNote); failingSince = 0; deaf = 0; pace = 0; letGo = false;
  if (lostOnce) { lostOnce = false; toast('A billentyűzet újra csatlakozott.'); }
  buildBoard(); render(); setStatus();
  if (state.hwChanged) hwChanged();
}
// Ha a profil a beépített effekteket használja, a billentyűzet pillanatnyi állapotából indul.
function adoptConfig() {
  const c = kb.config, p = profile();
  if (state.hwChanged || p.light !== 'hw' || !HARDWARE_MODES.some((m) => m.id === c[CFG.MODE])) return;
  p.hw = { mode: c[CFG.MODE], brightness: Math.min(4, c[CFG.BRIGHTNESS]), speed: Math.max(0, 4 - c[CFG.SPEED]), direction: c[CFG.DIRECTION] ? 1 : 0, random: c[CFG.RANDOM] !== 0, color: rgbToHex([...c.subarray(CFG.COLOR, CFG.COLOR + 3)]) };
}
// Alvásból ébredés vagy elakadás után magától újra próbálkozik, amíg te nem választottad le.
let letGo = false, retryTimer = null, lostOnce = false;
function retryLater() {
  clearInterval(retryTimer);
  retryTimer = setInterval(async () => {
    if (kb) { clearInterval(retryTimer); return; }
    try { const d = await knownDevice(); if (d) await attach(d); } catch { /* még nem elérhető, később újra */ }
  }, 2000);
}
// quiet: elakadásnál csak akkor szól, ha pár másodpercen belül nem jön vissza magától
let lostNote = null, losses = [];
async function dropDevice(message, quiet = false) {
  const old = kb;
  if (!old) return;
  kb = null; liveOn = false;
  if (message) retryLater();
  await old?.close().catch(() => {});
  const at = Date.now(), tell = (text) => { lostOnce = true; toast(text, true); };
  clearTimeout(lostNote);
  if (message && !quiet) tell(message);
  else if (message) {
    losses = [...losses.filter((t) => at - t < 180000), at];
    if (losses.length === 3) tell('A billentyűzet kapcsolata újra és újra megszakad. Lépj ki a gyári Endorfy programból, és próbáld másik USB-csatlakozóban.');
    else lostNote = setTimeout(() => { if (!kb) tell(message); }, 6000);
  }
  buildBoard(); render(); setStatus();
}
$('connect').onclick = guard(async () => {
  clearInterval(retryTimer);
  if (kb) {
    for (let i = 0; busy && i < 80; i++) await new Promise((done) => setTimeout(done, 50));
    if (!kb) return undefined;
    busy = true; letGo = true;
    try { if (liveOn) await kb.endLive(); } catch { /* nem válaszol: akkor is elengedi */ } finally { busy = false; }
    return dropDevice();
  }
  const [device] = await navigator.hid.requestDevice({ filters: [{ vendorId: VENDOR_ID, usagePage: USAGE_PAGE }] });
  if (device) await attach(device);
});
const knownDevice = async () => (await navigator.hid.getDevices()).find((d) => d.vendorId === VENDOR_ID && (d.collections ?? []).some((c) => c.usagePage === USAGE_PAGE));
const autoAttach = async () => {
  try { const device = await knownDevice(); if (device) await attach(device); } catch (e) { fail(e); retryLater(); }
};
navigator.hid?.addEventListener('disconnect', (e) => { if (kb?.device === e.device) dropDevice('A billentyűzet lecsatlakozott.'); });
navigator.hid?.addEventListener('connect', (e) => { if (e.device && e.device.vendorId !== VENDOR_ID) return; if (e.device) letGo = false; if (!letGo) setTimeout(autoAttach, 400); });

// Egy tartós írás idejére megállítja az élő képkockákat.
async function withKeyboard(job, done) {
  if (!kb) { toast('Előbb csatlakoztasd a billentyűzetet.', true); return false; }
  for (let i = 0; busy && i < 60; i++) await new Promise((done) => setTimeout(done, 50)); // előbb befejezi az előző mentést
  if (!kb) return false;
  if (busy) { toast('A billentyűzet még az előző mentésen dolgozik. Próbáld újra.', true); return false; }
  busy = true;
  try {
    if (liveOn) { await kb.endLive(); liveOn = false; }
    await job();
    if (done) toast(done);
    return true;
  } catch (e) { fail(e); setTimeout(checkAlive, 300); return false; } finally { busy = false; }
}
// Beépített effektnél nem megy képkocka, ezért egy elakadt kapcsolat magától nem derülne ki
let deaf = 0;
async function checkAlive() {
  if (!kb || busy || sending) return;
  const mine = kb;
  try { await mine.ping(); deaf = 0; } catch (e) {
    if (kb !== mine || busy) return;
    if (++deaf >= 2) { deaf = 0; await dropDevice(`Megszakadt a kapcsolat: ${e.message}`, true); } else setTimeout(checkAlive, 700);
  }
}
setInterval(() => { if (!liveOn) checkAlive(); }, 5000);
let hwTimer;
function hwChanged() {
  state.hwChanged = profile().light === 'hw'; // amíg nincs biztosan a billentyűzeten, a következő csatlakozáskor újra felteszi
  persist();
  clearTimeout(hwTimer);
  if (!kb) return;
  hwTimer = setTimeout(async () => {
    if (!kb || busy) return hwChanged();
    const w = profile().hw;
    if (profile().light !== 'hw') return undefined;
    const next = [w.mode, w.brightness, 4 - w.speed, w.direction, w.random ? 255 : 0, ...hexToRgb(w.color)];
    const ok = await withKeyboard(async () => {
      await kb.refreshConfig(); // Fn-gombokkal közben átállíthattad
      if (next.every((v, i) => v === kb.config[i])) return; // fölöslegesen nem írja a billentyűzet memóriáját
      await kb.setLighting({ mode: w.mode, brightness: w.brightness, speed: 4 - w.speed, direction: w.direction, random: w.random, color: hexToRgb(w.color) });
    });
    if (ok && w === profile().hw && next.join() === [w.mode, w.brightness, 4 - w.speed, w.direction, w.random ? 255 : 0, ...hexToRgb(w.color)].join()) { state.hwChanged = false; persist(); }
    return undefined;
  }, 350);
}

/* ---------- Nézetek ---------- */
const VIEWS = { light: 'Fények', mouse: 'Egér', bluetooth: 'Bluetooth', games: 'Játékfények', skins: 'War Thunder', keys: 'Kiosztás', macros: 'Makrók', auto: 'Automatika', extras: 'Extrák', settings: 'Beállítások' };
const ICONS = {
  skins: '<path d="M4 15h16l1.5 2.5A2 2 0 0 1 19.8 20H4.2a2 2 0 0 1-1.7-2.5zM6 15v-3h9v3M9 12V9h5v3M14 10.5h7"/>',
  bluetooth: '<path d="M7 8l10 8-5 4.5v-17L17 8 7 16"/>',
  games: '<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 10.5v4M6 12.5h4M15 11.5h.01M17.5 13.5h.01"/>',
  mouse: '<rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 6.5v3.5"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>', keys: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M12 10h.01M17 10h.01M8 14h8"/>',
  macros: '<path d="M8 5v14l11-7z"/>', auto: '<path d="M4 8h11l-3-3M20 16H9l3 3"/>', extras: '<path d="M12 4l2.3 5 5.2.6-3.9 3.6 1.1 5.3L12 15.8 7.3 18.5l1.1-5.3L4.5 9.6 9.7 9z"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const icon = (id) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`; return t.content.firstChild; };
const HINTS = {
  hw: 'Ezek az effektek a billentyűzetben futnak, a program nélkül is megmaradnak. A rajz csak közelítés.',
  paint: 'Kattints vagy húzd végig az egeret a billentyűkön. Jobb gombbal törölsz. A program nélkül csak mentés után marad meg.',
  live: desktop ? 'Az élő effekt addig fut, amíg az Arclight fut, a háttérben is. Utána visszatér a billentyűzet saját fénye.' : 'Az élő effekt addig fut, amíg ez az ablak nyitva van. Utána visszatér a billentyűzet saját fénye.',
  keys: 'Válaszd ki a billentyűt vagy a tekerőt, amelyiknek más feladatot adnál.',
  macros: 'A makrókat a Kiosztás fülön rendelheted billentyűhöz.', auto: 'Profil- és fényváltás magától, amikor kell.', extras: 'Hangok, időzítő, játékok és statisztika.', settings: '', mouse: 'Logitech G102 és G203 LIGHTSYNC.', games: 'A játék eseményei a billentyűzeten.', skins: 'Letöltött skinek beszerelése egy kattintással.', bluetooth: 'Fejhallgatók keresése, csatlakoztatása és javítása, a Windows menüi nélkül.',
};
// Újrarajzolás után a fókusz ugyanarra a vezérlőre kerül vissza, így billentyűzetről is kezelhető marad.
// A név a vezérlő saját felirata vagy a címkéjének szövege, így két hasonló jelölő sem keveredik össze.
const CONTROLS = '#panel button, #panel select, #panel input, #panel textarea, #panel summary, #views button', TEXTS = '#panel :is(input[type="text"], input[type="number"], input[type="time"], textarea)';
const focusName = (el) => `${el.tagName}|${el.type}|${el.getAttribute('aria-label') ?? (el.tagName === 'BUTTON' ? el.textContent : [...(el.closest('label')?.childNodes ?? [])].filter((n) => n.nodeType === 3).map((n) => n.data).join())}`;
function rememberFocus() {
  const el = document.activeElement; if (!el?.matches?.(CONTROLS)) return () => {};
  const all = [...document.querySelectorAll(CONTROLS)], name = focusName(el), nth = all.filter((x) => focusName(x) === name).indexOf(el), at = all.indexOf(el);
  return () => { const now = [...document.querySelectorAll(CONTROLS)], same = now.filter((x) => focusName(x) === name); (same[nth] ?? same[0] ?? now[Math.min(at, now.length - 1)])?.focus({ preventScroll: true }); };
}
// Amíg nyomod az egeret, húzol egy csúszkát, vagy írsz egy mezőbe, az oldal nem épül újra alattad: utána pótolja.
let held = false, settling = false, waiting = false;
const typing = () => { const el = document.activeElement; return !!el?.typed && el.matches(TEXTS); };
// Nyitott lenyíló lista vagy színválasztó alatt sem cserélheti ki a vezérlőt
const picking = () => { try { return !!document.querySelector('#panel :is(select, input):open'); } catch { return false; } };
let pickTimer = null;
const flush = () => setTimeout(() => { settling = false; if (!waiting || held || typing()) return; if (picking()) { clearTimeout(pickTimer); pickTimer = setTimeout(flush, 150); return; } waiting = false; render(); }, 0);
// Amit még nem hagytál el, azt is elmenti (kilépéskor és tálcára záráskor)
const commitTyped = () => { const el = document.activeElement; if (el?.typed) el.dispatchEvent(new Event('change', { bubbles: true })); };
addEventListener('pointerdown', (e) => { held = e.button === 0 && !e.target.closest?.('select, input[type="color"], input[type="file"]'); if (capturing && !e.target.closest?.('[data-capture]')) { capturing = null; render(); } if (!held) flush(); }, true);
addEventListener('click', () => { held = false; flush(); }, true);
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, (e) => { if (n === 'blur' && e.target !== window) return; setTimeout(() => { held = false; flush(); }, 0); }, true);
addEventListener('input', (e) => { if (e.target.matches?.(TEXTS)) e.target.typed = true; }, true);
addEventListener('change', (e) => { if (e.target.matches?.(TEXTS)) { e.target.typed = false; settling = true; flush(); } }, true);
addEventListener('focusout', (e) => { if (e.target.typed) { e.target.typed = false; settling = true; flush(); } }, true);
// A csúszka kitöltött része a gombjáig ér
const fillRange = (el) => el.style.setProperty('--p', `${((el.value - el.min) / (el.max - el.min || 1)) * 100}%`);
addEventListener('input', (e) => { if (e.target.type === 'range') fillRange(e.target); });
const SCROLLERS = ['#panel .events-wrap', '#panel .cols.studio > :last-child'];
let drawnPlace = '';
function render() {
  if (held || settling || typing() || picking()) { waiting = true; if (!held) flush(); drawLegends(); syncDesktop(); setTimeout(headsetStatus, 0); return; }
  waiting = false;
  const refocus = rememberFocus(), p = profile(), place = `${view}/${p.light}/${macroId}`, scrolls = place === drawnPlace ? SCROLLERS.map((s) => document.querySelector(s)?.scrollTop ?? 0) : null;
  drawnPlace = place;
  clearTiles();
  $('profile').replaceChildren(...state.profiles.map((x) => h('option', { value: x.id, selected: x.id === p.id }, x.name)));
  $('profile-delete').disabled = state.profiles.length < 2;
  $('views').replaceChildren(...Object.entries(VIEWS).map(([id, name]) => h('button', { class: `nav-item${{ keys: ' group', auto: ' group', settings: ' last' }[id] ?? ''}`, title: name, 'aria-label': name, pressed: id === view, onclick: () => { stopRecording(); extras.endGame(); view = id; render(); $('scroll').scrollTop = 0; scrollTo(0, 0); } }, icon(id), name)));
  document.body.dataset.size = ['mouse', 'bluetooth', 'games', 'skins', 'macros', 'auto', 'settings'].includes(view) ? 'small' : view === 'keys' || p.light === 'paint' ? 'big' : 'mid';
  $('title').textContent = VIEWS[view];
  $('mouse-status').hidden = !mouse.connected(); $('mouse-status').className = 'status on'; $('mouse-status').textContent = 'G102'; headsetStatus();
  $('hint').textContent = HINTS[view === 'light' ? p.light : view];
  $('panel').replaceChildren(...{ light: lightPanel, mouse: mouse.panel, bluetooth: bluetooth.panel, games: gamesPanel, skins: skins.panel, keys: keysPanel, macros: macrosPanel, auto: extras.autoPanel, extras: extras.extrasPanel, settings: settingsPanel }[view]().filter(Boolean));
  $('mouse').hidden = !mouse.connected() && view !== 'mouse';
  drawLegends();
  syncDesktop();
  document.querySelectorAll('input[type="range"]').forEach(fillRange);
  scrolls?.forEach((top, i) => { const el = document.querySelector(SCROLLERS[i]); if (el) el.scrollTop = top; });
  if (recording) { const list = document.querySelector(SCROLLERS[0]); if (list) list.scrollTop = list.scrollHeight; }
  refocus();
}

/* Fények */
const SWATCHES = ['#ff2d2d', '#ff7a00', '#ffd000', '#35e06b', '#00e5d0', '#2b8cff', '#7a4dff', '#ff3d9a', '#ffffff', '#000000'];
const colorRow = (value, set) => {
  const picker = h('input', { type: 'color', value, 'aria-label': 'Egyéni szín', oninput: (e) => { set(e.target.value); mark(e.target.value); } });
  const list = SWATCHES.map((c) => h('button', { class: 'swatch', type: 'button', style: `background-color:${c}`, 'aria-label': `Szín ${c}`, pressed: c === value, onclick: () => { set(c); picker.value = c; mark(c); } }));
  const mark = (v) => list.forEach((b, i) => b.setAttribute('aria-pressed', String(SWATCHES[i] === v)));
  return h('div', { class: 'row' }, picker, list);
};
function lightPanel() {
  const p = profile();
  const tabs = h('div', { class: 'segments', role: 'group', 'aria-label': 'Fény típusa' }, [['hw', 'Beépített effekt'], ['paint', 'Festés'], ['live', 'Élő effekt']].map(([id, name]) => h('button', {
    class: 'segment', pressed: p.light === id, onclick: () => { extras.stopScene(); p.light = id; settleSource(); if (id === 'hw') hwChanged(); persist(); render(); },
  }, name)));
  return [tabs, h('div', { class: 'cols studio' }, ...{ hw: hwPanel, paint: paintPanel, live: livePanel }[p.light](p))];
}
const power = (v) => (v > 100 ? `${v}% ⚡` : `${v}%`);
const OVERDRIVE = () => h('p', { class: 'soft' }, '100% fölött overdrive: a halványabb részek is erősen világítanak, a teljes színek pedig fehérebbek és szemre fényesebbek lesznek.');
function hwPanel(p) {
  const w = p.hw, m = HARDWARE_MODES.find((x) => x.id === w.mode) ?? HARDWARE_MODES[0];
  const percent = (v) => `${v * 25}%`;
  return [
    h('div', { class: 'tiles' }, HARDWARE_MODES.map((x) => tile({ name: x.name, pressed: x.id === w.mode, onclick: () => { w.mode = x.id; hwChanged(); render(); },
      draw: (k, t) => x.preview(k, t, { color: hexToRgb(w.color), random: w.random && !x.noRandom, sign: w.direction ? 1 : -1 }) }))),
    h('div', { class: 'stack card' }, h('h2', {}, m.name),
      slider('Fényerő', w.brightness, [0, 4, 1], percent, (v) => { w.brightness = v; hwChanged(); }),
      m.speed && slider('Sebesség', w.speed, [0, 4, 1], (v) => `${v + 1}/5`, (v) => { w.speed = v; hwChanged(); }),
      m.dir && h('div', { class: 'row' }, 'Irány', [1, 0].map((v, i) => h('button', { class: 'cap', pressed: w.direction === v, onclick: () => { w.direction = v; hwChanged(); render(); } }, m.dir[i]))),
      m.color && !m.noRandom && h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: w.random, onchange: (e) => { w.random = e.target.checked; hwChanged(); render(); } }), 'Váltakozó színek'),
      m.color && (m.noRandom || !w.random) && colorRow(w.color, (c) => { w.color = c; hwChanged(); }),
      w.brightness === 4 && h('p', { class: 'soft' }, 'Ennél többet a billentyűzet a saját effektjeinél nem enged. Az Élő effekt és a Festés fényereje 200%-ig mehet.'),
      m.noRandom && h('p', { class: 'soft' }, 'Ez az effekt négy színt ismer: pirosat, sárgát, zöldet és ciánt. A választott színhez legközelebbit kapod.')),
  ];
}
const GROUPS = {
  Mind: () => keys.map((k) => k.id), WASD: () => [44, 64, 65, 66], Nyilak: () => [96, 113, 114, 115],
  'F-sor': () => keys.filter((k) => k.id >= 1 && k.id <= 12).map((k) => k.id), Számok: () => keys.filter((k) => k.id >= 22 && k.id <= 31).map((k) => k.id),
  Betűk: () => keys.filter((k) => { const u = FACTORY_CODES[k.id][2]; return u >= 4 && u <= 0x1d; }).map((k) => k.id),
  Módosítók: () => keys.filter((k) => FACTORY_CODES[k.id][1] || [42, 63, 110].includes(k.id)).map((k) => k.id),
  Numerikus: () => keys.filter((k) => { const u = FACTORY_CODES[k.id][2]; return u >= 0x53 && u <= 0x63; }).map((k) => k.id),
};
// Egy lépés visszavonható: a nagy műveletek a kézzel festett színeket is felülírják
let paintUndo = null;
const keepPaint = (p, bright) => { paintUndo = { id: p.id, paint: { ...p.paint }, ...(bright ? { bright: p.paintBright } : {}) }; };
function paintPanel(p) {
  const has = new Set(keys.map((k) => k.id));
  const gradient = (axis) => { const r = ramp([brush, second]); keepPaint(p); for (const k of keys) p.paint[k.id] = rgbToHex(r(k[axis])); persist(); render(); };
  let second = p.paintBase;
  return [
    h('div', { class: 'stack card' }, h('h2', {}, 'Ecset'), colorRow(brush, (c) => { brush = c; }),
      h('div', { class: 'choices' }, Object.entries(GROUPS).filter(([, ids]) => ids().some((id) => has.has(id))).map(([name, ids]) => h('button', { class: 'cap', onclick: () => { keepPaint(p); ids().filter((id) => has.has(id)).forEach((id) => { p.paint[id] = brush; }); persist(); render(); } }, name))),
      h('p', { class: 'soft' }, 'A gombok az egész csoportot az ecset színére festik.')),
    h('div', { class: 'stack card' }, h('h2', {}, 'Háttér és mentés'),
      h('label', { class: 'row' }, h('input', { type: 'color', value: p.paintBase, oninput: (e) => { p.paintBase = second = e.target.value; persist(); } }), 'Háttérszín a festetlen billentyűkhöz'),
      h('div', { class: 'row' }, h('button', { class: 'cap', onclick: () => gradient('x') }, 'Átmenet balról jobbra'), h('button', { class: 'cap', onclick: () => gradient('y') }, 'Átmenet fentről le')),
      h('p', { class: 'soft' }, 'Az átmenet az ecset színéből a háttérszínbe tart.'),
      slider('Fényerő', p.paintBright, [0, 200, 5], power, (v) => { p.paintBright = v; persist(); }),
      h('div', { class: 'row' },
        h('button', { class: 'cap strong', onclick: () => withKeyboard(() => kb.saveColors(colorBytes(computeColors(performance.now(), true))), 'A festés a billentyűzetre mentve') }, 'Mentés a billentyűzetre'),
        h('button', { class: 'cap', onclick: () => { keepPaint(p); p.paint = {}; persist(); render(); } }, 'Festés törlése'),
        paintUndo?.id === p.id && h('button', { class: 'cap', onclick: () => { p.paint = paintUndo.paint; p.paintBright = paintUndo.bright ?? p.paintBright; paintUndo = null; persist(); render(); } }, 'Visszavonás'))),
  ];
}
const PALETTES = [['#00e5a0', '#1677ff', '#b04dff'], ['#ff2d55', '#ff9500', '#ffe14d'], ['#2b00ff', '#00c8ff', '#eaffff'], ['#ff3d9a', '#7a4dff', '#1f1147'], ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff'], ['#134d2c', '#5fd068', '#f2ffb0']];
const stripCss = (s) => `background:linear-gradient(90deg, ${s.length > 1 ? s.join(',') : `${s[0]},${s[0]}`})`;
function livePanel(p) {
  const l = p.live, fx = LIVE_EFFECTS[l.effect] ?? LIVE_EFFECTS.aurora, set = (k) => (v) => { l[k] = v; persist(); };
  const times = (v) => `${v.toFixed(1)}×`;
  const group = (title, test) => [h('h2', {}, title), h('div', { class: 'tiles' }, Object.entries(LIVE_EFFECTS).filter(([, x]) => test(x)).map(([id, x], i) => {
    const stops = l.effect !== id ? x.stops ?? l.stops : l.stops, set = { ...l, pal: palette(stops), ramp: ramp(stops), count: stops.length, speed: 1, scale: 1 };
    return tile({ name: x.name, pressed: id === l.effect, offset: i * 1.7, draw: (k, t, demo) => (id === 'code' ? palette(stops)(Math.hypot(k.x - 0.5, k.y - 0.5) - t * 0.3) : x.fn(k, t, set, demo)),
      onclick: () => { if (x.stops) l.stops = [...x.stops]; /* mindig a saját színeivel indul */ extras.stopScene(); l.effect = id; settleSource(); persist(); render(); } });
  }))];
  const own = (x) => x === LIVE_EFFECTS.code || x === LIVE_EFFECTS.text;
  const rowPick = (k, label) => h('label', { class: 'row' }, label, select(l[k], ROW_KINDS, (v) => { l[k] = v; persist(); render(); }));
  return [
    h('div', { class: 'stack wide' },
      group('Jelenetek', (x) => x.scene && !x.war), group('Vietnámi háború', (x) => x.war),
      h('h2', {}, 'Kész hangulatok'),
      h('div', { class: 'choices' }, extras.moods.map(([name, mood]) => h('button', { class: 'cap', onclick: () => extras.applyMood(mood) }, h('i', { class: 'dot', style: stripCss(mood.stops) }), name)), h('button', { class: 'cap strong', onclick: extras.surprise }, 'Lepj meg')),
      group('Mozgó effektek', (x) => !x.reactive && !x.needs && !own(x)), group('Leütésre reagál', (x) => x.reactive && !x.scene), group('Külső forrás', (x) => x.needs), group('Saját', own)),
    h('div', { class: 'stack card' },
      h('h2', {}, fx.name),
      h('p', { class: 'soft' }, fx.hint),
      fx.needs === 'screen' && h('div', { class: 'row' }, source ? h('button', { class: 'cap', onclick: () => { stopSource(); render(); } }, 'Megosztás leállítása') : h('button', { class: 'cap strong', onclick: guard(() => startSource('screen')) }, 'Képernyő megosztása')),
      fx.needs === 'audio' && audioPicker(),
      fx.scene && h('button', { class: 'cap strong', onclick: () => extras.playScene(l.effect) }, 'Lejátszás hanggal'),
      fx.reactive && !native() && h('p', { class: 'soft' }, 'Böngészőben csak az ebben az ablakban leütött billentyűkre reagál. A telepített program minden leütést észrevesz.'),
      fx.needs === 'screen' && displays.length > 1 && h('label', { class: 'row' }, 'Melyik képernyő', select(state.display ?? displays.find((d) => d.primary)?.id, displays.map((d) => [d.id, d.name]), (v) => { state.display = Number(v); desktop.useDisplay(state.display); stopSource(); persist(); render(); })),
      l.effect === 'text' && h('label', { class: 'row' }, 'Felirat', h('input', { type: 'text', maxlength: 80, value: l.text, oninput: (e) => { l.text = e.target.value || ' '; persist(); } })),
      l.effect === 'code' && codeEditor(l),
      l.effect !== 'screen' && [
        h('h2', {}, 'Színek'),
        h('div', { class: 'choices' }, PALETTES.map((s, i) => h('button', { class: 'strip', style: stripCss(s), 'aria-label': `${i + 1}. paletta`, pressed: s.join() === l.stops.join(), onclick: () => { l.stops = [...s]; persist(); render(); } }))),
        h('div', { class: 'row' }, l.stops.map((c, i) => h('input', { type: 'color', value: c, 'aria-label': `${i + 1}. szín`, oninput: (e) => { l.stops[i] = e.target.value; persist(); } })),
          l.stops.length < 8 && h('button', { class: 'quiet', onclick: () => { l.stops.push(l.stops.at(-1)); persist(); render(); } }, 'Szín hozzáadása'),
          l.stops.length > 1 && h('button', { class: 'quiet', onclick: () => { l.stops.pop(); persist(); render(); } }, 'Utolsó törlése'),
          fx.stops && fx.stops.join() !== l.stops.join() && h('button', { class: 'quiet', onclick: () => { l.stops = [...fx.stops]; persist(); render(); } }, 'Eredeti színek')),
      ],
      fx.uses.includes('speed') && slider('Sebesség', l.speed, [0.1, 4, 0.1], times, set('speed')),
      fx.uses.includes('scale') && slider(l.effect === 'audio' ? 'Érzékenység' : 'Méret', l.scale, [0.3, 3, 0.1], times, set('scale')),
      fx.uses.includes('angle') && slider('Irány', l.angle, [0, 360, 5], (v) => `${v}°`, set('angle')),
      slider('Fényerő', l.bright, [0, 200, 5], power, set('bright')), OVERDRIVE(),
      h('h2', {}, 'Rétegek az effekt fölött'),
      h('div', { class: 'row' }, 'Leütésre', select(l.second, [['none', 'Semmi'], ...Object.entries(LIVE_EFFECTS).filter(([id, x]) => x.reactive && id !== 'heat' && (!x.scene || x.layer)).map(([id, x]) => [id, x.name])], (v) => { l.second = v; persist(); render(); }, { 'aria-label': 'Leütésre' }), l.second !== 'none' && h('input', { type: 'color', value: l.topColor, 'aria-label': 'Leütés színe', oninput: (e) => { l.topColor = e.target.value; persist(); } })),
      h('div', { class: 'row' }, rowPick('rowF', 'F-sor'), rowPick('rowN', 'Számsor'), (l.rowF !== 'none' || l.rowN !== 'none') && h('input', { type: 'color', value: l.rowColor, 'aria-label': 'Kijelző színe', oninput: (e) => { l.rowColor = e.target.value; persist(); } })),
      ['cpu', 'ram'].some((x) => [l.rowF, l.rowN].includes(x)) && !desktop && h('p', { class: 'soft' }, 'A processzor és a memória terhelését csak a telepített program látja.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: l.caps, onchange: (e) => { l.caps = e.target.checked; persist(); render(); } }), 'A Caps Lock pirosan világítson, ha be van kapcsolva'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: l.paintOver, onchange: (e) => { l.paintOver = e.target.checked; persist(); } }), 'A Festésben kiszínezett billentyűk maradjanak a helyükön'),
      h('button', { class: 'cap', onclick: () => {
        keepPaint(p, true); for (const [id, c] of computeColors(performance.now(), true)) p.paint[id] = rgbToHex(c);
        p.light = 'paint'; p.paintBright = 100; settleSource(); persist(); render(); toast('A pillanatkép átkerült a Festésbe. Az előző festést a Visszavonás gomb hozza vissza.');
      } }, 'Pillanatkép a Festésbe')),
  ];
}
// Hangforrás választó: a Fények és az Egér oldalon is ez látszik
function audioPicker() {
  const choices = audioChoices();
  if (!choices.some(([v]) => v === state.audioSource)) choices.push([state.audioSource, 'Korábban választott, most nem elérhető']);
  return h('div', { class: 'stack wide' },
    h('label', { class: 'stack wide' }, 'Hangforrás', select(state.audioSource, choices, (v) => { state.audioSource = v; persist(); startAudio().catch(fail); }, { 'aria-label': 'Hangforrás' })),
    source?.an ? [h('div', { class: 'meter' }, h('meter', { id: 'music-level', min: 0, max: 1, value: 0, 'aria-label': 'Bejövő hang' }), h('p', { class: 'soft' }, `Ezt hallom: ${source.kind === 'mic' ? 'mikrofon' : source.label || outputName || 'a gép hangja'}. Ha a sáv nem mozog, válassz másik forrást.`), h('p', { class: 'error', id: 'music-note' })),
      h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => listSources().then(render) }, 'Lista frissítése'), h('button', { class: 'quiet', onclick: () => { stopSource(); render(); } }, 'Figyelés leállítása'))]
      : h('button', { class: 'cap strong', onclick: guard(startAudio) }, 'Figyelés indítása'));
}
function codeEditor(l) {
  return h('div', { class: 'stack wide' },
    h('textarea', { class: 'code', rows: 4, spellcheck: 'false', 'aria-label': 'Képlet', value: l.code, oninput: (e) => { l.code = e.target.value; persist(); } }),
    h('p', { class: 'error', id: 'formula-error' }, formula.error ?? ''),
    !l.trusted && h('div', { class: 'stack' }, h('p', {}, 'Ez a képlet importált fájlból jött, ezért nem indult el magától. Csak akkor futtasd, ha megbízol a forrásában.'),
      h('button', { class: 'cap', onclick: () => { l.trusted = true; persist(); render(); } }, 'Megbízom benne, futtatás')),
    h('p', { class: 'soft' }, 'Használható: ', h('span', { class: 'code' }, 'x, y'), ' a hely 0 és 1 között, ', h('span', { class: 'code' }, 't'), ' az idő, ', h('span', { class: 'code' }, 'i'), ' a billentyű sorszáma, ',
      h('span', { class: 'code' }, 'szin(u), hsl(h,s,l), zaj(x,y,z), tavolsag(x,y), veletlen(i), sin, cos, abs'), '.'),
    h('div', { class: 'row' }, [['Spirál', 'szin(Math.atan2(y - 0.5, x - 0.5) / 6.28 + tavolsag(0.5, 0.5) * 2 - t * 0.3)'], ['Sakktábla', 'szin((Math.floor(x * 15) + Math.floor(y * 6)) % 2 * 0.5 + t * 0.1)'], ['Szívverés', 'szin(y * 0.3).map(v => v * Math.pow(abs(sin(t * 3)), 6))']].map(([name, code]) => h('button', { class: 'quiet', onclick: () => { l.code = code; l.trusted = true; persist(); render(); } }, `${name} példa`))));
}
function showFormulaError() { const el = $('formula-error'); if (el) el.textContent = formula.error ?? ''; }

// Festés egérrel vagy ujjal
let painting = null;
const keyAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.key');
const dab = (el) => { const p = profile(); if (!el) return; if (painting === 'erase') delete p.paint[el.dataset.id]; else p.paint[el.dataset.id] = brush; };
const canPaint = () => view === 'light' && profile().light === 'paint';
$('plate').addEventListener('pointerdown', (e) => { if (!canPaint() || !e.target.closest('.key')) return; e.target.releasePointerCapture?.(e.pointerId); keepPaint(profile()); painting = e.button === 2 ? 'erase' : 'draw'; dab(keyAt(e)); });
const endStroke = () => { if (painting) { painting = null; persist(); render(); } };
addEventListener('pointermove', (e) => { if (painting && !e.buttons) endStroke(); else if (painting) dab(keyAt(e)); });
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, endStroke);
$('plate').addEventListener('contextmenu', (e) => { if (canPaint()) e.preventDefault(); });
$('plate').addEventListener('click', (e) => {
  const el = e.target.closest('[data-id]');
  if (!el) return;
  if (extras.game) { extras.game.press(Number(el.dataset.id), performance.now()); return; }
  if (canPaint() && e.detail === 0) { keepPaint(profile()); profile().paint[el.dataset.id] = brush; persist(); render(); } // billentyűzetről
  if (view === 'keys') { capturing = null; selected = Number(el.dataset.id); render(); }
});

/* Kiosztás */
const actionKind = (a) => (!a ? 'factory' : a.type === 'raw' ? 'media' : a.type);
/* Játékok */
const LINKED = {
  cs2: { name: 'Counter-Strike 2', text: 'A felső sor az életerőd, a számsor a tárad. Lövésre lövedék fut végig, ölésre robbanás jön, a bomba egyre gyorsabban villog, a vakítótól minden kifehéredik.', after: 'Ha fut a CS2, indítsd újra.' },
  wrc: { name: 'EA SPORTS WRC', text: 'A felső sor a fordulatszám, és villog, amikor váltani kell. A számsor a fokozatot mutatja (Thock Compacton a számsor a fordulat, fokozat nincs), a W a gázt, az S a féket, a szóköz a kéziféket. Az út csíkjai a sebességgel futnak.', after: 'Ha fut a WRC, indítsd újra.' },
  wot: { name: 'World of Tanks', text: 'Mod nélkül, a játék hangjából dolgozik: nagy dörrenésre a billentyűzeten álló tank lő, kisebbre távolabb csapódik be valami, a lánctalp a motorhangra gördül. A számsor a hangsávokat, a felső sor a hangerőt mutatja.', after: 'A fények maguktól indulnak a játékkal.', note: 'A játékba semmi nem kerül, és a játékból sem olvas semmit. Ezért az életerőt és a töltést nem tudja mutatni.' },
};
async function setGame(game, on) {
  if (game !== 'wot') await desktop.gameSetup(game, on);
  state.games[game] = on; delete linkError[game]; persist(); await sendGames();
  if (game === 'wot' && !on) { link.reset(); if (source && !currentNeed()) stopSource(); }
  toast(on ? `Bekapcsolva. ${LINKED[game].after}` : 'Kikapcsolva.');
  render();
}
async function sendGames() { if (desktop?.games) setSafe(await desktop.games(state.games)); }
function setSafe(name) {
  if (name === safe) return;
  const before = safe; safe = name;
  if (safe && source?.kind === 'screen') stopSource();
  if (!safe) resumed = '';
  if (safe && safe !== 'mindig') toast(`Védett mód: ${safe} fut.`); else if (before && !safe) toast('A védett mód véget ért.');
  render();
}
function gamesPanel() {
  const g = state.games, exe = h('input', { type: 'text', 'aria-label': 'Játék programneve', placeholder: 'például jatek.exe', value: exeDraft, oninput: (e) => { exeDraft = e.target.value; }, style: 'width:200px' });
  const add = () => { let n = exe.value.trim().toLowerCase(); if (!n) return; if (!n.endsWith('.exe')) n += '.exe'; if (/[\\/:*?"<>|]/.test(n)) { toast('Csak a program nevét írd be, útvonal nélkül.', true); return; } exeDraft = ''; g.apps = [...new Set([...g.apps, n])]; persist(); sendGames().catch(fail); render(); };
  const card = (id) => h('div', { class: 'card stack' }, h('h2', {}, LINKED[id].name), h('p', { class: 'soft' }, LINKED[id].text), LINKED[id].note && h('p', { class: 'soft' }, LINKED[id].note),
    h('div', { class: 'row' }, native() && h('button', { class: `cap${g[id] ? '' : ' strong'}`, 'aria-label': `${LINKED[id].name} ${g[id] ? 'kikapcsolása' : 'bekapcsolása'}`, onclick: guard(() => setGame(id, !g[id])) }, g[id] ? 'Kikapcsolás' : 'Bekapcsolás'),
      h('button', { class: 'cap', 'aria-label': `${LINKED[id].name} bemutató`, onclick: () => { link.reset(); demo = demo?.game === id ? null : { game: id, from: performance.now() }; } }, 'Bemutató')),
    native() && h('p', { class: linkError[id] ? 'error' : 'soft' }, linkError[id] ?? (g[id] ? (link.game === id && link.active(performance.now() / 1000) && !demo ? (id === 'wot' ? (source?.an ? 'Hallom a játékot.' : 'Fut a játék, de még nem hallom.') : 'Érkezik az adat a játékból.') : 'Várom a játékot.') : 'Ki van kapcsolva.')));
  return [!native() && h('p', {}, 'A játékhoz kötött fények a telepített Windows-programban működnek. A bemutató itt is megy.'),
    h('div', { class: 'cols even' }, card('wot'), h('div', { class: 'stack' }, card('cs2'), card('wrc'))),
    h('div', { class: 'below card stack' }, h('h2', {}, 'Védett mód'),
      h('p', {}, safe ? (safe === 'mindig' ? 'Folyamatosan be van kapcsolva.' : `Most be van kapcsolva, mert fut: ${safe}`) : 'Most ki van kapcsolva, mert nem fut védett játék.'),
      h('p', { class: 'soft' }, 'Csalásvédelemmel futó játék mellett az Arclight nem figyeli a billentyűket és az egeret, nem ír be szöveget, és nem nézi a képernyőt. A fények, a zene és a játék saját adatai tovább működnek. A leütésre és kattintásra induló fények ilyenkor szünetelnek.'),
      h('p', { class: 'soft' }, 'A billentyűzetbe feltöltött makrókat a billentyűzet maga futtatja, ezeket a védett mód nem kapcsolja ki. Online játékban ne használd őket.'),
      native() && h('div', { class: 'row' }, 'Mikor legyen bekapcsolva', select(g.safe, [['auto', 'Magától, védett játéknál'], ['always', 'Mindig']], (v) => { g.safe = v; persist(); sendGames().catch(fail); }, { 'aria-label': 'Védett mód' })),
      native() && h('div', { class: 'row' }, 'További játék', exe, h('button', { class: 'cap', onclick: add }, 'Hozzáadás')),
      g.apps.length > 0 && h('div', { class: 'row' }, g.apps.map((a) => h('button', { class: 'quiet', 'aria-label': `${a} törlése a védett játékok közül`, onclick: () => { g.apps = g.apps.filter((x) => x !== a); persist(); sendGames().catch(fail); render(); } }, `${a} törlése`))))];
}
function keysPanel() {
  const p = profile(), count = Object.keys(p.keymap).length, dirtyKeys = isDirty();
  const foot = h('div', { class: 'pending' },
    h('button', { class: 'cap strong', onclick: () => uploadKeys() }, 'Feltöltés a billentyűzetre'),
    h('button', { class: 'cap', disabled: !count, onclick: async () => { if (await ask({ title: 'Minden billentyű gyári legyen?', text: 'A profil összes átállított billentyűje visszaáll. A makrók megmaradnak.', ok: 'Visszaállítás' })) { p.keymap = {}; keysChanged(); } } }, 'Minden gyári'),
    h('span', {}, count ? `${count} átállított billentyű${dirtyKeys ? ', még nincs feltöltve' : ''}` : dirtyKeys ? 'A gyári kiosztás még nincs feltöltve' : 'Minden billentyű gyári'));
  if (selected === null) return [h('p', { class: 'soft' }, 'Még nincs kiválasztva billentyű.'), foot];
  if (selected === 110) return [h('h2', {}, 'Fn'), h('p', { class: 'soft' }, 'Az Fn billentyű nem állítható át: a fény- és médiakombinációk nélküle nem működnének.'), foot];
  const a = p.keymap[selected], kind = actionKind(a);
  const id0 = selected, put = (action) => { const old = p.keymap[id0]; if (typeof action === 'function') action = action(old); if (action) p.keymap[id0] = action; else delete p.keymap[id0];
    if (!refreshSlots() && action?.type === 'smart' && state.slots[id0] === undefined) { if (old) p.keymap[id0] = old; else delete p.keymap[id0]; } persist(); render(); };
  const kinds = [['factory', 'Gyári', () => null], ['key', 'Billentyű vagy kombináció', () => ({ type: 'key', usage: codeUsage(FACTORY_CODES[selected]) ?? 0x04, mods: 0 })], ['media', 'Média és rendszer', () => ({ type: 'raw', code: MEDIA[0][2] })],
    ['macro', 'Makró', () => (p.macros[0] ? { type: 'macro', macro: p.macros[0].id, mode: 'once', count: 2 } : undefined)], ['smart', 'Okos billentyű', () => (desktop ? { type: 'smart', do: 'open', value: '', trusted: true } : null)], ['off', 'Kikapcsolva', () => ({ type: 'off' })]];
  const name = $('plate').querySelector(`[data-id="${selected}"]`)?.dataset.name ?? factoryName(selected);
  return [
    h('h2', {}, `${name} billentyű`.replace(/^(Teker.*) billentyű$/, '$1')), h('p', { class: 'soft' }, a ? `Most: ${describeAction(a, p.macros, state.legend)}` : 'Gyári feladatát végzi.'),
    h('div', { class: 'cols' },
      h('div', { class: 'choices' }, kinds.map(([id, label, make]) => h('button', { class: 'cap', pressed: kind === id, onclick: () => {
        if (id === kind) return;
        if (id === 'smart' && !desktop) { toast('Az okos billentyűk a telepített Windows-programban működnek.', true); return; }
        const next = make();
        if (next === undefined) { toast('Előbb készíts egy makrót a Makrók fülön.', true); return; }
        put(next);
      } }, label))),
      h('div', { class: 'stack' }, kind === 'key' && keyEditor(a, put), kind === 'media' && select(a.code.join(), MEDIA.map((m) => [m[2].join(), m[0]]), (v) => put({ type: 'raw', code: v.split(',').map(Number) }), { 'aria-label': 'Funkció' }), kind === 'macro' && macroAssign(a, p, put), kind === 'smart' && extras.smartEditor(a, put))),
    foot,
  ];
}
function keyEditor(a, put) {
  const capture = capturing ? [h('b', { 'data-capture': true }, 'Nyomd meg az új billentyűt…'), h('button', { class: 'cap', 'data-capture': true, onclick: () => { capturing = null; render(); } }, 'Mégse')]
    : h('button', { class: 'cap', 'data-capture': true, onclick: () => { captureKey((usage, mods) => put({ type: 'key', usage, mods })); render(); } }, 'Beállítás leütéssel');
  return [
    h('div', { class: 'row' }, capture, 'vagy', select(a.usage, usageList(state.legend).map((u) => [u.usage, u.name]), (v) => put((c) => ({ ...c, usage: Number(v) })), { 'aria-label': 'Billentyű' })),
    h('div', { class: 'row', role: 'group', 'aria-label': 'Együtt lenyomva' }, MODIFIERS.map(([bit, name]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!(a.mods & bit), onchange: (e) => put((c) => ({ ...c, mods: e.target.checked ? c.mods | bit : c.mods & ~bit })) }), name))),
    h('div', { class: 'row' }, SHORTCUTS.map(([name, mods, usage]) => {
      // A gyorsparancs a betűhöz tartozik, ezért magyar és német kiosztáson az Y és Z helyet cserél.
      const u = state.legend !== 'us' && usage === 0x1d ? 0x1c : usage;
      return h('button', { class: 'quiet', onclick: () => put({ type: 'key', usage: u, mods }) }, name);
    })),
  ];
}
function macroAssign(a, p, put) {
  return [
    select(a.macro, p.macros.map((m) => [m.id, m.name]), (v) => put((c) => ({ ...c, macro: v })), { 'aria-label': 'Makró', missing: 'Törölt makró, válassz másikat' }),
    h('div', { class: 'stack', role: 'radiogroup', 'aria-label': 'Lejátszás módja' }, MACRO_MODES.map(([id, name]) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'macro-mode', checked: a.mode === id, onchange: () => put((c) => ({ ...c, mode: id })) }), name))),
    a.mode === 'count' && h('label', { class: 'row' }, 'Ismétlések száma', h('input', { type: 'number', min: 1, max: 255, value: a.count, onchange: (e) => put((c) => ({ ...c, count: Math.max(1, Math.min(255, Number(e.target.value) || 1)) })) })),
  ];
}
function keysChanged() { refreshSlots(); persist(); render(); }
function refreshSlots(quiet) {
  const extra = Object.keys({ ...state.mouse.saved, ...state.mouse.smart }).map((i) => `m${i}`);
  try { state.slots = assignSlots(state.profiles, state.slots, state.signal, extra); return true; } catch (e) { state.slots = assignSlots(state.profiles, state.slots, state.signal, extra, true); if (quiet !== true) fail(e); return false; }
}
// A feltöltött állapot lenyomata: ebből tudja, hogy van-e mit feltölteni.
const signature = (p) => JSON.stringify([p.keymap, Object.values(p.keymap).some((a) => a.type === 'macro') ? p.macros : 0, Object.entries(p.keymap).filter(([, a]) => a.type === 'smart').map(([id]) => slotCode(state.slots[id] ?? 0, state.signal))]);
const isDirty = () => { const p = profile(), done = kb && state.uploaded[kb.device.productId]; return done ? done !== signature(p) : Object.keys(p.keymap).length > 0; };
let capturing = null;
function captureKey(done) {
  let altGr = false;
  capturing = (e) => {
    const usage = eventUsage(e);
    if (usage === null) return;
    if (e.code === 'AltRight' && e.type === 'keydown') altGr = true;
    if (altGr && e.code === 'ControlLeft') return; // a Windows az AltGr elé egy ál-Ctrl-t is küld
    const isMod = usage >= 0xe0;
    if (e.type === 'keydown' && isMod) return; // önálló módosítót a felengedés jelzi
    if (e.type === 'keyup' && !isMod) return;
    capturing = null;
    done(usage, isMod ? 0 : (e.ctrlKey && !e.getModifierState('AltGraph') ? 1 : 0) | (e.shiftKey ? 2 : 0) | (e.altKey && !e.getModifierState('AltGraph') ? 4 : 0) | (e.metaKey ? 8 : 0) | (e.getModifierState('AltGraph') ? 0x40 : 0));
  };
}
async function uploadKeys(quiet) {
  const p = profile(), overrides = new Map(), lost = [];
  for (const [id, action] of Object.entries(p.keymap)) {
    const pos = posOf.get(Number(id)), code = action.type === 'smart' ? (state.slots[id] === undefined ? null : slotCode(state.slots[id], state.signal)) : encodeAction(action, p.macros);
    if (Number(id) === 110) continue;
    if (kb && pos === undefined) { lost.push(factoryName(Number(id))); continue; }
    if (!code && action.type === 'smart') { toast(`Túl sok okos billentyűd van, ezért a(z) ${factoryName(Number(id))} nem kapott jelet. Ezzel a jelzéssel legfeljebb ${SLOT_COUNT[state.signal]} lehet.`, true); return; }
    if (!code) { toast(`A(z) ${factoryName(Number(id))} billentyűhöz rendelt művelet már nem létezik. Válassz neki másik feladatot.`, true); return; }
    overrides.set(pos, code);
  }
  const sent = signature(p); // amit most küld; ha közben átállítasz valamit, az még nincs feltöltve
  const usesMacro = Object.values(p.keymap).some((a) => a.type === 'macro');
  const ok = await withKeyboard(async () => {
    if (usesMacro) await kb.writeMacros(p.macros.map((m) => ({ ...m, events: releaseHeld(m.events) })));
    await kb.writeKeymap(overrides);
  }, lost.length ? `Feltöltve, de ezen a billentyűzeten nincs: ${lost.join(', ')}` : quiet === true ? null : 'A kiosztás a billentyűzetre mentve');
  if (ok && kb) { state.uploaded[kb.device.productId] = sent; persist(); render(); }
}

/* Makrók */
let recording = null;
// A régi makrót csak akkor cseréli le, ha tényleg felvettél valamit
function stopRecording() { if (recording) { if (recording.events.length) recording.macro.events = releaseHeld(recording.events); recording = null; persist(); } capturing = null; }
let textDraft = '';
function macrosPanel() {
  const p = profile();
  if (!p.macros.some((m) => m.id === macroId)) macroId = p.macros[0]?.id ?? null;
  const m = p.macros.find((x) => x.id === macroId);
  const add = async () => { const name = await ask({ title: 'Új makró', input: `Makró ${p.macros.length + 1}`, ok: 'Létrehozás' }); if (name) { const x = newMacro(name); p.macros.push(x); macroId = x.id; persist(); render(); } };
  const capacity = kb?.macroCapacity ?? 2048, used = macroBytes(p.macros);
  const list = h('div', { class: 'stack card' },
    p.macros.length ? h('div', { class: 'choices' }, p.macros.map((x) => h('button', { class: 'cap', pressed: x.id === macroId, onclick: () => { stopRecording(); macroId = x.id; render(); } }, x.name))) : h('p', { class: 'soft' }, 'Vegyél fel egy billentyűsorozatot, vagy írj be egy szöveget, és egyetlen gombbal lejátszhatod.'),
    h('button', { class: p.macros.length ? 'cap' : 'cap strong', onclick: add }, 'Új makró'),
    h('div', { class: 'meter' }, h('meter', { min: 0, max: capacity, value: used, 'aria-label': 'Makrómemória' }), h('p', { class: used > capacity ? 'error' : 'soft' }, `${used} / ${capacity} bájt a makrómemóriából`)));
  if (!m) return [h('div', { class: 'cols' }, list)];
  const change = () => { persist(); render(); };
  const text = h('textarea', { rows: 2, maxlength: 400, 'aria-label': 'Beírandó szöveg', placeholder: 'Például: Üdvözlettel, Anna', value: textDraft, oninput: (e) => { textDraft = e.target.value; } }), shownEvents = recording?.macro === m ? recording.events : m.events;
  const editor = h('div', { class: 'stack card' },
    h('div', { class: 'row' }, h('h2', {}, m.name),
      h('button', { class: 'quiet', onclick: async () => { const n = await ask({ title: 'Makró átnevezése', input: m.name, ok: 'Átnevezés' }); if (n) { m.name = n; change(); } } }, 'Átnevezés'),
      h('button', { class: 'quiet', onclick: async () => {
        const used = Object.values(p.keymap).some((a) => a.macro === m.id);
        if (await ask({ title: `Törlöd ezt: ${m.name}?`, text: used ? 'A hozzá rendelt billentyűk visszaállnak gyárira.' : undefined, ok: 'Törlés' })) {
          p.macros = p.macros.filter((x) => x !== m);
          for (const [id, a] of Object.entries(p.keymap)) if (a.macro === m.id) delete p.keymap[id];
          change();
        }
      } }, 'Törlés')),
    h('div', { class: 'row' }, h('button', { class: recording ? 'cap strong' : 'cap', onclick: () => { if (recording) { stopRecording(); change(); } else { recording = { macro: m, events: [], last: null, held: new Set(), esc: [] }; render(); document.activeElement?.blur(); } } }, recording ? 'Felvétel leállítása' : m.events.length ? 'Újrafelvétel' : 'Felvétel indítása'),
      recording && h('span', {}, 'Gépelj, minden leütést és szünetet rögzítek. Leállítás: a gombbal, vagy az Esc kétszeri gyors megnyomásával.')),
    !recording && h('div', { class: 'stack wide' }, text, h('button', { class: 'cap', onclick: () => {
      const { events, missing } = textToEvents(text.value, state.legend);
      if (!events.length) { toast('Írj be egy szöveget.', true); return; }
      m.events.push(...events); textDraft = ''; change();
      if (missing.length) toast(`Ezeket nem lehet beírni ezzel a kiosztással: ${missing.join(' ')}`, true);
    } }, 'Szöveg hozzáfűzése'), h('p', { class: 'soft' }, `A Windowsban beállított kiosztásnak ezzel kell egyeznie: ${LEGENDS[state.legend].name}. A Beállításokban módosíthatod.`)),
    shownEvents.length > 0 && h('div', { class: 'events-wrap' }, h('table', { class: 'events' }, h('thead', {}, h('tr', {}, ['Billentyű', 'Esemény', 'Szünet utána (ms)', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, shownEvents.map((e, i) => h('tr', {}, h('td', {}, usageName(e.usage, state.legend)), h('td', {}, e.down ? 'lenyomás' : 'felengedés'),
        h('td', {}, h('input', { type: 'number', min: 0, max: 65535, value: e.delay, 'aria-label': 'Szünet', onchange: (ev) => { e.delay = Math.max(0, Math.min(65535, Number(ev.target.value) || 0)); persist(); } })),
        h('td', {}, h('button', { class: 'quiet', 'aria-label': `${i + 1}. esemény törlése`, onclick: () => { shownEvents.splice(i, 1); change(); } }, 'Törlés'))))))),
    m.events.length > 1 && !recording && h('div', { class: 'row' }, 'Minden szünet legyen', [5, 15, 30, 60].map((ms) => h('button', { class: 'quiet', onclick: () => { m.events.forEach((e) => { e.delay = ms; }); change(); } }, `${ms} ms`))));
  return [h('div', { class: 'cols' }, list, editor)];
}

/* Beállítások */
function settingsPanel() {
  const c = kb?.config, m = currentModel();
  const setting = (title, text, control) => h('div', { class: 'setting' }, h('span', {}, title), h('p', { class: 'soft' }, text), control);
  const toggle = (offset, label) => h('input', { type: 'checkbox', 'aria-label': label, checked: !!c?.[offset], disabled: !c, onchange: async (e) => { await withKeyboard(() => kb.patchConfig([[offset, [e.target.checked ? 1 : 0]]]), 'Mentve'); render(); } });
  const pick = (offset, options, label) => select(c?.[offset] ?? 0, options, async (v) => { await withKeyboard(() => kb.patchConfig([[offset, [Number(v)]]]), 'Mentve'); render(); }, { disabled: !c, 'aria-label': label });
  const prefBox = (k, label) => h('input', { type: 'checkbox', 'aria-label': label, checked: !!prefs?.[k], onchange: guard(async (e) => { prefs = await desktop.prefs({ [k]: e.target.checked }); render(); }) });
  const setModel = (next) => { if (!MODELS[next.model][next.layout]) next.layout = 'ansi'; if (kb) state.models[kb.device.productId] = next; else state.demo = next; persist(); buildBoard(); render(); setStatus(); };
  return [
    !kb && h('p', { class: 'soft' }, 'A billentyűzet saját beállításai csatlakozás után módosíthatók.'),
    h('div', { class: 'cols' },
      h('div', { class: 'card' }, h('h2', {}, 'Billentyűzet'),
        setting('Windows billentyű zárolása', 'Játék közben nem dob ki a Start menü.', toggle(CFG.WIN_LOCK, 'Windows billentyű zárolása')),
        setting('WASD és nyilak cseréje', 'A két csoport helyet cserél.', toggle(CFG.WASD_SWAP, 'WASD és nyilak cseréje')),
        setting('Korlátlan egyidejű leütés', 'Akárhány billentyű egyszerre lenyomható (NKRO).', toggle(CFG.NKEY, 'Korlátlan egyidejű leütés')),
        setting('Lekérdezési gyakoriság', 'Milyen sűrűn jelent a billentyűzet a gépnek.', pick(CFG.POLLING, [[0, '1000 Hz'], [1, '500 Hz'], [2, '250 Hz'], [3, '125 Hz']], 'Lekérdezési gyakoriság')),
        setting('Oldalsó fénycsík', 'Kísérleti: a gyári program ezt nem kínálja, és nem minden modellen van.', pick(CFG.EDGE_MODE, [[0, 'Kimerevítve'], [1, 'Hullám'], [2, 'Színkör'], [3, 'Lélegzés'], [4, 'Állandó'], [5, 'Kikapcsolva']], 'Oldalsó fénycsík')),
        setting('Induló fény visszaállítása', 'Azt a fényt és beállítást tölti vissza, amely az első csatlakozáskor a billentyűzeten volt.', h('button', { class: 'cap', disabled: !kb || state.backups[kb.device.productId]?.profile !== kb.profile, onclick: async () => {
          await withKeyboard(async () => { const first = state.backups[kb.device.productId]; await kb.refreshConfig(); if (first.profile !== kb.profile) throw new Error('A billentyűzeten közben másik profilt választottál. Válts vissza rajta, és próbáld újra.'); await kb.patchConfig([[0, first.config]]); }, 'Visszaállítva');
          if (kb) { profile().light = 'hw'; adoptConfig(); persist(); }
          render();
        } }, 'Visszaállítás'))),
      h('div', { class: 'card' }, h('h2', {}, 'Program'),
        setting('Modell', kb ? 'A csatlakoztatott billentyűzethez tartozik.' : 'Ezt a modellt rajzolja ki próbamódban.', select(m.model, Object.entries(MODELS).map(([id, x]) => [id, x.name]), (v) => setModel({ ...m, model: v }), { 'aria-label': 'Modell' })),
        setting('Enter formája', 'Ezen múlik, hány billentyű van az Enter és a bal Shift mellett.', select(m.layout, [['ansi', 'Lapos (US)'], ['iso', 'Magas (európai)']].filter(([l]) => MODELS[m.model][l]), (v) => setModel({ ...m, layout: v }), { 'aria-label': 'Enter formája' })),
        setting('Feliratok nyelve', 'A rajz feliratai, és a szövegből készülő makrók kiosztása.', select(state.legend, Object.entries(LEGENDS).map(([id, x]) => [id, x.name]), (v) => { state.legend = v; persist(); render(); }, { 'aria-label': 'Feliratok nyelve' })),
        desktop && setting('Indítás a Windowszal', 'Bejelentkezéskor a háttérben indul, csak a tálcaikon látszik.', prefBox('autostart', 'Indítás a Windowszal')),
        desktop && setting('Futás a háttérben', 'Az ablak bezárása után is működnek az élő fények és az okos billentyűk. Kilépni a tálcaikon menüjéből lehet.', prefBox('keepRunning', 'Futás a háttérben')),
        desktop?.osd && setting('Kijelzés a képernyőn', 'DPI-, profil- és fényváltáskor, fejhallgató és kontroller csatlakozásakor. Teljes képernyős játék fölött is megjelenik. Ha egy játékból mégis kidobna, visszahozza, és abban többet nem próbálja.', h('div', { class: 'row' },
          state.osd.on && select(state.osd.place, [['bottom', 'Lent középen'], ['bottom-left', 'Bal lent'], ['bottom-right', 'Jobb lent'], ['top', 'Fent középen'], ['top-left', 'Bal fent'], ['top-right', 'Jobb fent']], (v) => { state.osd.place = v; persist(); osd('light', 'Itt jelenik meg', { test: true }); }, { 'aria-label': 'Kijelzés helye' }),
          h('input', { type: 'checkbox', 'aria-label': 'Kijelzés a képernyőn', checked: state.osd.on, onchange: (e) => { state.osd.on = e.target.checked; persist(); render(); osd('light', 'Kijelzés bekapcsolva', { test: true }); } }))),
        desktop?.osd && state.osd.on && setting('Kijelzés védett játékban is', 'Csalásvédelemmel futó játékokban (például CS2, WRC) alapból nincs felirat. Bekapcsolva egy sima, külön ablak jelenik meg pár pillanatra, a játékba semmi nem épül be. Kitiltásról nem tudok ilyen ablak miatt, de garanciát egyik csalásvédelem sem ad rá.', h('input', { type: 'checkbox', 'aria-label': 'Kijelzés védett játékban is', checked: state.osd.games, onchange: (e) => { state.osd.games = e.target.checked; persist(); render(); } })),
        desktop?.osd && state.osd.on && setting('Ha valahol nem látszik', `${osdWhy ? `${osdWhy} ` : ''}Állítsd a játék képernyőmódját keret nélkülire (Borderless). A kizárólagos teljes képernyő fölé Windowson csak a játékba beépülve lehetne írni, azt pedig büntetik. A DPI-t a billentyűzet számsora ilyenkor is mutatja.`, h('button', { class: 'cap', onclick: () => { toast('5 másodperc múlva megjelenik. Válts át addig a játékra.'); setTimeout(() => osd('dpi', 'Itt jelenik meg', { test: true }), 5000); } }, 'Próba')),
        desktop && setting('Okos billentyűk jelzése', 'Ha egy okos billentyű nem reagál, válts a másikra, és töltsd fel újra a kiosztást.', select(state.signal, [['f13', 'F13 és társai'], ['combo', 'Ctrl+Alt+Shift+F1 és társai']], (v) => { const old = state.signal, kept = state.slots; state.signal = v; if (!refreshSlots()) { state.signal = old; state.slots = kept; } else if (Object.keys(state.mouse.saved).length) toast('Az egér okos gombjai is új jelet kaptak: az Egér oldalon nyomd meg a Mentés az egérre gombot.'); persist(); render(); }, { 'aria-label': 'Okos billentyűk jelzése' })),
        setting('Profil mentése fájlba', 'Fények, kiosztás és makrók együtt.', h('button', { class: 'cap', onclick: () => download(`arclight-${profile().name.replace(/[^\p{L}\p{N}]+/gu, '-')}.json`, JSON.stringify(profile(), null, 2)) }, 'Exportálás')),
        setting('Profil betöltése fájlból', 'Új profilként kerül a listába.', h('button', { class: 'cap', onclick: () => { const f = h('input', { type: 'file', accept: '.json,application/json', onchange: guard(async () => {
          let raw; try { raw = JSON.parse(await f.files[0].text()); } catch { throw new Error('Ez a fájl nem olvasható profil.'); }
          if (!isProfile(raw)) throw new Error('Ez a fájl nem Arclight-profil.');
          const p = cleanProfile(raw); state.profiles.push(p); let lost = 0;
          if (!refreshSlots(true)) for (const [id, a] of Object.entries(p.keymap)) if (a.type === 'smart' && state.slots[id] === undefined) { delete p.keymap[id]; lost++; }
          refreshSlots(true); switchProfile(p.id); if (lost) toast(`${p.name} betöltve, de ${lost} okos billentyűje nem fért el (legfeljebb ${SLOT_COUNT[state.signal]} lehet), ezek gyáriak maradtak.`, true); else toast(`${p.name} betöltve`);
        }) }); f.click(); } }, 'Importálás')),
        setting('Vészleállítás', desktop ? `Gyári állapotba teszi az egeret és a billentyűzetet, majd kilép. ${prefs?.panicKey === false ? `A ${PANIC_KEYS} billentyűket most egy másik program foglalja, ezért csak innen, a tálcaikonról vagy a Start menüből indítható.` : `Bármikor, billentyűzetről is: ${PANIC_KEYS}`}` : 'Gyári állapotba teszi az egeret és a billentyűzetet.', h('button', { class: 'cap', onclick: async () => { if (await ask({ title: 'Visszaállítod a gyári állapotot?', text: 'Az egér gombjai, DPI-je, a billentyűzet kiosztása és fénye is gyári lesz. A profiljaid a programban megmaradnak.', ok: 'Visszaállítás' })) panic(); } }, 'Visszaállítás')),
        setting('Hibakeresési adatok', 'Ha valami nem működik, másold ki és küldd el Claude-nak. Leütést nem tartalmaz.', h('button', { class: 'cap', disabled: !kb, onclick: guard(async () => { await navigator.clipboard.writeText(diagnostics()); toast('Vágólapra másolva'); }) }, 'Másolás')))),
    releasesCard(),
  ];
}
/* Kiadások követése */
let releases = null, releaseError = ''; const openNotes = new Map();
const latest = () => releases?.find((x) => x.ready && newer(x.version, VERSION));
const openPage = (url) => (desktop ? desktop.open(url).catch(fail) : window.open(url, '_blank', 'noopener'));
async function loadReleases(quiet) {
  try { releases = await fetchReleases(); releaseError = ''; } catch (e) { releaseError = navigator.onLine === false ? 'Nincs internetkapcsolat.' : /^[AN] /.test(e.message) ? e.message : 'A kiadások listája most nem érhető el.'; }
  const fresh = latest(), badge = $('update');
  badge.hidden = !fresh;
  if (fresh) badge.textContent = `Megjelent a ${fresh.version}`;
  if (view === 'settings' && !(quiet && document.activeElement?.matches('input, select, textarea'))) render();
}
$('update').onclick = () => { stopRecording(); extras.endGame(); view = 'settings'; render(); document.querySelector('.releases')?.scrollIntoView({ block: 'center' }); };
const openUpdate = $('update').onclick;
$('update').onclick = () => (desktop?.update ? updateDialog() : openUpdate());
// Frissítés egy gombbal: letölti, ellenőrzi, telepíti, és újraindul. A profilok megmaradnak.
function updateDialog() {
  const x = latest(), dlg = $('dialog'); if (!x || dlg.open) return;
  stopRecording();
  const bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Letöltés', hidden: true }), note = h('p', { class: 'soft' }, 'A program letölti, ellenőrzi és telepíti, majd újraindul. A profiljaid megmaradnak.'), later = h('button', { class: 'cap', type: 'button', onclick: () => dlg.close() }, 'Később');
  const go = h('button', { class: 'cap strong', type: 'button', onclick: async () => {
    go.disabled = later.disabled = updateBusy = true; bar.hidden = false; note.className = 'soft'; note.textContent = 'Letöltés…';
    updating = ({ done, total, stage }) => { if (total) bar.style.setProperty('--p', `${(done / total) * 100}%`); note.textContent = stage === 'install' ? 'Telepítés, mindjárt újraindul…' : `Letöltés: ${Math.round(done / 1048576)} / ${Math.round(total / 1048576)} MB`; };
    try { await desktop.update(); } catch (e) { note.className = 'error'; note.textContent = clean(e); bar.hidden = true; go.disabled = later.disabled = updateBusy = false; go.textContent = 'Újra'; }
  } }, 'Frissítés és újraindítás');
  dlg.replaceChildren(h('form', { method: 'dialog' }, h('h2', {}, `Arclight ${x.version}`), h('ul', { tabindex: 0 }, x.notes.map((n) => h('li', {}, n))), note, bar, h('div', { class: 'row' }, go, later)));
  dlg.onclose = () => { if (updateBusy) dlg.showModal(); /* letöltés közben nem tűnhet el */ }; dlg.oncancel = (e) => { if (go.disabled) e.preventDefault(); }; dlg.showModal(); go.focus();
}
let updating = null, updateBusy = false;
function releasesCard() {
  return h('div', { class: 'card releases' }, h('h2', {}, 'Változatok'),
    h('p', {}, `Ez a ${VERSION} változat.`, releases && (latest() ? ` A legújabb a ${latest().version}.` : ' Nincs ennél újabb.')),
    h('div', { class: 'row' }, latest() && desktop?.update && h('button', { class: 'cap strong', onclick: updateDialog }, `Frissítés erre: ${latest().version}`), h('button', { class: 'cap', onclick: () => loadReleases() }, 'Keresés most'), h('button', { class: 'cap', onclick: () => openPage(RELEASES_URL) }, 'Megnyitás a GitHubon'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.updates, onchange: (e) => { state.updates = e.target.checked; persist(); } }), 'Nézze meg magától, van-e újabb')),
    h('p', { class: 'soft' }, 'Csak szól, ha van új. Letölteni és telepíteni mindig te indítod.'),
    releaseError && h('p', { class: 'error' }, releaseError),
    releases?.map((x) => h('details', { open: openNotes.get(x.version) ?? x === releases[0], ontoggle: (e) => openNotes.set(x.version, e.target.open) }, h('summary', { 'aria-label': `${x.version} változásai` }, h('b', {}, x.version), h('span', { class: 'soft' }, x.date), x.version === VERSION && h('span', {}, 'ez fut most'), newer(x.version, VERSION) && h('span', { class: 'new' }, 'új')),
      h('ul', {}, x.notes.map((n) => h('li', {}, n))), h('button', { class: 'quiet', onclick: () => openPage(x.url) }, `A ${x.version} oldala`))));
}
const hexDump = (a) => [...a].map((v) => v.toString(16).padStart(2, '0')).join('');
const diagnostics = () => JSON.stringify({ valtozat: VERSION, pid: kb.device.productId.toString(16), nev: kb.device.productName, caps: hexDump(kb.caps), profil: kb.profile, konfig: hexDump(kb.config), kiosztas: hexDump(kb.factoryMap), ledek: hexDump(kb.ledMap), helyek: posOf.size, billentyuk: keys.length }, null, 1);

/* ---------- Profilok és billentyűleütések ---------- */
// Felirat a képernyőn, amikor nem a program ablakában vagy
const lamp = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--lamp').match(/[\d.]+/g); const raw = document.documentElement.style.getPropertyValue('--lamp').trim(); return /^#[0-9a-f]{6}$/i.test(raw) ? raw : c?.length >= 3 ? rgbToHex(c.slice(0, 3).map(Number)) : '#9fd8ff'; };
const osd = (icon, title, more = {}) => { if (state.osd.on && desktop?.osd) desktop.osd({ icon, title, tone: lamp(), place: state.osd.place, games: state.osd.games, ...more }).then(async () => { const why = await desktop.osdWhy?.(); if (why && why !== osdWhy) { osdWhy = why; if (view === 'settings') render(); } }).catch(() => {}); };
let osdWhy = '';
function switchProfile(id, auto = false) {
  if (id !== state.current) osd('profile', state.profiles.find((p) => p.id === id)?.name ?? '', { text: auto ? 'Profil, magától' : 'Profil' });
  stopRecording(); stopSource(); extras.stopScene();
  if (!auto) state.returnTo = null;
  state.current = id; selected = null;
  persist(); render(); hwChanged();
}
$('profile').onchange = (e) => switchProfile(e.target.value);
$('profile-new').onclick = async () => {
  const from = profile(), name = await ask({ title: 'Új profil', text: 'A mostani profil másolataként indul.', input: 'Új profil', ok: 'Létrehozás' });
  if (name) { const p = { ...structuredClone(from), id: newProfile('').id, name }; state.profiles.push(p); switchProfile(p.id); }
};
$('profile-rename').onclick = async () => { const p = profile(), n = await ask({ title: 'Profil átnevezése', input: p.name, ok: 'Átnevezés' }); if (n) { p.name = n; persist(); render(); } };
$('profile-delete').onclick = async () => {
  const gone = profile(); // közben az automatika is válthat profilt
  if (!await ask({ title: `Törlöd ezt: ${gone.name}?`, text: 'A profil fényei, kiosztása és makrói elvesznek. Ha később kellhet, előbb exportáld.', ok: 'Törlés' })) return;
  state.profiles = state.profiles.filter((p) => p !== gone);
  if (state.returnTo === gone.id) state.returnTo = null;
  state.auto.rules = state.auto.rules.filter((r) => state.profiles.some((p) => p.id === r.profile));
  refreshSlots();
  if (state.current === gone.id) switchProfile(state.profiles[0].id); else { persist(); render(); }
};
function onKey(e) {
  if (document.querySelector('dialog[open]')) { if (updateBusy && e.key === 'Escape') e.preventDefault(); return; }
  if (capturing) { e.preventDefault(); capturing(e); return; }
  if (recording) {
    e.preventDefault();
    const usage = eventUsage(e), down = e.type === 'keydown', r = recording;
    if (usage === null || (down && r.held.has(usage)) || (!down && !r.held.has(usage))) return;
    if (down) r.held.add(usage); else r.held.delete(usage);
    const now = performance.now(), ev = r.events;
    if (down && e.key === 'Escape') {
      if (r.esc.length && now - r.esc[0] < 500) { ev.length = r.esc[1]; r.held.clear(); stopRecording(); persist(); render(); return; } // a két Esc nem kerül a makróba
      r.esc = [now, ev.length];
    }
    if (ev.length) ev.at(-1).delay = Math.min(65535, Math.round(now - r.last));
    r.last = now;
    ev.push({ down, usage, delay: 10 });
    render();
    return;
  }
  const u = eventUsage(e);
  if (extras.game) {
    if (e.key === 'Escape') { extras.endGame(); render(); return; }
    if (document.activeElement?.matches('input, textarea, select')) return;
    e.preventDefault();
    if (e.type === 'keydown' && !e.repeat) { const k = keyFor(u); if (k) extras.game.press(k.id, performance.now()); }
  }
  if (!native()) system.caps = e.getModifierState('CapsLock');
  if (!watching.keys && u !== null && !e.repeat) { if (e.type === 'keydown') keyDown(u); else keyUp(u); }
}
const keyFor = (usage) => keys.find((x) => codeUsage(FACTORY_CODES[x.id]) === usage);
// Leütés hatása a fényekre, a hangra és a statisztikára. Telepítve minden programból ide fut be.
function keyDown(usage) {
  const k = keyFor(usage);
  if (state.stats.on) extras.countKey(usage);
  extras.keySound(usage, k?.x ?? 0.5);
  if (!k) return;
  const at = performance.now() / 1000;
  input.hits = [...input.hits.slice(-11), { id: k.id, x: k.x, v: k.v, at, tone: Math.random() }];
  input.last.set(k.id, at);
  for (const o of keys) { const d = Math.hypot(o.x - k.x, o.v - k.v); if (d < 0.09) input.heat.set(o.id, Math.min(1, (input.heat.get(o.id) ?? 0) + 0.22 * (1 - d / 0.09))); }
}
function keyUp(usage) { extras.keySound(usage, keyFor(usage)?.x ?? 0.5, true); }
addEventListener('keydown', onKey, true);
addEventListener('keyup', onKey, true);
addEventListener('blur', () => { if (recording?.held.size) { recording.events = releaseHeld(recording.events); recording.held.clear(); } if (capturing) { capturing = null; render(); } });

/* ---------- Telepített program ---------- */
let watching = {}, hotkeysKey = '', resumed = '';
let outputName = '', outputKey = null;
// Ha fejhallgatóra vagy másik kimenetre váltasz, a hangfigyelés átáll az újra.
async function checkOutput() {
  const outs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput'), main = outs.find((d) => d.deviceId === 'default') ?? outs[0];
  const key = main ? `${main.groupId}|${main.label}` : '', changed = outputKey !== null && key !== outputKey;
  outputKey = key; outputName = (main?.label ?? '').replace(/^(Default|Alapértelmezett) - /, '');
  if (changed && desktop && (!source || source.kind === 'system')) { stopSource(); resumed = ''; }
  if (changed) listSources().then(render);
}
navigator.mediaDevices?.addEventListener('devicechange', () => setTimeout(() => checkOutput().catch(() => {}), 500));
function syncDesktop() {
  if (!desktop || !prefs) return;
  const p = profile(), l = p.live, live = p.light === 'live', fx = LIVE_EFFECTS[l.effect];
  const next = {
    keys: native() && (state.sound.on || state.stats.on || (live && (!!fx?.reactive || l.second !== 'none'))),
    system: state.auto.sleep > 0 || (live && (l.caps || ['cpu', 'ram'].some((x) => [l.rowF, l.rowN].includes(x)))),
    click: native() && state.click.on,
    app: native() && (state.auto.rules.length > 0 || view === 'auto'),
  };
  if (JSON.stringify(next) !== JSON.stringify(watching)) { watching = next; desktop.watch(next); }
  desktop.tray({ profiles: state.profiles.map(({ id, name }) => ({ id, name })), current: state.current, dark });
  const list = Object.entries(p.keymap).filter(([id, a]) => a.type === 'smart' && state.slots[id] !== undefined).map(([id]) => id).concat(Object.keys(state.mouse.saved).map((i) => `m${i}`)).filter((id) => state.slots[id] !== undefined).map((id) => ({ id, keys: slotKeys(state.slots[id], state.signal) }));
  if (JSON.stringify(list) !== hotkeysKey) {
    hotkeysKey = JSON.stringify(list);
    desktop.hotkeys(list).then((failed) => { if (failed.length) toast(`Egy másik program már használja a jelét ennek: ${failed.map((id) => (id.startsWith('m') ? 'egérgomb' : factoryName(Number(id)))).join(', ')}. A Beállításokban válts jelzést.`, true); });
  }
  // A hang és a képernyő megosztása itt kérdés nélkül újraindulhat.
  const need = currentNeed(), want = need ? `${state.current}/${live && fx?.needs ? l.effect : 'eger'}/${need}` : '';
  if (!want) resumed = ''; else if (!source && resumed !== want) {
    resumed = want;
    if (need === 'audio' && (nativeAudio() || state.audioSource.startsWith('mic:'))) startAudio().catch(fail); else desktop.resume();
  }
}
function setDark(v) { if (v !== dark) osd(v ? 'dark' : 'light', v ? 'Fények lekapcsolva' : 'Fények felkapcsolva'); dark = v; render(); }
async function startDesktop() {
  prefs = await desktop.prefs();
  if (prefs.broken) toast('A Windows-funkciók nem töltődtek be, ezért a leütésfigyelés és a programkövetés nem működik. Telepítsd újra az Arclightot.', true);
  if (prefs.panicKey === false) toast(`A vészleállítás billentyűit (${PANIC_KEYS}) egy másik program foglalja.`, true);
  displays = await desktop.displays();
  if (displays.some((d) => d.id === state.display)) desktop.useDisplay(state.display); else state.display = null;
  desktop.onKeys(({ down, up }) => { down.forEach(keyDown); up.forEach(keyUp); });
  desktop.onSystem((s) => { system = s; });
  desktop.onClick?.(mouseClick);
  desktop.onSafe?.(setSafe);
  desktop.onPlaying?.((name) => { if (name) bluetooth.gameStarted(); });
  desktop.onGame?.(({ game, data, error, note }) => {
    if (note) { toast(note); return; }
    if (error) { linkError[game] = error; if (view === 'games') render(); return; }
    if (linkError[game]) { delete linkError[game]; if (view === 'games') render(); }
    if (demo) return;
    const was = link.game === game && link.active(performance.now() / 1000);
    link.update(game, data, performance.now() / 1000);
    if (was === link.active(performance.now() / 1000)) return;
    if (game === 'wot' && was && source && !currentNeed()) stopSource();
    if (view === 'games' || game === 'wot') render(); // a render indítja a hang figyelését is
  });
  await sendGames();
  desktop.onHotkey(guard((id) => extras.runSmart(id.startsWith('m') ? state.mouse.saved[id.slice(1)] : profile().keymap[id])));
  desktop.onTray((m) => { if (m.profile) switchProfile(m.profile); else setDark(m.dark); });
  desktop.onApp((name) => {
    if (name === 'arclight.exe') return;
    extras.sawApp(name);
    const rule = state.auto.rules.find((r) => r.app === name && state.profiles.some((p) => p.id === r.profile));
    const target = rule?.profile ?? state.returnTo;
    if (target && target !== state.current && state.profiles.some((p) => p.id === target)) {
      const back = state.returnTo ?? state.current;
      switchProfile(target, true);
      state.returnTo = rule && back !== target ? back : null; persist(); // mentve, hogy újraindítás után is visszataláljon
      if (state.auto.upload && kb && isDirty()) setTimeout(() => { if (isDirty()) uploadKeys(true); }, 600);
    } else if (!rule && state.returnTo) { state.returnTo = null; persist(); }
    if (view === 'auto' && !document.activeElement?.matches('input, select')) render();
  });
  desktop.onUpdate?.((x) => updating?.(x));
  desktop.onPanic?.(panic);
  const quit = async () => {
    commitTyped(); persist();
    for (let i = 0; busy && i < 80; i++) await new Promise((done) => setTimeout(done, 50)); // előbb befejezi a mentést
    busy = true;
    await mouse.quit(); persist();
    try { if (kb) { if (liveOn) await kb.endLive(); await kb.close(); } } catch { /* a billentyűzet magától is visszaáll */ }
    desktop.quitReady();
  };
  desktop.onQuit(quit);
  // Ha az ablakban mozog az egér, akkor biztosan látszik
  for (const n of ['pointermove', 'pointerdown']) addEventListener(n, (e) => { if (seen.hidden && (e.movementX || e.movementY || n === 'pointerdown')) { /* a böngésző álló egérnél is küld mozgást, ha átrendeződik az oldal */ seen.hidden = false; render(); } }, true);
  // Tálcára zárva nem rajzol fölöslegesen, és a billentyűzetes játék is visszaadja a fényeket
  desktop.onShown?.((on) => { seen.hidden = !on; if (on) { render(); return; } commitTyped(); if (extras.game) { extras.endGame(); render(); } });
  desktop.onAudio?.((packet) => { if (source?.kind === 'native') source.packet = packet; });
  addEventListener('arclight-resume', async () => {
    const need = currentNeed();
    if (!need || source) return;
    // A képernyő figyelése néha csak másodszorra indul el
    for (let i = 0; i < 2; i++) try { return void await (need === 'screen' ? startSource('screen') : startAudio()); } catch (e) { console.warn(e); await new Promise((done) => setTimeout(done, 700)); }
    fail(new Error(need === 'screen' ? 'Nem sikerült a képernyőt figyelni. Kattints a Képernyő megosztása gombra, vagy válassz másik képernyőt.' : 'Nem sikerült a gép hangját figyelni. Válassz másik hangforrást.'));
  });
  render();
  // Ami az indulás alatt érkezett (vészleállítás, kilépés), azt itt pótolja
  const late = await desktop.prefs(); seen.hidden = late.shown === false; // csak most, amikor a változásokat már halljuk: különben beragadhatna a rejtett állapot
  if (late.reset) setTimeout(panic, 1200); else if (late.quitting) quit();
}
// Vészleállítás: mindkét eszköz gyári állapotba kerül, aztán a program kilép
const PANIC_KEYS = 'Ctrl + Alt + Shift + K';
let panicking = false;
async function panic() {
  if (panicking) return;
  panicking = true; desktop?.panicStart?.();
  const problems = [];
  stopRecording(); extras.endGame(); stopSource();
  const rat = await mouse.emergency(); if (rat) problems.push(rat);
  try {
    if (!kb) { const d = await knownDevice(); if (d) await attach(d); }
    for (let i = 0; (busy || sending) && i < 160; i++) await new Promise((done) => setTimeout(done, 50));
    busy = true;
    if (kb) {
      const id = kb.device.productId, first = state.backups[id];
      await kb.endLive(); liveOn = false;
      await kb.writeKeymap(new Map());
      await kb.refreshConfig();
      if (first?.profile === kb.profile) await kb.patchConfig([[0, first.config]]);
      await kb.patchConfig([[CFG.WASD_SWAP, [0]], [CFG.WIN_LOCK, [0]]]);
      delete state.uploaded[id];
      await kb.close();
    }
  } catch (e) { problems.push(`Billentyűzet: ${e.message}`); }
  state.hwChanged = false; persist();
  const text = problems.length ? `Nem minden sikerült. ${problems.join(' ')} Húzd ki, és dugd vissza az eszközt.` : 'Az egér és a billentyűzet gyári beállításokkal működik.';
  try { new Notification('Arclight leállítva', { body: text }); } catch { /* értesítés nélkül is kilép */ }
  if (desktop) { await new Promise((done) => setTimeout(done, 400)); desktop.quitReady(); return; }
  kb = null; busy = false; panicking = false; buildBoard(); render(); setStatus(); toast(text, problems.length > 0);
}
// Az éppen látható fényfajta fényerejét lépteti; az új értéket százalékban adja vissza
function dim(step) {
  const p = profile();
  if (p.light === 'hw') { const old = Math.round(p.hw.brightness); p.hw.brightness = step < 0 ? Math.min(old, Math.max(1, old + step)) : Math.min(4, old + step); hwChanged(); return p.hw.brightness * 25; }
  const [o, k] = p.light === 'paint' ? [p, 'paintBright'] : [p.live, 'bright'];
  return (o[k] = step < 0 ? Math.min(o[k], Math.max(10, o[k] - 15)) : Math.min(200, o[k] + 15)); // sötétítés sosem világosít
}
const extras = createExtras({ dim, settleSource, headset: () => bluetooth.toggle(), toggleMic: () => toggleMic(), osd, state, persist, render, profile, switchProfile, stopSource, setDark, isDark: () => dark, native, ask, usageName: (u) => usageName(u, state.legend), hslHex: (...a) => rgbToHex(hsl(...a)) });
// Mikrofon: némán a hozzá rendelt billentyű pirosan világít. Csak akkor kérdezi le, ha van ilyen billentyű.
const micKeys = () => Object.entries(profile().keymap).filter(([, a]) => a.type === 'smart' && a.do === 'mic').map(([id]) => Number(id));
let muted = false; // mi némítottuk-e: ha közben másik mikrofon lesz az alapértelmezett, szólni kell, hogy az él
async function toggleMic() {
  if (!desktop?.mic) return;
  const now = await desktop.mic(0); mic = now === 2 ? 2 : await desktop.mic(now === 1 ? 2 : 1); muted = mic === 1;
  if (mic === 2) osd('micoff', 'Nincs mikrofon', { tone: '#ff5a4d' }); else osd(mic ? 'micoff' : 'mic', mic ? 'Mikrofon némítva' : 'Mikrofon él', { tone: mic ? '#ff5a4d' : '#45f5c0' });
}
setInterval(() => { if (native() && desktop.mic && micKeys().length) desktop.mic(0).then((v) => { mic = v; if (muted && v === 0) { muted = false; osd('mic', 'A mikrofon már nem néma', { tone: '#ffb020' }); toast('A mikrofonod már nem néma: másik mikrofon lett az alapértelmezett, vagy máshol visszakapcsolták.', true); } }).catch(() => {}); }, 2000);
function headsetStatus() { const s = bluetooth.status(), el = $('headset-status'); el.hidden = !s; el.className = 'status on'; el.title = s?.name ?? ''; el.textContent = s ? `${s.name.length > 18 ? `${s.name.slice(0, 17)}…` : s.name}${s.battery === null ? '' : ` ${s.battery}%`}` : ''; }
const bluetooth = createBluetooth({ state, persist, render, osd, ask, native, view: () => view, status: headsetStatus, changed: () => {}, toKeys: () => { view = 'keys'; render(); $('scroll').scrollTop = 0; }, pulse: (color) => { if (!dark) clicks = [...clicks.slice(-5), { kind: 'wave', at: performance.now() / 1000, tone: 0.5, color }]; } });
const skins = createSkins({ render, ask, fail, native, view: () => view });
const mouse = createMouse({ osd, state, persist, render, fail, input, profile, refreshSlots, ask, keyEditor, slotCode: (id) => (state.slots[id] === undefined ? null : slotCode(state.slots[id], state.signal)), smartEditor: extras.smartEditor, describe: (a) => describeAction(a, [], state.legend), hearing: () => !!source?.an, audioPicker });
$('mouse').onclick = () => { stopRecording(); extras.endGame(); view = 'mouse'; render(); };
navigator.getBattery?.().then((b) => { battery = b; }).catch(() => {});
clock.onmessage = tick;
listSources().then(render).catch(() => {});
checkOutput().then(() => source && render()).catch(() => {});
refreshSlots(); buildBoard(); render(); setStatus();
if (desktop) startDesktop().catch(fail);
if (navigator.hid) { autoAttach(); mouse.auto(); }
// Böngészőben két lap is nyitva lehet: a másikban mentett profilokat átveszi, nem írja felül
if (!desktop) addEventListener('storage', (e) => { if (e.key !== STORE_KEY || !e.newValue || recording) return; const take = () => { if (typing() || document.querySelector('dialog[open]')) { setTimeout(take, 500); return; } Object.assign(state, load()); buildBoard(); render(); setStatus(); }; take(); });
if (state.damaged) toast('A mentett beállítások egy része megsérült, azt kihagytam. A többi profilod megmaradt.', true);
setInterval(() => { if (state.updates && !document.hidden) loadReleases(true); }, 6 * 3600000);
if (state.updates) setTimeout(() => loadReleases(true), 2500);
