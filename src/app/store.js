// Profilok tárolása a böngészőben, importált fájlok ellenőrzése.
import { SMART } from '../extras/extras.js';
import { MODELS } from '../keyboard/models.js';
import { LIVE_EFFECTS } from '../lights/effects.js';
import { CLICK_EFFECTS } from '../lights/reactions.js';
import { OWN_EFFECTS } from '../mouse/lights.js';
import { SOUND_STYLES } from '../extras/sounds.js';

const KEY = 'kopogo';
const uid = () => Math.random().toString(36).slice(2, 10);

export const newProfile = (name) => ({
  id: uid(), name, light: 'hw',
  hw: { mode: 1, brightness: 4, speed: 2, direction: 0, random: true, color: '#2bb3ff' },
  paint: {}, paintBase: '#1b1430', paintBright: 100,
  live: { effect: 'aurora', stops: [...LIVE_EFFECTS.aurora.stops], speed: 1, scale: 1, angle: 20, bright: 100, code: 'szin(tavolsag(0.5, 0.5) * 2 - t * 0.3)', trusted: true,
    text: 'Szia!', second: 'none', topColor: '#ffffff', rowF: 'none', rowN: 'none', rowColor: '#ffffff', caps: false, paintOver: false },
  keymap: {}, macros: [],
  mouse: { light: 'sync', effect: 'spectrum', stops: ['#00e5a0', '#1677ff', '#b04dff'], zones: ['#ff2d55', '#7a4dff', '#00c8ff'], speed: 1, bright: 100, hw: { mode: 'cycle', color: '#2bb3ff', period: 5000, brightness: 100, right: true } },
});
export const newMacro = (name, events = []) => ({ id: uid(), name, events });

