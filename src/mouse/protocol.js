// Logitech G102 / G203 LIGHTSYNC: HID++ 2.0 protokoll.
// Csak nyilvánosan ismert funkciókat használ (Solaar, libratbag, OpenRGB); firmware-frissítőt nem tartalmaz.
export const MOUSE_VENDOR = 0x046d;
export const MOUSE_PRODUCTS = [0xc092, 0xc09d];
export const MOUSE_USAGE_PAGE = 0xff00;
const LONG = 0x11, SHORT = 0x10, WIRED = 0xff, SW_ID = 0x0a;
const FEATURE = { dpi: 0x2201, rate: 0x8060, effects: 0x8071, zones: 0x8081, memory: 0x8100 };
const ONBOARD = 1;

export class MouseError extends Error {}
const be = (b, i) => (b[i] << 8) | b[i + 1];
const le = (b, i) => b[i] | (b[i + 1] << 8);

export function crc16(data, length) {
  let crc = 0xffff;
  for (let i = 0; i < length; i++) {
    crc ^= data[i] << 8;
    for (let j = 0; j < 8; j++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}

/* ---------- Beépített memória: egy 256 bájt körüli profil ---------- */
export const DPI_LEVELS = 5;
const AT = { RATE: 0, DEFAULT: 1, SHIFT: 2, DPI: 3, BUTTONS: 32, LEDS: 208 };
export const memory = {
  rate: (p) => p[AT.RATE], setRate: (p, ms) => { p[AT.RATE] = ms; },
  levels: (p) => { const out = []; for (let i = 0; i < DPI_LEVELS; i++) { const v = le(p, AT.DPI + i * 2); if (!v || v === 0xffff) break; out.push(v); } return out; },
  setLevels(p, list, start, shift) {
    for (let i = 0; i < DPI_LEVELS; i++) { const v = list[i] ?? 0; p[AT.DPI + i * 2] = v & 255; p[AT.DPI + i * 2 + 1] = v >> 8; }
    p[AT.DEFAULT] = Math.max(0, Math.min(list.length - 1, start)); p[AT.SHIFT] = Math.max(0, Math.min(list.length - 1, shift));
  },
  start: (p) => p[AT.DEFAULT], shift: (p) => p[AT.SHIFT],
  button: (p, i) => [...p.subarray(AT.BUTTONS + i * 4, AT.BUTTONS + i * 4 + 4)],
  setButton: (p, i, code) => p.set(code, AT.BUTTONS + i * 4),
  // Fény a program nélküli időre. Mindkét LED-hely és a tétlen változat is ugyanazt kapja.
  setLight(p, light) {
    const led = new Uint8Array(11), ms = Math.round(light.period);
    if (light.mode === 'static') led.set([1, ...light.color, 0]);
    else if (light.mode === 'breathing') led.set([0x0a, ...light.color, ms >> 8, ms & 255, 0, light.brightness >= 100 ? 0 : light.brightness]);
    else if (light.mode === 'cycle') led.set([3, 0, 0, 0, 0, 0, ms >> 8, ms & 255, light.brightness >= 100 ? 0 : light.brightness]);
    for (let i = 0; i < 4; i++) p.set(led, AT.LEDS + i * 11);
  },
  hasLeft: (p, count) => Array.from({ length: count }, (_, i) => memory.button(p, i)).some((b) => b[0] === 0x80 && b[1] === 1 && be(b, 2) === 1),
};

// Fényeffekt a vezérlőben. A program bezárása után is fut, amíg az egér áramot kap.
export function effectParams({ mode, color = [255, 255, 255], period = 5000, brightness = 100, right = true }) {
  const p = new Uint8Array(16), hi = (period >> 8) & 255, lo = period & 255, b = Math.max(1, Math.min(100, brightness));
  p[1] = { off: 0, static: 1, cycle: 2, wave: 3, breathing: 4, mix: 6 }[mode];
  if (mode !== 'off') p.set(color, 2);
  if (mode === 'static') p[5] = 2;
  if (mode === 'cycle') p.set([hi, lo, b], 7);
  if (mode === 'breathing') { p[5] = hi; p[6] = lo; p[8] = b; }
  if (mode === 'wave') p.set([lo, right ? 1 : 6, b, hi], 8);
  if (mode === 'mix') p.set([lo, hi, b], 8);
  p[12] = 1; // csak a működő memóriába
  return p;
}

export class GamingMouse {
  constructor(device, { timeout = 600 } = {}) {
    this.device = device; this.timeout = timeout; this.queue = Promise.resolve(); this.waiting = null; this.index = {};
    this.onReport = (e) => {
      const w = this.waiting;
      if (!w || (e.reportId !== LONG && e.reportId !== SHORT)) return;
      const b = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
      if (b[0] !== WIRED) return;
      if (b[1] === 0xff && b[2] === w.feature && b[3] === w.call) w.done({ error: b[4] });
      else if (b[1] === w.feature && b[2] === w.call) w.done({ data: b.slice(3) });
    };
  }

  async open() {
    if (!this.device.opened) await this.device.open();
    this.device.addEventListener('inputreport', this.onReport);
    for (const [name, id] of Object.entries(FEATURE)) this.index[name] = (await this.#root(id));
    if (!this.index.effects && !this.index.zones) throw new MouseError('Az egér nem a várt választ adta. Zárd be a Logitech G HUB-ot, a tálcáról is.');
    if (this.index.dpi) this.dpiRange = decodeDpi(await this.call('dpi', 1, [0]));
    if (this.index.rate) { const [bits] = await this.call('rate', 0); this.rates = [1, 2, 4, 8].filter((ms) => bits & (1 << (ms - 1))); }
    if (this.index.memory) await this.#openMemory();
  }
  async #openMemory() {
    const d = await this.call('memory', 0);
    this.info = { model: d[0], format: d[1], profiles: d[3], rom: d[4], buttons: d[5], size: be(d, 7) };
    // Csak az ismert felépítésű memóriát írjuk; ismeretlennél a fény és a DPI attól még működik.
    if (this.info.model !== 1 || this.info.format < 1 || this.info.format > 5 || this.info.size < 254 || this.info.size > 512 || !this.info.buttons) { this.info = null; return; }
    await this.reload();
  }
  async reload() {
    this.onboard = (await this.call('memory', 2))[0] === ONBOARD;
    const active = this.onboard ? (await this.call('memory', 4))[1] : 1;
    this.sector = active >= 1 && active <= this.info.profiles ? active : 1;
    this.directory = await this.#readSector(0);
    this.used = this.#valid(this.directory) && be(this.directory, (this.sector - 1) * 4) === this.sector;
    let profile = this.used ? await this.#readSector(this.sector) : null;
    if (!profile || !this.#valid(profile)) { profile = await this.#readSector(0x0101); this.used = false; } // gyári alap a ROM-ból
    this.profile = profile;
  }
  async close() {
    this.device.removeEventListener('inputreport', this.onReport);
    if (this.device.opened) await this.device.close();
  }

  #root(id) { return this.#request(0, 0, [id >> 8, id & 255]).then((b) => b[0]); }
  call(name, fn, params = []) {
    const feature = this.index[name];
    if (!feature) return Promise.reject(new MouseError('Ezt az egered nem tudja.'));
    return this.#request(feature, fn, params);
  }
  #request(feature, fn, params) {
    const run = this.queue.then(async () => {
      const packet = new Uint8Array(19), call = (fn << 4) | SW_ID;
      packet.set([WIRED, feature, call]); packet.set(params, 3);
      for (let attempt = 0; ; attempt++) {
        let timer;
        const reply = new Promise((done) => { timer = setTimeout(() => done(null), this.timeout); this.waiting = { feature, call, done }; });
        let r;
        try { await this.device.sendReport(LONG, packet); r = await reply; } finally { clearTimeout(timer); this.waiting = null; }
        if (r?.data) return r.data;
        if (attempt >= 3 || (r && r.error !== 8) || (!r && attempt >= 1)) throw new MouseError(r ? `Az egér elutasította a kérést (${feature}/${fn}, hiba ${r.error}).` : 'Az egér nem válaszolt.');
        await new Promise((done) => setTimeout(done, 40)); // foglalt: kicsit később újra
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }

  #valid(b) { return crc16(b, b.length - 2) === be(b, b.length - 2); }
  async #readSector(sector) {
    const size = this.info.size, out = new Uint8Array(size);
    for (let at = 0; at < size; at += 16) {
      const from = Math.min(at, size - 16); // a végén túl nem olvasható
      out.set((await this.call('memory', 5, [sector >> 8, sector & 255, from >> 8, from & 255])).subarray(0, 16), from);
    }
    return out;
  }
  async #writeSector(sector, data) {
    const size = data.length, sum = crc16(data, size - 2);
    data[size - 2] = sum >> 8; data[size - 1] = sum & 255;
    await this.call('memory', 6, [sector >> 8, sector & 255, 0, 0, size >> 8, size & 255]);
    for (let at = 0; at < size; at += 16) await this.call('memory', 7, data.subarray(at, at + 16));
    await this.call('memory', 8);
    const back = await this.#readSector(sector);
    if (!back.every((v, i) => v === data[i])) throw new MouseError('Az egér memóriájába írt adat visszaolvasva eltér. Próbáld újra.');
  }
  // Az egész profilt írja, visszaolvasással ellenőrzi, majd életbe lépteti.
  async saveProfile(profile) {
    if (!this.info) throw new MouseError('Ennek az egérnek a memóriáját nem ismerem.');
    if (!memory.hasLeft(profile, this.info.buttons)) throw new MouseError('Legalább egy gomb maradjon bal kattintás, különben nem tudnád használni az egeret.');
    await this.#writeSector(this.sector, profile.slice());
    if (!this.used) {
      const dir = this.#valid(this.directory) ? this.directory.slice() : new Uint8Array(this.info.size).fill(0xff);
      dir.set([0, this.sector, 1, 0], (this.sector - 1) * 4);
      await this.#writeSector(0, dir);
    }
    if (!this.onboard) await this.call('memory', 1, [ONBOARD]);
    await this.call('memory', 3, [0, this.sector]);
    await this.reload();
  }
  async currentDpi() { return be(await this.call('dpi', 2, [0]), 1); }
  setDpiLevel(i) { return this.call('memory', 12, [i]); }

  /* ---------- Fény ---------- */
  async takeLights() { if (this.index.effects) await this.call('effects', 5, [1, 3, 7]); this.owned = true; this.lastZones = null; }
  async releaseLights() { this.owned = false; if (this.index.effects) await this.call('effects', 5, [1, 0, 0]); }
  async setEffect(light) { if (!this.owned) await this.takeLights(); await this.call('effects', 1, effectParams(light)); }
  // Három zóna: bal, közép, jobb
  async setZones(colors) {
    if (!this.owned) await this.takeLights();
    if (this.index.zones) {
      await this.call('zones', 1, [...colors.flatMap((c, i) => [i + 1, ...c]), 0xff]);
      await this.call('zones', 7);
    } else await this.call('effects', 1, effectParams({ mode: 'static', color: colors[1] }));
  }
}

export function decodeDpi(b) {
  const values = []; let step = 0;
  for (let i = 1; i + 1 < b.length; i += 2) { const v = be(b, i); if (!v) break; if (v > 0xe000) step = v - 0xe000; else values.push(v); }
  return { min: Math.min(...values), max: Math.max(...values), step: step || 50 };
}
