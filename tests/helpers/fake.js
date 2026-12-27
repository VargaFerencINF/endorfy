// Szimulált billentyűzet: ugyanazt a csomagformátumot érti, mint az igazi.
// Csak a tesztek használják.
import { FACTORY_CODES, MODELS } from '../../src/keyboard/models.js';

export class FakeDevice extends EventTarget {
  constructor({ productId = 0x76, model = 'thock', layout = 'ansi', delay = 0 } = {}) {
    super();
    Object.assign(this, { vendorId: 0x3299, productId, productName: 'Demó billentyűzet', opened: false, delay });
    this.size = 126;
    this.keymap = new Uint8Array(this.size * 3);
    this.ledmap = new Uint8Array(this.size).fill(0xff);
    const ids = new Set(MODELS[model][layout].keys.map((k) => k[0]));
    if (MODELS[model][layout].knob) [19, 20, 104].forEach((id) => ids.add(id));
    for (let id = 0; id < this.size; id++) {
      this.keymap.set(ids.has(id) ? FACTORY_CODES[id] : [0x20, 0, 0], id * 3);
      this.ledmap[id] = this.size - 1 - id; // szándékosan más sorrend, mint a mátrix
    }
    this.factory = this.keymap.slice();
    this.config = new Uint8Array(0x100);
    this.config.set([0, 1, 4, 2, 1, 255, 255, 0, 0]);
    this.config[0x14] = 1;
    this.colors = new Uint8Array(0x1400);
    this.live = null;
    this.macros = new Uint8Array(0x1000);
    this.log = [];
    this.writable = false;
  }
  async open() { this.opened = true; }
  async close() { this.opened = false; }

  async sendReport(id, data) {
    if (id !== 4 || data.length !== 63) throw new Error('Hibás riport');
    const p = new Uint8Array(data);
    let sum = 0;
    for (let i = 2; i < 63; i++) sum += p[i];
    if (p[0] !== (sum & 255) || p[1] !== sum >> 8) throw new Error('Hibás ellenőrző összeg');
    const [cmd, size, offset] = [p[2], p[3], p[4] | (p[5] << 8)];
    this.log.push({ cmd, size, offset });
    const reply = p.slice();
    const body = p.subarray(7, 7 + size);
    const read = (src) => reply.set(src.subarray(offset, offset + size), 7);
    const write = (dst) => { if (this.writable) dst.set(body, offset); else reply[6] = 1; };
    switch (cmd) {
      case 0x01: this.writable = true; break;
      case 0x02: this.writable = false; break;
      case 0x03: read(Uint8Array.of(0xaa, 0x55, 0, 1, 0, this.size, 0x10)); break;
      case 0x05: read(this.config); break;
      case 0x06: write(this.config); break;
      case 0x07: read(this.factory); break;
      case 0x09: write(this.keymap); break;
      case 0x0b: write(this.colors); break;
      case 0x12: (this.live ??= new Uint8Array(this.size * 3)).set(body, offset); break;
      case 0x13: this.live = null; break;
      case 0x15: write(this.macros); break;
      case 0x1b: read(this.ledmap); break;
      default: throw new Error(`Tiltott parancs: ${cmd}`);
    }
    setTimeout(() => {
      const e = new Event('inputreport');
      e.reportId = 4;
      e.data = new DataView(reply.buffer);
      this.dispatchEvent(e);
    }, this.delay);
  }
}
