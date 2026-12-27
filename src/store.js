// Profilok tárolása a böngészőben, importált fájlok ellenőrzése.
const KEY = 'kopogo';
const uid = () => Math.random().toString(36).slice(2, 10);

export const newProfile = (name) => ({
  id: uid(), name, light: 'hw',
  hw: { mode: 1, brightness: 4, speed: 2, direction: 0, random: true, color: '#2bb3ff' },
  paint: {}, paintBase: '#1b1430', paintBright: 100,
  live: { effect: 'aurora', stops: ['#00e5a0', '#1677ff', '#b04dff'], speed: 1, scale: 1, angle: 20, bright: 100, code: 'szin(tavolsag(0.5, 0.5) * 2 - t * 0.3)', trusted: true },
  keymap: {}, macros: [],
});
export const newMacro = (name, events = []) => ({ id: uid(), name, events });

const num = (v, min, max, d) => (Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
const str = (v, d, n = 40) => (typeof v === 'string' && v.trim() ? v.slice(0, n) : d);
const byte = (v) => Number.isInteger(v) && v >= 0 && v <= 255;

function cleanAction(a) {
  if (a?.type === 'off') return { type: 'off' };
  if (a?.type === 'key' && byte(a.usage) && byte(a.mods)) return { type: 'key', usage: a.usage, mods: a.mods };
  // Csak média- és rendszerkód; más típusú nyers kódot nem engedünk a billentyűzetre.
  if (a?.type === 'raw' && Array.isArray(a.code) && a.code.length === 3 && a.code.every(byte) && [0x30, 0x40].includes(a.code[0])) return { type: 'raw', code: a.code };
  if (a?.type === 'macro' && typeof a.macro === 'string') return { type: 'macro', macro: a.macro, mode: str(a.mode, 'once'), count: num(a.count, 1, 255, 1) };
  return null;
}
export function cleanProfile(p, trusted = false) {
  if (!p || typeof p !== 'object') throw new Error('Ez nem Kopogó-profil.');
  const d = newProfile(str(p.name, 'Névtelen'));
  d.light = ['hw', 'paint', 'live'].includes(p.light) ? p.light : d.light;
  const w = p.hw ?? {}, l = p.live ?? {};
  d.hw = { mode: num(w.mode, 1, 18, 1), brightness: num(w.brightness, 0, 4, 4), speed: num(w.speed, 0, 4, 2), direction: w.direction ? 1 : 0, random: w.random !== false, color: hex(w.color, d.hw.color) };
  const paint = (src, ok) => Object.fromEntries(Object.entries(src ?? {}).filter(([id]) => /^\d{1,3}$/.test(id) && id < 170).map(([id, v]) => [id, ok(v)]).filter(([, v]) => v));
  d.paint = paint(p.paint, (v) => hex(v, null));
  d.paintBase = hex(p.paintBase, d.paintBase);
  d.paintBright = num(p.paintBright, 0, 100, 100);
  const stops = Array.isArray(l.stops) ? l.stops.map((s) => hex(s, null)).filter(Boolean).slice(0, 8) : [];
  d.live = { effect: str(l.effect, d.live.effect), stops: stops.length ? stops : d.live.stops, speed: num(l.speed, 0.1, 4, 1), scale: num(l.scale, 0.3, 3, 1), angle: num(l.angle, 0, 360, 20), bright: num(l.bright, 0, 100, 100), code: str(l.code, d.live.code, 2000), trusted: trusted && l.trusted !== false };
  d.keymap = paint(p.keymap, cleanAction);
  d.macros = (Array.isArray(p.macros) ? p.macros : []).slice(0, 100).map((m) => ({
    id: str(m?.id, uid()), name: str(m?.name, 'Makró'),
    events: (Array.isArray(m?.events) ? m.events : []).slice(0, 2000).filter((e) => byte(e?.usage) && e.usage > 0).map((e) => ({ down: !!e.down, usage: e.usage, delay: num(e.delay, 0, 65535, 10) })),
  }));
  return d;
}

export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* sérült adat: tiszta indulás */ }
  const profiles = (raw?.profiles ?? []).map((p) => { const c = cleanProfile(p, true); c.id = str(p.id, c.id); return c; });
  if (!profiles.length) profiles.push(newProfile('Alap'));
  return { profiles, current: profiles.some((p) => p.id === raw?.current) ? raw.current : profiles[0].id, legend: ['hu', 'us', 'de'].includes(raw?.legend) ? raw.legend : 'hu', models: raw?.models ?? {}, backups: raw?.backups ?? {}, demo: raw?.demo ?? { model: 'thock', layout: 'ansi' } };
}
export function save(state) {
  const { profiles, current, legend, models, backups, demo } = state;
  try { localStorage.setItem(KEY, JSON.stringify({ profiles, current, legend, models, backups, demo })); return true; } catch { return false; }
}
