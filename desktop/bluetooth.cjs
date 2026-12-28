// Bluetooth-logika: a natív hívásokból megbízható műveleteket rak össze. A hívásokat paraméterként kapja, így eszköz nélkül is tesztelhető.
const MUSIC = 0, CALL = 1, REMOTE = 2, INPUT = 3; // szolgáltatások sorrendje a natív modulban
const ACTIVE = 1, ALREADY = [0, 0x80070057]; // a második: már eleve abban az állapotban volt
const rows = (t) => String(t).split('\n').filter(Boolean).map((l) => l.split('\t'));

class BtError extends Error { constructor(code, message) { super(message); this.code = code; } }
const FAIL = {
  radio: 'Nem látok bekapcsolt Bluetooth-adaptert ezen a gépen.',
  silent: 'A fejhallgató nem válaszol. Kapcsold be, tedd közelebb, és nézd meg, nem a telefonodhoz csatlakozik-e éppen.',
  service: 'A fejhallgató szolgáltatásait a Windows most nem engedte visszakapcsolni. Az Arclight a következő csatlakozáskor vagy indításkor újra megpróbálja. Ha úgy sem megy, indítsd újra a gépet.',
  unpaired: 'Ez az eszköz nincs párosítva. Tedd párosítás módba, keresd meg, és párosítsd.',
};
const PAIR = { 258: 'Az eszköz nem válaszolt időben. Tedd újra párosítás módba.', 1223: 'A párosítás megszakadt.', 1244: 'Az eszköz elutasította a párosítást. Tedd újra párosítás módba, és próbáld még egyszer.', 21: FAIL.radio, 1167: 'Az eszköz nem érhető el. Tedd közelebb, és párosítás módba.' };

// Az osztálykódból: mi ez az eszköz
const PAD = /^(dualsense|dualshock|wireless controller|xbox|pro controller|8bitdo)/i; // ha a Windows nem adja meg a fajtáját
function kindOf(cls) {
  const major = (cls >> 8) & 31, minor = (cls >> 2) & 63;
  if (major === 4) return [1, 2, 6].includes(minor) ? 'headset' : [5, 7, 8, 10].includes(minor) ? 'speaker' : 'audio';
  if (major === 5 && [1, 2].includes(minor & 15)) return 'gamepad'; // botkormány vagy játékvezérlő
  return { 1: 'computer', 2: 'phone', 5: 'input' }[major] ?? 'other';
}

class Bluetooth {
  // unified: a Windows 11 egyetlen kimenetet ad a fejhallgatónak; a 10-es külön zenei és telefonos minőségűt.
  // store: ide jegyzi fel, melyik szolgáltatást kapcsolta ki átmenetileg, hogy leállás után is visszakapcsolhassa.
  constructor(api, { sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, unified = false, store = { kept: {}, read() { return this.kept; }, write(o) { this.kept = o; } }, onCode = () => {}, onStage = () => {} } = {}) {
    Object.assign(this, { api, now, unified, store, onCode, onStage, aborted: false, skipped: false, cancelled: false, mono: new Set(), missed: new Map(), restoring: false }); let stop; const stopped = new Promise((r) => { stop = r; });
    this.abort = () => { this.aborted = true; stop(); }; this.sleep = (ms) => (this.aborted ? Promise.resolve() : Promise.race([sleep(ms), stopped]));
    this.lines = []; this.started = now(); this.chain = Promise.resolve(); }
  log(text) { this.lines.push(`${((this.now() - this.started) / 1000).toFixed(1).padStart(7)}  ${text}`); if (this.lines.length > 400) this.lines.shift(); }
  // Egyszerre csak egy művelet: két párhuzamos csatlakozás egymást bontaná
  one(job) { const run = this.chain.then(() => { if (this.aborted) throw new BtError('quit', 'A program épp kilép.'); return job(); }); this.chain = run.catch(() => {}); return run; }

