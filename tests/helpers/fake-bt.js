// Szimulált Bluetooth: ugyanazokat a hívásokat adja, mint a desktop/bt.c. Az idő virtuális, így a percekig tartó esetek is azonnal lefutnak.
export class FakeBt {
  constructor({ radio = true, power = 1, split = false } = {}) { Object.assign(this, { split, fails: 0, key: -1, digits: 6, on: radio, state: power, time: 0, log: [], devs: new Map(), def: 'hangszoro', refuse: [] }); }
  add(addr, o = {}) { const d = { addr, name: 'WH-1000', cls: 0x240404, paired: true, services: 3, live: false, range: true, needLinks: 1, stuck: false, battery: 80, pairable: false, links: 0, ...o }; this.devs.set(addr, d); return d; }
  sleep = async (ms) => { this.time += ms; for (const d of this.devs.values()) if (d.due !== undefined && this.time >= d.due) { d.live = d.range; d.due = undefined; } };
  now = () => this.time;
  box(d) { return `{0000-${d.addr}}`; }
  radio() { return this.on ? '001122334455\t2\tPC-RADIO' : ''; }
  power(_, want) { if (want) { this.state = want; this.on = want === 1; } return this.state; }
  devices(_, rounds) { this.time += rounds * 1280; return [...this.devs.values()].filter((d) => d.paired || d.known || (rounds && d.pairable)).map((d) => [d.addr, d.cls, d.live ? 1 : 0, d.paired || d.known ? 1 : 0, d.paired ? 1 : 0, d.services, d.name].join('\t')).join('\n'); }
  nodes() { return [...this.devs.values()].filter((d) => d.paired).map((d) => `BTHENUM\\DEV_${d.addr.toUpperCase()}\\7&1\t${this.box(d)}\t-1\nBTHHFENUM\\X\\${d.addr}\t${this.box(d)}\t${d.battery ?? -1}`).join('\n'); }
  endpoints() {
    const out = [['hangszoro', 0, 1, 0, this.def === 'hangszoro' ? 1 : 0, '{pc}', 'Hangszóró']];
    for (const d of this.devs.values()) if (d.paired) { if (this.split && d.services & 2) out.push([`hf-${d.addr}`, 0, d.live || d.hfLive ? 1 : 8, 2, this.def === `hf-${d.addr}` ? 1 : 0, this.box(d), d.name]); if (d.services & 1) out.push([`zene-${d.addr}`, 0, d.live ? 1 : 8, 1, this.def === `zene-${d.addr}` ? 1 : 0, this.box(d), d.name]); if (d.services & 2) out.push([`mik-${d.addr}`, 1, d.live ? 1 : 8, 2, 0, this.box(d), d.name]); }
    return out.map((e) => e.join('\t')).join('\n');
  }
  link(id, want) { this.log.push(`link ${id} ${want}`); if (!want && this.holds) return 5; const d = this.devs.get(id.split('-')[1]); if (!d) return 0x80070490; if (!want) { d.live = false; if (this.def.endsWith(d.addr)) this.def = 'hangszoro'; return 0; } if (id.startsWith('zene')) d.links++; if (d.phone) d.hfLive = d.range; else if (!d.stuck && d.range && d.links >= d.needLinks) d.due = this.time + 1500; return 0; }
  service(addr, which, want) { this.log.push(`service ${which} ${want}`); const d = this.devs.get(addr), bit = 1 << which; if (which === 3) { if (want) d.services |= 8; else d.services &= ~8; if (want && d.host === 'pc' && d.paired && d.pairable) { d.pairable = false; d.due = this.time + 1500; } return 0; } if (which > 1) return 0; if (which === 0 && d.phone) return 1060; if (want && this.fails > 0) { this.fails--; return 5; } if (this.strict && !!(d.services & bit) === !!want) return 0x80070057; if (want) d.services |= bit; else { d.services &= ~bit; if (which === 0) { d.live = false; d.stuck = false; } } if (want && which === 0 && d.range && d.wake !== false) d.due = this.time + 2000; return 0; }
  // PS4-kontroller: ő hívja a gépet a PS gombra, de csak ha ez az utolsó gazdagépe, és a párosítás ép
  press(addr) { const d = this.devs.get(addr); if (d.host === 'pc' && d.paired && d.services & 8) d.live = true; }
  share(addr) { this.devs.get(addr).pairable = true; }
  // A beviteli eszköz kicsit később jelenik meg, mint a kapcsolat
  padColor(addr, rgb) { this.log.push(`color ${addr} ${rgb}`); const d = this.devs.get(addr); if (!d?.live || !(d.services & 8) || (d.slow = (d.slow ?? 1) - 1) >= 0) return 1168; d.color = rgb; return 0; }
  drop(addr) { this.log.push(`drop ${addr}`); this.devs.get(addr).live = false; return 0; }
  setDefault(id) { this.def = id; return 0; }
  pair(addr) { this.code = this.refuse.shift() ?? 0; const d = this.devs.get(addr); if (!this.code) { d.paired = true; d.services = 0; if (d.host) d.host = 'pc'; } return 0; }
  pairState() { return `0\t${this.code}\t${this.key}\t${this.digits}`; }
  remove(addr) { this.log.push(`remove ${addr}`); const d = this.devs.get(addr); if (d?.host) Object.assign(d, { paired: false, known: false, live: false, services: 0 }); else this.devs.delete(addr); return 0; }
  winService() { return 4; }
}
