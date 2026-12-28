// Szimulált G102 LIGHTSYNC. Csak a tesztek használják.
import { crc16 } from '../../src/mouse/protocol.js';
export class FakeMouse extends EventTarget {
  constructor({ productId = 0xc092, hostMode = false, empty = false, size = 255 } = {}) {
    super();
    Object.assign(this, { vendorId: 0x046d, productId, productName: 'G102 LIGHTSYNC Gaming Mouse', opened: false, collections: [{ usagePage: 0xff00, usage: 2 }], size, log: [], zones: {}, shown: null, control: 0, effect: null, mode: hostMode ? 2 : 1, active: 1, level: 1, writes: 0 });
    this.features = { 0x2201: 7, 0x8060: 11, 0x8071: 14, 0x8081: 18, 0x8100: 9, 0x8110: 10 };
    this.mapping = [1, 2, 3, 4, 5, 6]; this.spying = false; this.running = null;
    const seal = (b) => { const c = crc16(b, size - 2); b[size - 2] = c >> 8; b[size - 1] = c & 255; return b; };
    const profile = new Uint8Array(size).fill(0xff);
    profile.set([1, 1, 0, 0x90, 1, 0x20, 3, 0x40, 6, 0x80, 12, 0, 0]);
    [[0x80, 1, 0, 1], [0x80, 1, 0, 2], [0x80, 1, 0, 4], [0x80, 1, 0, 8], [0x80, 1, 0, 16], [0x90, 5, 0, 0]].forEach((b, i) => profile.set(b, 32 + i * 4));
    const dir = new Uint8Array(size).fill(0xff); dir.set([0, 1, 1, 0, 0xff, 0xff, 0, 0]);
    this.sectors = new Map([[0x0101, seal(profile.slice())], [0, empty ? new Uint8Array(size).fill(0xff) : seal(dir)], [1, empty ? new Uint8Array(size).fill(0xff) : seal(profile.slice())]]);
  }
  async open() { this.opened = true; }
  async close() { this.opened = false; }
  async sendReport(id, data) {
    if (id !== 0x11 || data.length !== 19) throw new Error('Hibás riport');
    const [dev, feature, call, ...p] = data, fn = call >> 4, out = new Uint8Array(19); out.set([dev, feature, call]);
    this.log.push([feature, fn]);
    if (this.dropReply?.(feature, fn)) { this.process(feature, fn, p, out); return; } // elvégzi, de a válasz elvész
    let error = this.process(feature, fn, p, out);
    if (error) { out.fill(0); out.set([dev, 0xff, feature, call, error]); }
    setTimeout(() => { const e = new Event('inputreport'); e.reportId = 0x11; e.data = new DataView(out.buffer); this.dispatchEvent(e); }, 0);
  }
  // Működik-e a két fő gomb, ahogy az igazi egéren?
  get clicks() { const b = this.sectors.get(this.active), n = this.size; if (this.mode !== 1) return this.mapping[0] === 1 && this.mapping[1] === 2; const dir = this.sectors.get(0); if (dir[2] !== 1 || crc16(dir, n - 2) !== ((dir[n - 2] << 8) | dir[n - 1])) return false; return crc16(b, n - 2) === ((b[n - 2] << 8) | b[n - 1]) && [1, 2].every((bit) => [0, 1, 2, 3, 4, 5].some((i) => b[32 + i * 4] === 0x80 && b[33 + i * 4] === 1 && b[35 + i * 4] === bit)); }
  // A DPI gomb megnyomása: magától jelzi, melyik fokozat él
  pressDpi(level) { this.level = level; const out = new Uint8Array(19); out.set([0xff, this.features[0x8100], 0x10, level]); const e = new Event('inputreport'); e.reportId = 0x11; e.data = new DataView(out.buffer); this.dispatchEvent(e); }
  // A DPI gomb az egér működő memóriájában lévő listán lépked; azt csak módváltáskor tölti be a tároltból
  loaded() { return this.running ??= this.sectors.get(this.active).slice(); }
  cycle() { const b = this.loaded(), n = [0, 1, 2, 3, 4].filter((i) => b[3 + i * 2] | b[4 + i * 2]).length; this.pressDpi((this.level + 1) % n); return b[3 + this.level * 2] | (b[4 + this.level * 2] << 8); }
  tell(...bytes) { const out = new Uint8Array(19); out.set([0xff, ...bytes]); const e = new Event('inputreport'); e.reportId = 0x11; e.data = new DataView(out.buffer); this.dispatchEvent(e); }
  // Egy másik program (LampArray) átszínezi; a vezérlés közben papíron nálunk marad
  rival(color) { this.shown = { 1: color, 2: color, 3: color }; this.tell(this.features[0x8081], 0x1c); this.tell(this.features[0x8081], 0x7c); }
  // Pihenés (0) vagy ébredés (1) jelzése, ahogy az igazi: nyolcszor egymás után
  async activity(kind) { for (let i = 0; i < 8; i++) { this.tell(this.features[0x8071], 0x00, kind); await new Promise((r) => { setTimeout(r, 20 * (i + 1)); }); } }
  // Ahogy a G HUB hagyja, ha leállítják: szoftveres mód, elnémított gombok
  hubLeft() { this.mode = 2; this.mapping = [0, 0, 0, 0, 0, 0]; this.spying = true; }
  process(feature, fn, p, out) {
    let error = 0; const reply = (b) => out.set(b, 3), f = this.features;
    if (feature === 0 && fn === 0) reply([f[(p[0] << 8) | p[1]] ?? 0]);
    else if (feature === f[0x8110]) { if (fn === 0) reply([6]); else if (fn === 1) this.spying = true; else if (fn === 2) this.spying = false; else if (fn === 3) reply(this.mapping); else if (fn === 4) this.mapping = p.slice(0, 6); else error = 7; }
    else if (feature === f[0x2201]) { if (fn === 1) reply([0, 0, 200, 0xe0, 50, 0x1f, 0x40]); else if (fn === 2) { const b = this.loaded(), at = 3 + this.level * 2; reply([0, b[at + 1], b[at]]); } else error = 7; }
    else if (feature === f[0x8060] && fn === 0) reply([0x8b]);
    else if (feature === f[0x8071] && fn === 5) { if (p[0] === 1) this.control = p[1]; else reply([0, this.control, 7]); } else if (feature === f[0x8071] && fn === 1) { if (this.control !== 3) error = 5; else this.effect = p; }
    else if (feature === f[0x8081] && fn === 1) { for (let i = 0; i < 16 && p[i] !== 0xff; i += 4) this.zones[p[i]] = p.slice(i + 1, i + 4); } else if (feature === f[0x8081] && fn === 7) { if (this.control === 3) this.shown = structuredClone(this.zones); }
    else if (feature === f[0x8100]) {
      const sector = (p[0] << 8) | p[1];
      if (fn === 0) reply([1, 2, 1, 1, 1, 6, 16, this.size >> 8, this.size & 255, 0, 0]);
      else if (fn === 1) { if (p[0] === 1 && this.mode !== 1) this.running = this.sectors.get(this.active).slice(); this.mode = p[0]; } else if (fn === 2) reply([this.mode]);
      else if (fn === 3) this.active = p[1]; else if (fn === 4) reply([0, this.active]);
      else if (fn === 5) { const at = (p[2] << 8) | p[3]; if (at > this.size - 16 || !this.sectors.has(sector)) error = 2; else reply(this.sectors.get(sector).subarray(at, at + 16)); }
      else if (fn === 6) { if (sector & 0x100) error = 5; else this.pending = { sector, data: [], count: (p[4] << 8) | p[5] }; }
      else if (fn === 7) this.pending.data.push(...p);
      else if (fn === 8) { this.sectors.set(this.pending.sector, Uint8Array.from(this.pending.data.slice(0, this.pending.count))); this.pending = null; this.writes++; }
      else if (fn === 12) this.level = p[0]; else error = 7;
    } else error = 6;
    return error;
  }
}