  adapter() { const [a] = rows(this.api.radio()); return a ? { address: a[0], maker: Number(a[1]), name: a[2] ?? '' } : null; }
  // Az eszközök a hozzájuk tartozó hangvégpontokkal és töltöttséggel
  list(rounds = 0) {
    const nodes = rows(this.api.nodes()), ends = rows(this.api.endpoints()).map(([id, flow, state, bt, main, box, name]) => ({ id, mic: flow === '1', live: Number(state) === ACTIVE, bt: bt !== '0', call: bt === '2', main: main === '1', box, name }));
    const devices = rows(this.api.devices('', rounds)).map(([addr, cls, connected, known, paired, services, name]) => {
      const boxes = new Set(nodes.filter(([id]) => id.toUpperCase().includes(addr.toUpperCase())).map((n) => n[1]).filter(Boolean)), levels = nodes.filter((n) => boxes.has(n[1])).map((n) => Number(n[2])).filter((v) => v >= 0);
      boxes.delete('{00000000-0000-0000-FFFF-FFFFFFFFFFFF}'); // ez maga a számítógép
      const mine = ends.filter((e) => boxes.has(e.box)), on = Number(services), all = mine.filter((e) => !e.mic), away = this.store.read()[addr], // amit mi kapcsoltunk ki átmenetileg
        phone = all.length > 0 && all.every((e) => e.call) && !(on & 1) && !away?.includes(MUSIC), // csak telefonos hangot tudó fejhallgató
        out = all.filter((e) => !e.call || phone || (this.unified && all.length === 1)), live = out.find((e) => e.live);
      const base = kindOf(Number(cls)), kind = ['other', 'input'].includes(base) && PAD.test(name ?? '') ? 'gamepad' : base === 'other' && (on & 3 || mine.length) ? 'audio' : base;
      return { addr, hid: !!(on & 8), name: (name || '').trim() || addr.replace(/(..)(?=.)/g, '$1:').toUpperCase(), kind, connected: connected === '1', paired: paired === '1', known: known === '1', battery: connected === '1' && levels.length ? Math.max(...levels) : null,
        music: !!(on & 1), calls: !!(on & 2), ready: !!live, out: live?.id ?? '', main: out.some((e) => e.main), here: all.some((e) => e.main), made: out.length > 0, ends: mine };
    });
    return { devices, ends };
  }
  snapshot() {
    const adapter = this.adapter();
    // Ha megjelent az adapter, a háttérben pótolja, ami félbemaradt
    if (adapter && !this.restoring && Object.keys(this.store.read()).length) { this.restoring = true; this.restore().catch(() => {}).finally(() => { this.restoring = false; }); }
    const power = adapter ? 1 : this.api.power('', 0), { devices, ends } = adapter ? this.list() : { devices: [], ends: rows(this.api.endpoints()).map((e) => ({ id: e[0], mic: e[1] === '1', main: e[4] === '1', name: e[6], bt: e[3] !== '0' })) };
    return { adapter, power, devices: devices.filter((d) => d.paired || d.known), output: ends.find((e) => !e.mic && e.main) ?? null };
  }
  find(addr) { return this.list().devices.find((d) => d.addr === addr) ?? null; }
  async until(addr, test, ms) { const end = this.now() + ms; for (;;) { const d = this.find(addr); if (d && test(d)) return d; if (this.now() >= end || this.aborted) return null; await this.sleep(400); } }
  need() { if (!this.adapter()) throw new BtError('radio', FAIL.radio); }