const num = (v, min, max, d) => (Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const str = (v, d, n = 40) => (typeof v === 'string' && v.trim() ? v.slice(0, n) : d);
const byte = (v) => Number.isInteger(v) && v >= 0 && v <= 255;

function cleanAction(a, trusted) {
  if (a?.type === 'smart' && Object.hasOwn(SMART, a.do)) return { type: 'smart', do: a.do, value: typeof a.value === 'string' ? a.value.slice(0, 2000) : '', trusted: trusted && a.trusted !== false };
  if (a?.type === 'off') return { type: 'off' };
  if (a?.type === 'key' && byte(a.usage) && byte(a.mods)) return { type: 'key', usage: a.usage, mods: a.mods };
  // Csak média- és rendszerkód; más típusú nyers kódot nem engedünk a billentyűzetre.
  if (a?.type === 'raw' && Array.isArray(a.code) && a.code.length === 3 && a.code.every(byte) && [0x30, 0x40].includes(a.code[0])) return { type: 'raw', code: a.code };
  if (a?.type === 'macro' && typeof a.macro === 'string') return { type: 'macro', macro: a.macro, mode: str(a.mode, 'once'), count: num(a.count, 1, 255, 1) };
  return null;
}
export function cleanProfile(p, trusted = false) {
  if (!p || typeof p !== 'object') throw new Error('Ez nem Arclight-profil.');
  const d = newProfile(str(p.name, 'Névtelen'));
  d.light = ['hw', 'paint', 'live'].includes(p.light) ? p.light : d.light;
  const w = p.hw ?? {}, l = p.live ?? {};
  d.hw = { mode: num(w.mode, 1, 18, 1), brightness: num(w.brightness, 0, 4, 4), speed: num(w.speed, 0, 4, 2), direction: w.direction ? 1 : 0, random: w.random !== false, color: hex(w.color, d.hw.color) };
  const paint = (src, ok) => Object.fromEntries(Object.entries(src ?? {}).filter(([id]) => /^\d{1,3}$/.test(id) && id < 170).map(([id, v]) => [id, ok(v)]).filter(([, v]) => v));
  d.paint = paint(p.paint, (v) => hex(v, null));
  d.paintBase = hex(p.paintBase, d.paintBase);
  d.paintBright = num(p.paintBright, 0, 200, 100);
  const stops = Array.isArray(l.stops) ? l.stops.map((s) => hex(s, null)).filter(Boolean).slice(0, 8) : [];
  d.live = { effect: Object.hasOwn(LIVE_EFFECTS, l.effect ?? '') ? l.effect : d.live.effect, stops: stops.length ? stops : d.live.stops, speed: num(l.speed, 0.1, 4, 1), scale: num(l.scale, 0.3, 3, 1), angle: num(l.angle, 0, 360, 20), bright: num(l.bright, 0, 200, 100), code: str(l.code, d.live.code, 2000), trusted: trusted && l.trusted !== false,
    text: str(l.text, d.live.text, 80), second: str(l.second, 'none'), topColor: hex(l.topColor, '#ffffff'), rowF: str(l.rowF, 'none'), rowN: str(l.rowN, 'none'), rowColor: hex(l.rowColor, '#ffffff'), caps: l.caps === true, paintOver: l.paintOver === true };
  const m = p.mouse ?? {}, mw = m.hw ?? {}, three = (list, def) => def.map((x, i) => hex(list?.[i], x));
  d.mouse = { light: ['sync', 'own', 'hw', 'off'].includes(m.light) ? m.light : 'sync', effect: Object.hasOwn(OWN_EFFECTS, m.effect) ? m.effect : 'spectrum', stops: three(m.stops, d.mouse.stops), zones: three(m.zones, d.mouse.zones), speed: num(m.speed, 0.2, 4, 1), bright: num(m.bright, 5, 200, 100),
    hw: { mode: ['cycle', 'wave', 'breathing', 'mix', 'static'].includes(mw.mode) ? mw.mode : 'cycle', color: hex(mw.color, d.mouse.hw.color), period: num(mw.period, 1000, 20000, 5000), brightness: num(mw.brightness, 5, 100, 100), right: mw.right !== false } };
  d.keymap = paint(p.keymap, (a) => cleanAction(a, trusted));
  d.macros = (Array.isArray(p.macros) ? p.macros : []).slice(0, 100).map((m) => ({
    id: str(m?.id, uid()), name: str(m?.name, 'Makró'),
    events: (Array.isArray(m?.events) ? m.events : []).slice(0, 2000).filter((e) => byte(e?.usage) && e.usage > 0).map((e) => ({ down: !!e.down, usage: e.usage, delay: num(e.delay, 0, 65535, 10) })),
  }));
  return d;
}

const time = (v, d) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
const counts = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => Number.isFinite(v) && v >= 0));
const cleanSmart = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([i]) => /^\d$/.test(i)).map(([i, v]) => [i, cleanAction(v, true)]).filter(([, v]) => v?.type === 'smart'));
function cleanExtras(raw) {
  const a = raw?.auto ?? {}, n = a.night ?? {}, s = raw?.sound ?? {}, t = raw?.stats ?? {};
  return {
    padLight: raw?.padLight !== false,
    pads: Object.fromEntries(Object.entries(raw?.pads ?? {}).filter(([k, v]) => /^[0-9a-f]{12}$/i.test(k) && v && typeof v === 'object').slice(0, 20).map(([k, v]) => [k, { name: str(v.name, 'Kontroller', 120), adapter: str(v.adapter, '', 20), no: num(v.no, 1, 20, 0) }])),
    auto: { rules: (Array.isArray(a.rules) ? a.rules : []).filter((r) => typeof r?.app === 'string' && typeof r?.profile === 'string'), upload: a.upload === true, sleep: num(a.sleep, 0, 120, 0), night: { on: n.on === true, from: time(n.from, '22:00'), to: time(n.to, '07:00'), level: num(n.level, 5, 100, 30) } },
    sound: { on: s.on === true, style: Object.hasOwn(SOUND_STYLES, s.style) ? s.style : 'thock', volume: num(s.volume, 5, 100, 50), release: s.release !== false },
    stats: { on: t.on === true, total: num(t.total, 0, Infinity, 0), keys: counts(t.keys), days: counts(t.days) },
    best: counts(raw?.best), slots: counts(raw?.slots), signal: raw?.signal === 'combo' ? 'combo' : 'f13', uploaded: raw?.uploaded ?? {}, display: raw?.display ?? null, timerNuke: raw?.timerNuke === true,
    mouse: { smart: cleanSmart(raw?.mouse?.smart), saved: cleanSmart(raw?.mouse?.saved ?? raw?.mouse?.smart), unconfirmed: Array.isArray(raw?.mouse?.unconfirmed?.profile) ? { pid: raw.mouse.unconfirmed.pid, profile: raw.mouse.unconfirmed.profile.map((v) => v & 255), saved: cleanSmart(raw.mouse.unconfirmed.saved) } : null, backup: raw?.mouse?.backup ?? {}, off: raw?.mouse?.off === true, broken: raw?.mouse?.broken ?? {}, calmed: raw?.mouse?.calmed === true, parked: (Array.isArray(raw?.mouse?.parked) ? raw.mouse.parked : [3200]).filter((v) => Number.isInteger(v) && v >= 50 && v <= 32000).slice(-8) }, headset: { addr: /^[0-9a-f]{12}$/i.test(raw?.headset?.addr) ? raw.headset.addr : '', name: str(raw?.headset?.name, '', 120), back: str(raw?.headset?.back, '', 600), keep: raw?.headset?.keep === true, game: raw?.headset?.game === true },
    click: { on: raw?.click?.on !== false, left: Object.hasOwn(CLICK_EFFECTS, raw?.click?.left) ? raw.click.left : 'shot', right: Object.hasOwn(CLICK_EFFECTS, raw?.click?.right) ? raw.click.right : 'boom' }, dpiLight: raw?.dpiLight !== false, osd: { on: raw?.osd?.on !== false, games: raw?.osd?.games === true, place: ['top', 'top-left', 'top-right', 'bottom', 'bottom-left', 'bottom-right'].includes(raw?.osd?.place) ? raw.osd.place : 'bottom' },
    games: { cs2: raw?.games?.cs2 === true, wrc: raw?.games?.wrc === true, wot: raw?.games?.wot === true, safe: raw?.games?.safe === 'always' ? 'always' : 'auto', apps: (Array.isArray(raw?.games?.apps) ? raw.games.apps : []).filter((a) => typeof a === 'string' && /^[^\\/:*?"<>|]{1,100}\.exe$/i.test(a)).slice(0, 50) }, audioSource: str(raw?.audioSource, 'auto', 600), updates: raw?.updates !== false, hwChanged: raw?.hwChanged === true,
  };
}

export function load() {
  let raw = null, broken = false;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { broken = true; }
  // Egy sérült bejegyzés nem viheti magával a többit; az eredeti szöveg külön megmarad
  let bad = broken || !!raw && raw.profiles !== undefined && !Array.isArray(raw.profiles);
  const profiles = (Array.isArray(raw?.profiles) ? raw.profiles : []).flatMap((p) => { try { const c = cleanProfile(p, true); c.id = str(p.id, c.id); return [c]; } catch { bad = true; return []; } });
  let rest; try { rest = cleanExtras(raw); } catch { bad = true; rest = cleanExtras(null); }
  if (bad) try { localStorage.setItem(`${KEY}-serult`, localStorage.getItem(KEY)); } catch { /* nincs hely a másolatnak */ }
  if (!profiles.length) profiles.push(newProfile('Alap'));
  return { profiles, current: profiles.some((p) => p.id === raw?.current) ? raw.current : profiles[0].id, legend: ['hu', 'us', 'de'].includes(raw?.legend) ? raw.legend : 'hu', models: Object.fromEntries(Object.entries(raw?.models ?? {}).filter(([, m]) => MODELS[m?.model]?.[m.layout])), backups: raw?.backups ?? {}, demo: MODELS[raw?.demo?.model]?.[raw.demo.layout] ? raw.demo : { model: 'thock', layout: 'ansi' }, returnTo: typeof raw?.returnTo === 'string' && profiles.some((p) => p.id === raw.returnTo) ? raw.returnTo : null, damaged: bad, ...rest };
}
// Más programok JSON fájljai nem profilok
export const isProfile = (p) => !!p && typeof p === 'object' && !Array.isArray(p) && (['hw', 'paint', 'live'].includes(p.light) || ['hw', 'live', 'keymap', 'paint'].some((k) => p[k] && typeof p[k] === 'object' && !Array.isArray(p[k])) || Array.isArray(p.macros));
export const STORE_KEY = KEY;
export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
