// Logitech G102 / G203 LIGHTSYNC: HID++ 2.0 protokoll.
// Csak nyilvánosan ismert funkciókat használ (Solaar, libratbag, OpenRGB); firmware-frissítőt nem tartalmaz.
export const MOUSE_VENDOR = 0x046d;
export const MOUSE_PRODUCTS = [0xc092, 0xc09d];
export const MOUSE_USAGE_PAGE = 0xff00;
const LONG = 0x11, SHORT = 0x10, WIRED = 0xff;
const FEATURE = { dpi: 0x2201, rate: 0x8060, effects: 0x8071, zones: 0x8081, memory: 0x8100, spy: 0x8110 };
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
  // Csak a DPI-szinteket és a gyakoriságot veszi át, a gombokhoz és a fényhez nem nyúl
  withDpi(p, from) { const out = p.slice(); out.set(from.subarray(0, AT.DPI + DPI_LEVELS * 2)); return out; },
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
  // Bal és jobb kattintás nélkül a gép egérrel nem kezelhető
  usable: (p, count) => [1, 2].every((bit) => Array.from({ length: count }, (_, i) => memory.button(p, i)).some((b) => b[0] === 0x80 && b[1] === 1 && be(b, 2) === bit)),
  // Használható-e program nélkül: kattint, van érvényes DPI-je és lekérdezési gyakorisága
  sound: (p, count) => memory.usable(p, count) && [1, 2, 4, 8].includes(memory.rate(p)) && memory.levels(p).length > 0 && memory.levels(p).every((v) => v >= 50 && v <= 32000),
  // Gyári gombok és fokozatok, bármi volt is előtte
  setFactory(p, count) {
    [[0x80, 1, 0, 1], [0x80, 1, 0, 2], [0x80, 1, 0, 4], [0x80, 1, 0, 8], [0x80, 1, 0, 16], [0x90, 5, 0, 0]].slice(0, count).forEach((code, i) => memory.setButton(p, i, code));
    memory.setLevels(p, [400, 800, 1600], 1, 0); memory.setRate(p, 1);
    memory.setLight(p, { mode: 'cycle', period: 5000, brightness: 100 });
  },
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
    this.device = device; this.timeout = timeout; this.queue = Promise.resolve(); this.waiting = null; this.index = {}; this.ticket = 0;
    this.sent = []; this.stale = false; this.intruders = []; this.events = []; this.claimedAt = 0; this.invaded = false; this.recheck = false; this.losses = 0; // stale: a kirakott szín már nem biztosan a miénk; intruders: mikor írt a fényre egy másik program
    this.wrote = false; this.raw = null; this.onRepair = null; // írt-e már a memóriába; a javítás előtti nyers tartalom; ezt kapja meg a javítás előtt
    this.onLevel = null; // DPI-fokozat váltása az egér gombjával
    this.onReport = (e) => {
      const w = this.waiting;
      if (e.reportId !== LONG && e.reportId !== SHORT) return;
      const b = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength);
      if (b[0] !== WIRED) return;
      if (this.index.memory && b[1] === this.index.memory && (b[2] & 15) === 0) { this.owned = false; this.losses++; if (b[2] === 0x10) this.onLevel?.(b[3]); return; } // profil- vagy DPI-váltás: a fényt újra át kell venni
      if (this.index.effects && b[1] === this.index.effects && (b[2] & 15) === 0) { // pihenés (0) vagy ébredés: sorozatban, ritkulva jön, de elég egyszer visszavenni a fényt
        const now = Date.now(); this.events = [...this.events.slice(-15), [now, b[2] >> 4, b[3]]]; this.stale = true;
        if (b[3] && now - this.claimedAt > 2000) { this.claimedAt = now; this.owned = false; this.losses++; }
        return;
      }
      // A gép minden programja megkapja az egér válaszait. Ha olyan fényküldést nyugtáz, amit nem mi küldtünk, akkor más is vezérli.
      const foreign = b[1] && !this.sent.includes((b[1] << 8) | b[2]);
      if (foreign && b[1] === this.index.effects && b[2] >> 4 === 5) { this.recheck = true; return; } // lehet, hogy csak lekérdezte: utánanézünk
      if (foreign && ((b[1] === this.index.zones && [1, 6, 7].includes(b[2] >> 4)) || (b[1] === this.index.effects && b[2] >> 4 === 1))) { this.invaded = true; this.intruders = [...this.intruders.slice(-19), Date.now()]; this.stale = true; return; }
      if (!w) return;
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
    this.directory = await this.#readSure(0, (b) => this.#valid(b));
    const slot = (this.sector - 1) * 4;
    this.used = this.#valid(this.directory) && be(this.directory, slot) === this.sector && this.directory[slot + 2] === 1;
    const stored = this.used ? await this.#readSure(this.sector, (b) => this.#valid(b) && memory.sound(b, this.info.buttons)) : null;
    // Sérült a tárolt profil: ilyenkor a gombok nem működnek, amíg valaki ki nem javítja
    this.damaged = !!stored && (!this.#valid(stored) || !memory.sound(stored, this.info.buttons));
    this.raw = this.damaged || (!this.used && this.directory.some((v) => v !== 0xff)) ? { sector: this.sector, directory: [...this.directory], profile: stored && [...stored] } : null;
    if (stored && !this.damaged) { this.profile = stored; return; }
    this.used = false;
    this.profile = await this.#factoryProfile(stored);
  }
  // Gyári alap a ROM-ból; ha az sem olvasható, a szabványos gombokkal feltöltött üres profil
  async #factoryProfile(stored) {
    let p = null;
    try { p = await this.#readSector(0x0101); } catch { /* nincs ROM-profil */ }
    if (p && memory.sound(p, this.info.buttons)) return p;
    p = stored && this.#valid(stored) ? stored.slice() : new Uint8Array(this.info.size).fill(0xff);
    memory.setFactory(p, this.info.buttons);
    return p;
  }
  // Egyszerre egy művelet: mentés, visszaállítás vagy fényküldés közben a többi vár a sorára
  exclusive(job) {
    const run = (this.ops ?? Promise.resolve()).then(job);
    this.ops = run.catch(() => {});
    return run;
  }
  // Bezárás előtt megvárja a futó írást, különben félbemaradna a memória
  async close() {
    await Promise.race([this.ops, new Promise((done) => setTimeout(done, 5000))]);
    this.device.removeEventListener('inputreport', this.onReport);
    if (this.device.opened) await this.device.close();
  }

  #root(id) { return this.#request(0, 0, [id >> 8, id & 255]).then((b) => b[0]); }
  // once: írásnál tilos megismételni, mert ugyanaz az adat kétszer kerülne be, és elcsúszna a memória
  call(name, fn, params = [], once = false) {
    const feature = this.index[name];
    if (!feature) return Promise.reject(new MouseError('Ezt az egered nem tudja.'));
    return this.#request(feature, fn, params, once);
  }
  #request(feature, fn, params, once = false) {
    const run = this.queue.then(async () => {
      const packet = new Uint8Array(19), call = (fn << 4) | (this.ticket = (this.ticket % 15) + 1); // minden kérés saját sorszámot kap: egy késve érkező válasz nem kerülhet a következő helyére
      packet.set([WIRED, feature, call]); packet.set(params, 3); this.sent = [...this.sent.slice(-5), (feature << 8) | call];
      for (let attempt = 0; ; attempt++) {
        let timer;
        const reply = new Promise((done) => { timer = setTimeout(() => done(null), once ? this.timeout * 5 : this.timeout); this.waiting = { feature, call, done }; });
        let r;
        try {
          try { await this.#push(packet); } catch (e) {
            if (once || attempt >= 3 || !this.device.opened) throw e; // memóriaírást nem ismétel, azt az egész szakasz újrakezdése javítja
            await new Promise((done) => setTimeout(done, 30 * (attempt + 1))); continue;
          }
          r = await reply;
        } finally { clearTimeout(timer); this.waiting = null; }
        if (r?.data) return r.data;
        if (once || attempt >= 3 || (r && r.error !== 8) || (!r && attempt >= 1)) throw new MouseError(r ? `Az egér elutasította a kérést (${feature}/${fn}, hiba ${r.error}).` : 'Az egér nem válaszolt.');
        await new Promise((done) => setTimeout(done, 40)); // foglalt: kicsit később újra
      }
    });
    this.queue = run.catch(() => {});
    return run;
  }

  // Egy soha be nem fejeződő küldés az egész sort megállítaná
  async #push(packet) {
    let timer;
    try { await Promise.race([this.device.sendReport(LONG, packet), new Promise((_, no) => { timer = setTimeout(() => no(new MouseError('Az egér nem veszi át az adatot.')), this.timeout * 4); })]); } finally { clearTimeout(timer); }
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
  // Hibásnak csak akkor hiszi, ha kétszer egymás után ugyanazt a rossz tartalmat olvassa. Bizonytalan olvasásból sosem lesz írás.
  async #readSure(sector, good) {
    let before = await this.#readSector(sector);
    for (let i = 0; i < 4; i++) {
      if (good(before)) return before;
      await new Promise((done) => setTimeout(done, 60));
      const again = await this.#readSector(sector);
      if (again.every((v, j) => v === before[j])) return again;
      before = again;
    }
    throw new MouseError('Az egér memóriáját most nem tudom megbízhatóan kiolvasni, ezért nem nyúlok hozzá. Dugd át másik USB-csatlakozóba.');
  }
  async #writeSector(sector, data) {
    this.wrote = true;
    const size = data.length, sum = crc16(data, size - 2);
    data[size - 2] = sum >> 8; data[size - 1] = sum & 255;
    // Hiba esetén elölről kezdi az egészet, soha nem folytatja félbehagyott írás közepén
    let last = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await this.call('memory', 6, [sector >> 8, sector & 255, 0, 0, size >> 8, size & 255], true);
        for (let at = 0; at < size; at += 16) await this.call('memory', 7, data.subarray(at, at + 16), true);
        await this.call('memory', 8, [], true);
        const back = await this.#readSector(sector);
        if (back.every((v, i) => v === data[i])) return;
        last = new MouseError('Az egér memóriájába írt adat visszaolvasva eltér.');
      } catch (e) { last = e; }
      await new Promise((done) => setTimeout(done, 150));
    }
    throw last;
  }
  // Az egész profilt írja, visszaolvasással ellenőrzi, majd életbe lépteti.
  saveProfile(profile) { return this.exclusive(() => { if (this.stopped) throw new MouseError('Az egér visszaállítása folyik.'); return this.#save(profile); }); }
  async #save(profile) {
    if (!this.info) throw new MouseError('Ennek az egérnek a memóriáját nem ismerem.');
    if (!memory.usable(profile, this.info.buttons)) throw new MouseError('Maradjon legalább egy bal és egy jobb kattintás a gombokon, különben nem tudnád használni az egeret.');
    const old = this.used ? this.profile.slice() : null;
    try {
      await this.#writeSector(this.sector, profile.slice());
      if (!this.used) {
        const fine = this.#valid(this.directory), dir = fine ? this.directory.slice() : new Uint8Array(this.info.size).fill(0xff);
        dir.set([0, this.sector, 1, 0], (this.sector - 1) * 4);
        if (!fine || dir.some((v, i) => i < dir.length - 2 && v !== this.directory[i])) await this.#writeSector(0, dir); // az ép tartalomjegyzéket nem írja újra
      }
      // Az egér a működő memóriájából dolgozik, és ugyanannak a profilnak a kiválasztására nem olvassa újra a tároltat.
      // Egy pillanatra szoftveres módba, majd vissza: ettől biztosan az új DPI-listát és gombokat tölti be.
      await this.call('memory', 1, [2]); this.onboard = false;
      await this.call('memory', 1, [ONBOARD]);
      await this.call('memory', 3, [0, this.sector]);
      await this.reload();
      if (!this.onboard || this.damaged || !this.used) throw new MouseError('Az egér nem vette át a mentett beállítást.');
    } catch (e) {
      // Bármelyik lépés bukik el: visszateszi az előzőt, és ha az sem megy, szoftveres módra vált, ahol a gombok alapból működnek
      try { if (!old) throw e; await this.#writeSector(this.sector, old); await this.call('memory', 1, [ONBOARD]); await this.reload(); if (this.damaged || !this.used) throw e; } catch { await this.#unmute().catch(() => {}); await this.call('memory', 1, [2]).catch(() => {}); this.onboard = false; }
      throw e;
    }
  }
  // A G HUB után szoftveres módban maradt egeret visszaadja a saját memóriájának. Nem ír semmit.
  wake() { return this.exclusive(() => this.#wake()); }
  async #wake() {
    if (!this.info || this.onboard || this.damaged) return;
    await this.call('memory', 1, [ONBOARD]); await this.reload();
  }
  // A G HUB a gombokat magán az egéren némítja el (0-s kód), hogy ő küldje a kattintást. Ha leáll, így marad.
  // Visszaadja a gombokat; igaz, ha volt mit.
  async #unmute() {
    if (!this.index.spy) return false;
    const [count] = await this.call('spy', 0), n = Math.min(16, count);
    await this.call('spy', 2);
    if (!n || (await this.call('spy', 3)).subarray(0, n).every((v) => v)) return false;
    await this.call('spy', 4, Array.from({ length: n }, (_, i) => i + 1));
    if (!(await this.call('spy', 3)).subarray(0, n).every((v) => v)) throw new MouseError('Az egér gombjait nem sikerült visszakapcsolni. Húzd ki, várj 10 másodpercet, és dugd vissza.');
    return true;
  }
  // Rendbe teszi az egeret, hogy bármilyen program nélkül is működjön. Visszaadja, mit kellett javítani.
  heal() { return this.exclusive(async () => {
    const done = [];
    if (await this.#unmute()) done.push('gombok');
    if (!this.info) { if (this.index.memory && (await this.call('memory', 2))[0] !== ONBOARD) { await this.call('memory', 1, [ONBOARD]); done.push('mód'); } return done; }
    if (!this.onboard) { await this.call('memory', 1, [ONBOARD]); await this.reload(); done.push('mód'); } // csak most derül ki, melyik profilja él
    if (this.damaged || !this.used) { if (this.raw) this.onRepair?.(this.raw); await this.#reset(); done.push('memória'); }
    if (!this.onboard || this.damaged || !this.used) throw new MouseError('Az egér memóriáját nem sikerült megjavítani. Küldd el a hibakeresési adatokat.');
    return done;
  }); }
  // Vészhelyzetre: gyári gombok, DPI és fény, minden korábbi állapotból
  factoryReset() { return this.exclusive(() => this.#reset()); }
  async #reset() {
    await this.#release().catch(() => {});
    await this.#unmute().catch(() => {});
    if (!this.info) { if (this.index.memory) await this.call('memory', 1, [ONBOARD]); return; }
    const p = await this.#factoryProfile(null); memory.setFactory(p, this.info.buttons);
    this.directory = await this.#readSector(0).catch(() => this.directory);
    this.used = false; this.onboard = false; // a tartalomjegyzéket is ellenőrzi, és a módot is biztosan beállítja
    await this.#save(p);
  }
  currentDpi() { return this.exclusive(async () => be(await this.call('dpi', 2, [0]), 1)); }
  setDpiLevel(i) { return this.call('memory', 12, [i]); }

  /* ---------- Fény ---------- */
  // 3: a program vezérel; 7: az effektek, a pihenés és a tárolt fény is a programé, így az egér magától nem nyúl hozzá
  async takeLights() {
    this.claimedAt = Date.now(); const before = this.losses;
    if (this.index.effects) {
      await this.call('effects', 5, [1, 3, 7]);
      if (!this.seen && !this.blind) try { if ((await this.call('effects', 5, [0]))[1] === 3) this.seen = true; } catch { this.blind = true; } // ez a változat nem árulja el, ki vezérli
    }
    this.owned = this.losses === before; this.lastZones = null; // ha közben DPI-t váltottál, újra át kell venni
  }
  // Ír-e mostanában más program is a fényre
  get contested() { const now = Date.now(); return this.intruders.filter((t) => now - t < 8000).length >= 3; }
  releaseLights() { return this.exclusive(() => this.#release()); }
  async #release() { this.owned = false; if (this.index.effects) await this.call('effects', 5, [1, 0, 0]); }
  // Az egér magától is visszaveheti a fényét: olyankor a színeket elfogadja, de nem mutatja. Igaz, ha ez történt.
  checkLights() { return this.exclusive(async () => {
    if (this.blind && this.owned && Date.now() - this.claimedAt > 10000) { await this.takeLights(); return 'again'; } // nem árulja el, ezért időnként biztosra megy
    if (!this.owned || this.stopped || !this.index.effects || this.blind) return null; // nem kérdezett semmit
    if ((await this.call('effects', 5, [0]))[1] === 3) { this.seen = true; return false; }
    if (!this.seen) { this.blind = true; return false; } // ez a változat nem árulja el, ki vezérli
    this.owned = false; return true;
  }); }
  // stopped: visszaállítás után már nem veszi át újra a fényt
  setEffect(light) { return this.exclusive(() => (this.stopped ? undefined : this.#effect(light))); }
  setZones(colors) { return this.exclusive(() => (this.stopped ? undefined : this.#zones(colors))); }
  async #effect(light) { if (!this.owned) await this.takeLights(); await this.call('effects', 1, effectParams(light)); }
  // Három zóna: bal, közép, jobb
  async #zones(colors) {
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