  /* ---------- Átmenetileg kikapcsolt szolgáltatások ---------- */
  #services(addr, calls) { return [...(this.mono.has(addr) ? [] : [MUSIC]), ...(calls ? [CALL] : [])]; }
  #off(addr, services) {
    const all = this.store.read(), list = [...new Set([...(all[addr] ?? []), ...services])]; this.store.write({ ...all, [addr]: list }); // előbb feljegyzi, csak utána kapcsol
    services = services.filter((s) => this.find(addr)?.[s === MUSIC ? 'music' : 'calls'] ?? true);
    this.log(`ki: ${services.map((s) => `${s}:${this.api.service(addr, s, 0) >>> 0}`).join(', ')}`);
  }
  // Mindent visszakapcsol, amit kikapcsolt. Ami nem megy, az feljegyezve marad, és a következő alkalommal újra megpróbálja.
  async #on(addr) {
    let left = [...(this.store.read()[addr] ?? [])]; if (!left.length) return true;
    for (let i = 0; i < 3 && left.length; i++) { if (i) await this.sleep(1000); left = left.filter((s) => { const code = this.api.service(addr, s, 1) >>> 0; this.log(`be: ${s}:${code}`); return !ALREADY.includes(code); }); }
    const all = this.store.read(); delete all[addr]; if (left.length) all[addr] = left; this.store.write(all);
    return !left.length;
  }
  restore() { return this.one(async () => {
    let all = true;
    for (const addr of Object.keys(this.store.read())) {
      if (!this.adapter()) return false;
      const d = this.find(addr), tries = (this.missed.get(addr) ?? 0) + 1;
      this.log(`Félbemaradt javítás pótlása: ${addr}`);
      if (d?.paired && await this.#on(addr)) { this.missed.delete(addr); continue; }
      // Indulás után az eszközlista még üres lehet: csak akkor felejti el, ha biztosan nincs párosítva, vagy sokadszorra sem megy
      this.missed.set(addr, tries);
      if ((d && !d.paired) || tries >= 20) { const kept = this.store.read(); delete kept[addr]; this.store.write(kept); this.missed.delete(addr); } else all = false;
    }
    return all;
  }); }

  search(seconds = 10) { return this.one(async () => { this.need(); this.log(`Keresés ${seconds} mp-ig`); const { devices } = this.list(Math.max(1, Math.round(seconds / 1.28))); this.log(`Talált eszközök: ${devices.map((d) => `${d.name} (${d.kind}${d.paired ? ', párosítva' : ''})`).join(', ') || 'semmi'}`); return devices; }); }

  // Csatlakozás három, egyre erősebb módszerrel. Sikernek az számít, ha a hangkimenet is él.
  // gentle: háttérben, magától indulva csak a hangmeghajtót kéri, a szolgáltatásokhoz nem nyúl
  connect(addr, { makeDefault = true, gentle = false } = {}) { return this.one(() => this.#connect(addr, makeDefault, gentle)); }
  async #connect(addr, makeDefault, gentle = false) {
    this.need(); await this.#on(addr);
    let d = this.find(addr); if (!d?.paired) throw new BtError('unpaired', FAIL.unpaired);
    this.log(`Csatlakozás: ${d.name}`);
    if (!d.ready) {
      if (!d.music && !gentle && !this.mono.has(addr)) { const code = this.api.service(addr, MUSIC, 1) >>> 0; this.log(`A zene szolgáltatás ki volt kapcsolva, bekapcsolom: ${code}`); if (code === 1060) this.mono.add(addr); else d = await this.until(addr, (x) => x.made, 9000) ?? this.find(addr) ?? d; }
      let ok = d.ready ? d : null;
      for (let i = 1; i <= 2 && !ok; i++) {
        const codes = d.ends.filter((e) => !e.live).map((e) => (this.api.link(e.id, 1) >>> 0).toString(16)); this.log(`${i}. kérés a hangmeghajtónak: ${codes.join(', ') || 'nincs végpont'}`);
        ok = await this.until(addr, (x) => x.ready, codes.length ? 7000 : 500); if (!ok) d = this.find(addr) ?? d;
      }
      if (!ok && !gentle && !this.aborted) { // a szolgáltatások újraindítása új kapcsolatot épít, és a beragadt állapotot is törli
        this.log('Szolgáltatások újraindítása'); let back = false;
        try { this.#off(addr, this.#services(addr, d.calls)); await this.sleep(1200); } finally { back = await this.#on(addr); }
        if (!back) throw new BtError('service', FAIL.service);
        ok = await this.until(addr, (x) => x.ready, 5000);
        if (!ok) { d = this.find(addr) ?? d; d.ends.filter((e) => !e.live).forEach((e) => this.api.link(e.id, 1)); ok = await this.until(addr, (x) => x.ready, 8000); }
      }
      if (!ok) { this.log('Nem sikerült'); throw new BtError('silent', FAIL.silent); }
      d = ok;
    }
    this.log('Csatlakozva');
    if (makeDefault && !d.main) this.output(d.out);
    return this.find(addr) ?? d;
  }
  disconnect(addr, back) { return this.one(async () => {
    this.need(); const d = this.find(addr); if (!d) return null;
    const from = d.ends.find((e) => !e.mic && e.main)?.id; if (back && d.here) this.output(back); // előbb a hang megy vissza, hogy ne szakadjon meg
    for (const e of d.ends.filter((x) => x.live)) this.log(`Leválasztás: ${(this.api.link(e.id, 0) >>> 0).toString(16)}`);
    const off = await this.until(addr, (x) => !x.ready, 6000); this.log(off ? 'Leválasztva' : 'Még él a kapcsolat');
    if (!off && !this.aborted) { if (back && from) this.output(from); throw new BtError('busy', 'A fejhallgatót nem sikerült leválasztani. Lehet, hogy egy program még használja. Próbáld újra, vagy kapcsold ki.'); }
    return off ?? this.find(addr);
  }); }
  output(id) { if (!id) return false; const code = this.api.setDefault(id) >>> 0; this.log(`Alapértelmezett kimenet: ${code ? `hiba ${code.toString(16)}` : 'átállítva'}`); return code === 0; }

  async #pairOnce(addr) {
    const started = this.api.pair(addr) >>> 0; if (started) return started;
    for (let shown = -1, end = this.now() + 90000; this.now() < end && !this.aborted; await this.sleep(200)) {
      const [busy, code, key, digits = 6] = this.api.pairState().split('\t').map(Number);
      if (key >= 0 && key !== shown) { shown = key; this.log('Kódot kér az eszköz'); this.onCode(String(key).padStart(digits, '0')); }
      if (!busy) return code >>> 0;
    }
    return 258;
  }
  pair(addr) { return this.one(async () => {
    this.need(); this.log(`Párosítás: ${addr}`);
    let code = await this.#pairOnce(addr);
    if ((code === 1244 || code === 258) && !this.aborted) { this.log(`Első próba: ${code}, újra`); await this.sleep(1500); code = await this.#pairOnce(addr); }
    if (code && code !== 259) { this.log(`Párosítási hiba: ${code}`); throw new BtError('pair', PAIR[code] ?? `A párosítás nem sikerült (${code}). Tedd újra párosítás módba, és próbáld még egyszer.`); }
    const d = await this.until(addr, (x) => x.paired, 6000); if (!d) throw new BtError('pair', PAIR[1244]);
    if (d.kind === 'input') { this.log(`Beviteli eszköz bekapcsolása: ${this.api.service(addr, INPUT, 1)}`); return this.find(addr); }
    if (!['headset', 'speaker', 'audio'].includes(d.kind)) return d;
    for (const s of [MUSIC, CALL, REMOTE]) this.log(`Szolgáltatás ${s}: ${this.api.service(addr, s, 1)}`);
    await this.until(addr, (x) => x.made, 15000); // a Windows ilyenkor telepíti a meghajtót
    try { return await this.#connect(addr, true); } catch (e) { return { ...(this.find(addr) ?? d), failed: e.message }; } // a párosítás ettől még sikerült
  }); }
  /* ---------- Játékvezérlők ----------
     A PS4-kontroller fordítva működik, mint a fejhallgató: mindig ő hívja a gépet, és csak az utolsó gazdagépét jegyzi meg.
     Ezért ha a párosítás hibás (a kontroller kezdeményezte), vagy közben PS4-hez kapcsolódott, a gépről nem lehet visszahívni:
     a régi bejegyzést törölni kell, és párosítás módban a gépnek kell őt hívnia. Ezt végzi el egy menetben. */
  cancel() { this.cancelled = true; }
  skip() { this.skipped = true; }
  async #padUntil(test, ms) { const end = this.now() + ms; for (;;) { const got = test(); if (got || this.now() >= end || this.aborted || this.cancelled || this.skipped) return got || null; await this.sleep(400); } }
  #stop() { if (this.cancelled || this.aborted) throw new BtError('cancel', 'Megszakítva.'); }
  // addr nélkül az első párosítás módban lévő kontrollert veszi fel. lastAdapter: melyik adapterrel párosították utoljára
  pad(addr, lastAdapter) { return this.one(async () => {
    this.cancelled = this.skipped = false; this.need();
    const mine = this.adapter().address, live = (a) => { const x = this.find(a); return x?.paired && x.connected && x.hid ? x : null; }; let d = addr ? this.find(addr) : null;
    this.log(`Kontroller: ${d ? `${d.name}, párosítva: ${d.paired}, bevitel: ${d.hid}, kapcsolat: ${d.connected}` : 'új'}`);
    if (d?.paired && !(lastAdapter && lastAdapter !== mine)) {
      if (d.connected) { this.log(`Beragadt kapcsolat bontása: ${this.api.drop(addr) >>> 0}`); await this.sleep(1500); } // a Windows a kikapcsoltat is élőnek hiheti
      if (!this.find(addr)?.hid) this.log(`Bevitel szolgáltatás bekapcsolása: ${this.api.service(addr, INPUT, 1) >>> 0}`);
      this.onStage('ps'); const back = await this.#padUntil(() => live(addr), 15000); this.#stop();
      if (back) { this.log('Magától visszajött'); return { ...back, adapter: mine }; }
    }
    // Ha közben másik kontroller is játszik, ritkábban és rövidebben keres, mert a keresés lefoglalja a rádiót
    const busy = () => this.list().devices.some((x) => x.kind === 'gamepad' && x.connected);
    this.skipped = false;
    if (d) { const code = this.api.remove(addr) >>> 0; this.log(`Hibás párosítás törlése: ${code}`); await this.sleep(800); }
    for (let round = 0; round < 3; round++) {
      this.onStage('share'); let found = null;
      for (const end = this.now() + 90000; !found && this.now() < end; await this.sleep(busy() ? 1500 : 300)) { this.#stop(); found = this.list(busy() ? 2 : 3).devices.find((x) => !x.paired && x.kind === 'gamepad' && (!addr || x.addr === addr)); }
      if (!found) throw new BtError('silent', 'Nem találtam párosítás módban lévő kontrollert. Tartsd nyomva egyszerre a Share és a PS gombot, amíg a fénysávja gyorsan, duplán nem villog. Ha a közelben van a PS4, áramtalanítsd, mert magához kapcsolhatja.');
      this.onStage('pair'); this.log(`Megvan: ${found.name}`);
      const code = await this.#pairOnce(found.addr); this.log(`Párosítás a gépről: ${code}`); this.#stop();
      const on = [0, 259].includes(code) ? this.api.service(found.addr, INPUT, 1) >>> 0 : -1; this.log(`Bevitel szolgáltatás: ${on}`);
      if (on !== -1) { d = await this.#padUntil(() => live(found.addr), 20000); this.#stop(); if (d) { this.log('Kész'); return { ...d, adapter: mine }; } }
      this.api.remove(found.addr); await this.sleep(1000); addr = found.addr; // félkész bejegyzés nem maradhat, mert az okozza a hibát
    }
    throw new BtError('pair', 'A kontroller háromszor sem épített fel kapcsolatot. Kapcsold ki (a PS gomb 10 másodperces nyomva tartásával), vidd közelebb, és próbáld újra. Ha így sem megy, a gép Bluetooth-adaptere nem bírja jól a kontrollert: egy külön USB-s adapter szokott segíteni.');
  }); }
  // A fénysáv színe. Hamis, ha a kontroller beviteli eszköze még nem jelent meg, vagy más program fogja
  padColor(addr, rgb) { return this.one(async () => { const code = this.api.padColor(addr, rgb) >>> 0; this.log(`Fénysáv ${addr.slice(-4)}: ${code || 'rendben'}`); return code === 0; }); }
  off(addr) { return this.one(async () => { this.need(); const code = this.api.drop(addr) >>> 0; this.log(`Kikapcsolás: ${code}`); if (code && code !== 1167) throw new BtError('off', `Nem sikerült kikapcsolni (${code}). Tartsd nyomva a PS gombot 10 másodpercig.`); await this.until(addr, (x) => !x.connected, 5000); return true; }); }
  forget(addr) { return this.one(async () => { const code = this.api.remove(addr) >>> 0, kept = this.store.read(); if (!code || code === 1168) { delete kept[addr]; this.store.write(kept); } this.log(`Elfelejtés: ${code}`); if (code && code !== 1168) throw new BtError('remove', `Nem sikerült eltávolítani (${code}).`); return true; }); }
  // Csak zene: kihangosító nélkül a Windows nem tud a rossz minőségű „telefonos” hangra váltani
  calls(addr, on) { return this.one(async () => { this.need(); const code = this.api.service(addr, CALL, on ? 1 : 0) >>> 0; this.log(`Mikrofon ${on ? 'be' : 'ki'}: ${code}`); if (!ALREADY.includes(code) && code !== 1060 && code !== 87) throw new BtError('service', `Nem sikerült átállítani (${code}).`); { const kept = this.store.read(); if (kept[addr]) { kept[addr] = kept[addr].filter((s) => s !== CALL); if (!kept[addr].length) delete kept[addr]; this.store.write(kept); } } // a mostani választás számít, nem a régi feljegyzés
    await this.sleep(800); return this.find(addr); }); }
  power(on) { return this.one(async () => { const s = this.api.power('', on ? 1 : 2); this.log(`Bluetooth ${on ? 'be' : 'ki'}: ${s}`); if (on && s !== 1) throw new BtError('radio', s === 0 ? FAIL.radio : 'A Bluetooth-t nem sikerült bekapcsolni. Nézd meg, nincs-e repülőgép mód vagy külön kapcsoló a gépen.'); await this.sleep(on ? 1500 : 300); return this.snapshot(); }); }
  // Javítás: tiszta lappal épít új kapcsolatot, a párosítás megtartásával
  repair(addr) { return this.one(async () => {
    this.need(); const d = this.find(addr); if (!d?.paired) throw new BtError('unpaired', FAIL.unpaired);
    this.log(`Javítás: ${d.name}`); await this.#on(addr); const calls = this.find(addr)?.calls ?? d.calls;
    d.ends.filter((e) => e.live).forEach((e) => this.api.link(e.id, 0)); await this.sleep(800);
    if (this.aborted) throw new BtError('quit', 'A program épp kilép.');
    let back = false; try { this.#off(addr, this.#services(addr, calls)); await this.sleep(2500); } finally { back = await this.#on(addr); }
    if (!back) throw new BtError('service', FAIL.service);
    await this.until(addr, (x) => x.made, 15000);
    return this.#connect(addr, true);
  }); }

  // Hibakeresés: sorban végignézi, hol akad el. fix: mit lehet rajta egy gombbal javítani
  diagnose(addr) { return this.one(async () => {
    const out = [], add = (state, title, text, fix) => out.push({ state, title, text, ...(fix ? { fix } : {}) });
    const adapter = this.adapter(), power = adapter ? 1 : this.api.power('', 0);
    if (!adapter) { add('bad', 'Bluetooth-adapter', power === 2 ? 'Van adapter, de ki van kapcsolva.' : power === 3 ? 'A Windows letiltotta az adaptert.' : 'Nincs a gépben Bluetooth, vagy nincs hozzá illesztőprogram. Asztali géphez egy kis USB-s adapter is elég.', power === 2 ? 'power' : undefined); }
    else add('ok', 'Bluetooth-adapter', adapter.name || 'Működik.');
    const need = [['bthserv', 'Bluetooth-támogatás'], ['Audiosrv', 'Windows hang']], idle = ['BthAvctpSvc', 'BTAGService'].filter((n) => this.api.winService(n) === 1), stopped = need.filter(([n]) => this.api.winService(n) === 1);
    // A távvezérlés és a hangátjáró igény szerint indul, ezért az állásuk csak a naplóba kerül
    if (idle.length) this.log(`Most nem fut: ${idle.join(', ')}`);
    add(stopped.length && adapter ? 'warn' : 'ok', 'Windows-szolgáltatások', stopped.length && adapter ? `Áll: ${stopped.map((s) => s[1]).join(', ')}. Indítsd újra a gépet, ha a csatlakozás nem megy.` : 'Rendben futnak.');
    if (!adapter) return out;
    const d = addr ? this.find(addr) : null;
    if (!d) { add('warn', 'Fejhallgató', addr ? 'A kiválasztott fejhallgató már nincs a párosítottak között.' : 'Még nincs kiválasztott fejhallgató. Keresd meg, és párosítsd.', 'search'); return out; }
    if (!d.paired) { add('bad', 'Párosítás', FAIL.unpaired, 'search'); return out; }
    add('ok', 'Párosítás', `${d.name} párosítva van.`);
    if (!d.music && this.mono.has(d.addr)) add('ok', 'Hangminőség', 'Ez a fejhallgató csak telefonos hangot tud, zenéhez gyengébb.');
    else if (!d.music) add('bad', 'Zene szolgáltatás', 'Ki van kapcsolva, ezért nem lehet rajta zenét hallgatni.', 'repair');
    else if (!d.made) add('bad', 'Hangmeghajtó', 'A Windows nem készített hangkimenetet ehhez a fejhallgatóhoz.', 'repair');
    else add('ok', 'Zene szolgáltatás', 'Be van kapcsolva, és van hangkimenete.');
    if (!d.ready) add('bad', 'Kapcsolat', d.connected ? 'A fejhallgató látszik, de a hang nem épült fel.' : FAIL.silent, d.connected ? 'repair' : 'connect');
    else {
      add('ok', 'Kapcsolat', 'Él, a hang átmegy.');
      add(d.main ? 'ok' : 'warn', 'Hangkimenet', d.main ? 'A gép hangja a fejhallgatón szól.' : 'A gép hangja most máshol szól.', d.main ? undefined : 'output');
      if (d.battery === null) add('ok', 'Töltöttség', d.calls ? 'Ez a fejhallgató nem árulja el a Windowsnak.' : 'A „Csak zene” módban a fejhallgató nem küldi el.'); else add(d.battery <= 20 ? 'warn' : 'ok', 'Töltöttség', `${d.battery}%${d.battery <= 20 ? ', tedd töltőre' : ''}`);
    }
    if (d.calls) add('warn', 'Hangminőség', 'Ha egy program a fejhallgató mikrofonját használja, a zene tompa lesz. Ha van külön mikrofonod, kapcsold be a „Csak zene” módot.', 'music'); else add('ok', 'Hangminőség', '„Csak zene” módban van, a hang nem romolhat el.');
    out.forEach((x) => this.log(`[${x.state}] ${x.title}: ${x.text}`)); return out;
  }); }
}
module.exports = { Bluetooth, BtError, kindOf, FAIL };
