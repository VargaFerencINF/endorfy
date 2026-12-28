// Az EVision vezérlő (VS11K09A) HID protokollja, ahogy az Endorfy billentyűzetek használják.
// Csak olyan parancsok szerepelnek itt, amelyeket a gyári program vagy az OpenRGB is használ.
// Firmware-frissítő, gyártósori és ismeretlen parancsot szándékosan nem tartalmaz.

export const VENDOR_ID = 0x3299;
export const USAGE_PAGE = 0xff1c;
export const REPORT_ID = 4;
const PAYLOAD = 56;

export const CMD = {
  BEGIN: 0x01, END: 0x02, CAPS: 0x03, READ_CONFIG: 0x05, WRITE_CONFIG: 0x06,
  READ_KEYMAP: 0x07, WRITE_KEYMAP: 0x09, WRITE_COLORS: 0x0b,
  LIVE: 0x12, LIVE_END: 0x13, WRITE_MACROS: 0x15, READ_LEDMAP: 0x1b,
};

// Eltolások egy profilon belül. A profil kezdete: 1 + 0x40 * sorszám.
export const CFG = {
  MODE: 0x00, BRIGHTNESS: 0x01, SPEED: 0x02, DIRECTION: 0x03, RANDOM: 0x04, COLOR: 0x05,
  LED_MODE: 0x11, WASD_SWAP: 0x12, NKEY: 0x13, WIN_LOCK: 0x14, POLLING: 0x15,
  CUSTOM_SLOT: 0x18, EDGE_MODE: 0x1a, EDGE_ON: 0x23,
};
export const PROFILE_BYTES = 0x2b;

// 63 bájtos adatrész (a 4-es riportazonosító nélkül).
export function buildPacket(cmd, offset = 0, data = null, size = data ? data.length : 0) {
  if (size > PAYLOAD) throw new RangeError('Túl hosszú csomag');
  const p = new Uint8Array(63);
  p[2] = cmd;
  p[3] = size;
  p[4] = offset & 0xff;
  p[5] = offset >> 8;
  if (data) p.set(data, 7);
  let sum = 0;
  for (let i = 2; i < p.length; i++) sum += p[i];
  p[0] = sum & 0xff;
  p[1] = (sum >> 8) & 0xff;
  return p;
}

// Makróterület: fejléc, kezdőcímek, majd makrónként a darabszám és a 4 bájtos események.
export function encodeMacros(macros) {
  const total = macroBytes(macros);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0x55aa, true);
  view.setUint16(2, total, true);
  view.setUint16(4, macros.length, true);
  let at = 16 + macros.length * 2;
  macros.forEach((macro, i) => {
    view.setUint16(16 + i * 2, at, true);
    view.setUint16(at, macro.events.length, true);
    at += 4;
    for (const e of macro.events) {
      const isMod = e.usage >= 0xe0 && e.usage <= 0xe7;
      view.setUint16(at, Math.max(0, Math.min(65535, Math.round(e.delay))), true);
      out[at + 2] = (e.down ? 0x80 : 0) | (isMod ? 0x09 : 0x0a);
      out[at + 3] = isMod ? 1 << (e.usage - 0xe0) : e.usage;
      at += 4;
    }
  });
  return out;
}

export const macroBytes = (macros) => 16 + macros.reduce((n, m) => n + 6 + m.events.length * 4, 0);

export class KeyboardError extends Error {}

export class Keyboard {
  constructor(device, { timeout = 1000 } = {}) {
    this.device = device;
    this.timeout = timeout;
    this.queue = Promise.resolve();
    this.waiting = null;
    this.onReport = (e) => {
      if (e.reportId !== REPORT_ID || !this.waiting) return;
      const b = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
      if (b[2] === this.waiting.cmd && b[4] === (this.waiting.offset & 0xff) && b[5] === this.waiting.offset >> 8) {
        this.waiting.done(b);
      }
    };
  }

  async open() {
    if (!this.device.opened) await this.device.open();
    this.device.addEventListener('inputreport', this.onReport);
    const caps = await this.read(CMD.CAPS, 0, 7);
    if (caps[0] !== 0xaa || caps[1] !== 0x55) throw new KeyboardError('A billentyűzet nem a várt választ adta.');
    this.caps = caps;
    this.mapSize = caps[5];
    this.macroCapacity = caps[6] * 0x80;
    if (this.mapSize < 60 || this.mapSize > 170) throw new KeyboardError(`Szokatlan mátrixméret: ${this.mapSize}`);
    this.factoryMap = await this.read(CMD.READ_KEYMAP, 0, this.mapSize * 3);
    this.ledMap = await this.read(CMD.READ_LEDMAP, 0, this.mapSize);
    await this.refreshConfig();
  }

  // Előbb befejezi a futó írást: félbehagyva a billentyűzet írás módban maradna
  async close() {
    await Promise.race([this.queue, new Promise((done) => setTimeout(done, 5000))]);
    this.device.removeEventListener('inputreport', this.onReport);
    if (this.device.opened) await this.device.close();
  }

  // Egyszerre mindig csak egy kérés van úton.
  exclusive(job) {
    const run = this.queue.then(async () => {
      // Egy elveszett END után a billentyűzet írás módban maradt: a következő művelet előtt lezárja
      if (this.needsEnd) try { await this.#query(CMD.END, 0); this.needsEnd = false; } catch { /* a következő alkalommal újra */ }
      return job();
    });
    this.queue = run.catch(() => {});
    return run;
  }

  // A Windows néha nem tud átadni egy csomagot. Minden csomag a saját helyére ír, ezért nyugodtan újraküldhető.
  async #send(packet) {
    let timer; // egy soha be nem fejeződő küldés az egész sort megállítaná
    try { return await Promise.race([this.device.sendReport(REPORT_ID, packet), new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new KeyboardError('A billentyűzet nem veszi át az adatot.'), { stuck: true })), 1500); })]); } finally { clearTimeout(timer); }
  }
  async #push(packet) {
    for (const wait of [20, 60, 150, 0]) try { return await this.#send(packet); } catch (e) {
      if (!wait || e.stuck || !this.device.opened) throw e;
      await new Promise((done) => setTimeout(done, wait));
    }
    return undefined;
  }
  async #query(cmd, offset, data, size) {
    const packet = buildPacket(cmd, offset, data, size);
    for (let attempt = 0; ; attempt++) {
      let timer;
      const reply = new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), this.timeout);
        this.waiting = { cmd, offset, done: resolve };
      });
      try {
        await this.#push(packet);
        const b = await reply;
        if (b) {
          if (b[6] !== 0) throw new KeyboardError(`A billentyűzet elutasította a kérést (parancs ${cmd}, hiba ${b[6]}).`);
          return b;
        }
      } finally {
        clearTimeout(timer);
        this.waiting = null;
      }
      if (attempt >= 1) throw new KeyboardError(`A billentyűzet nem válaszolt (parancs ${cmd}).`);
    }
  }

  async #readRaw(cmd, offset, size) {
    const out = new Uint8Array(size);
    for (let at = 0; at < size; at += PAYLOAD) {
      const n = Math.min(PAYLOAD, size - at);
      const b = await this.#query(cmd, offset + at, null, n);
      out.set(b.subarray(7, 7 + n), at);
    }
    return out;
  }

  async #writeRaw(cmd, offset, data) {
    for (let at = 0; at < data.length; at += PAYLOAD) {
      await this.#query(cmd, offset + at, data.subarray(at, at + PAYLOAD));
    }
  }

  // Tartós írás: a BEGIN után az END akkor is kimegy, ha közben hiba volt.
  #transaction(job) {
    return this.exclusive(async () => {
      let out;
      // A BEGIN válasza is elveszhet úgy, hogy a billentyűzet már írás módban van: az END ilyenkor is kimegy
      try { await this.#query(CMD.BEGIN, 0); out = await job(); } catch (e) { await this.#query(CMD.END, 0).catch(() => { this.needsEnd = true; }); throw e; }
      try { await this.#query(CMD.END, 0); } catch (e) { this.needsEnd = true; throw e; }
      return out;
    });
  }

  read(cmd, offset, size) {
    return this.exclusive(() => this.#readRaw(cmd, offset, size));
  }

  async refreshConfig() {
    const [profile] = await this.read(CMD.READ_CONFIG, 0, 1);
    this.profile = profile > 2 ? 0 : profile;
    this.config = await this.read(CMD.READ_CONFIG, this.base, PROFILE_BYTES);
    return this.config;
  }

  get base() { return 1 + 0x40 * this.profile; }

  // Él-e még a kapcsolat: egyetlen csomag, nem ír semmit
  ping() { return this.read(CMD.READ_CONFIG, 0, 1); }

  // Csak a megadott bájtokat írja át. parts: [[eltolás, [bájtok]], ...]
  async patchConfig(parts) {
    await this.refreshConfig(); // Fn-gombokkal közben profilt válthattál: mindig az élő profilba ír
    await this.#transaction(async () => {
      for (const [offset, bytes] of parts) {
        await this.#writeRaw(CMD.WRITE_CONFIG, this.base + offset, Uint8Array.from(bytes));
      }
    });
    for (const [offset, bytes] of parts) this.config.set(bytes, offset);
  }

  setLighting({ mode, brightness, speed, direction, random, color }) {
    const parts = [[CFG.MODE, [mode, brightness, speed, direction, random ? 255 : 0, ...color]]];
    if (mode === 0x11) parts.push([CFG.LED_MODE, [surmountColor(color)]]);
    return this.patchConfig(parts);
  }

  // Billentyűnkénti színek tartós mentése az első egyedi helyre, majd átváltás rá.
  async saveColors(colors, brightness = 4) {
    await this.#transaction(() => this.#writeRaw(CMD.WRITE_COLORS, 0, colors));
    await this.patchConfig([[CFG.MODE, [0x14, brightness]], [CFG.CUSTOM_SLOT, [0, 0]]]);
  }

  // Élő képkocka: csak a változott szakaszokat küldi. A memóriába nem ír.
  sendFrame(colors, force = false) {
    return this.exclusive(async () => {
      for (let at = 0; at < colors.length; at += PAYLOAD) {
        const part = colors.slice(at, at + PAYLOAD);
        const old = this.lastFrame?.subarray(at, at + PAYLOAD);
        if (!force && old && part.every((v, i) => v === old[i])) continue;
        await this.#query(CMD.LIVE, at, part);
      }
      this.lastFrame = colors.slice();
    }).catch((e) => { this.lastFrame = null; throw e; }); // hiba után a következő képkocka teljes
  }

  endLive() {
    return this.exclusive(() => { this.lastFrame = null; return this.#query(CMD.LIVE_END, 0); });
  }

  // overrides: Map(mátrixhely -> [típus, módosító, kód]); a többi hely gyári marad.
  writeKeymap(overrides) {
    const map = this.factoryMap.slice();
    for (const [pos, code] of overrides) map.set(code, pos * 3);
    return this.#transaction(() => this.#writeRaw(CMD.WRITE_KEYMAP, 0, map));
  }

  writeMacros(macros) {
    const data = encodeMacros(macros);
    if (data.length > this.macroCapacity) throw new KeyboardError('A makrók nem férnek el a billentyűzet memóriájában.');
    return this.#transaction(() => this.#writeRaw(CMD.WRITE_MACROS, 0, data));
  }
}

// A „Négy szín” mód csak négyféle színt ismer.
function surmountColor([r, g, b]) {
  if (b > r && b >= g * 0.6) return 3;
  if (g > r * 1.4) return 2;
  if (g > r * 0.5) return 1;
  return 0;
}
