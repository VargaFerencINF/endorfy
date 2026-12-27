// Zeneelemzés: 16 hangsáv és ütemfelismerés. Halk zenénél is kitölti a teljes tartományt.
import { clamp } from './color.js';

const BANDS = 16, SILENCE = 0.04;
const MIN_GAP = 0.34; // másodpercenként legfeljebb háromszor villan az egész billentyűzet, hogy ne legyen bántó

export class MusicAnalyser {
  constructor() { this.reset(); }
  reset() {
    this.bands = new Array(BANDS).fill(0);
    Object.assign(this, { beat: 0, count: 0, level: 0, ref: 0.25, before: null, usual: 0, last: -9, now: null });
  }
  // data: hangerő bájtonként (0..255), hz: egy bájtra eső frekvencia, now: idő mp-ben
  update(data, hz, now) {
    const dt = this.now === null ? 0.033 : Math.min(0.2, Math.max(0.001, now - this.now));
    this.now = now;
    const raw = this.bands.map((_, i) => {
      const from = Math.max(1, Math.floor((40 * 2 ** (i * 0.53)) / hz)), to = Math.max(from + 1, Math.ceil((40 * 2 ** ((i + 1) * 0.53)) / hz));
      let peak = 0;
      for (let b = from; b < to && b < data.length; b++) peak = Math.max(peak, data[b]);
      return peak / 255;
    });
    const top = Math.max(...raw), silent = top < SILENCE;
    this.ref = Math.max(0.15, top, this.ref * Math.exp(-dt / 6)); // a hangerőhöz igazodó érzékenység
    raw.forEach((v, i) => {
      const next = silent ? 0 : (v / this.ref) ** 2.2;
      this.bands[i] = next > this.bands[i] ? next : this.bands[i] + (next - this.bands[i]) * (1 - Math.exp(-dt / 0.09));
    });
    this.level = this.bands.reduce((a, b) => a + b, 0) / BANDS;
    // Ütem: a mély hangok (és kisebb súllyal az összes) hirtelen megugrása a szokásoshoz képest
    const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    const rise = this.before ? mean(raw.map((v, i) => Math.max(0, v - this.before[i]) * (i < 3 ? 3.7 : 0.4))) / this.ref : 0;
    if (!silent && rise > 0.05 + this.usual * 1.7 && now - this.last >= MIN_GAP) { this.last = now; this.count++; }
    this.usual += (rise - this.usual) * (1 - Math.exp(-dt / 0.8));
    this.before = raw;
    this.beat = silent ? 0 : clamp(Math.exp(-(now - this.last) / 0.17));
    return this;
  }
}

// Hullámforma -> hangerő sávonként, ugyanabban a 0..255 skálában, mint a böngésző elemzője
export function spectrum(samples, out) {
  const n = samples.length, re = new Float32Array(n), im = new Float32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n; i++) {
    let j = 0; for (let b = 0; b < bits; b++) j |= ((i >> b) & 1) << (bits - 1 - b);
    re[j] = samples[i] * (0.42 - 0.5 * Math.cos((2 * Math.PI * i) / n) + 0.08 * Math.cos((4 * Math.PI * i) / n));
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, step = (-2 * Math.PI) / size;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(step * k), s = Math.sin(step * k);
      for (let i = k; i < n; i += size) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, ((20 * Math.log10(Math.hypot(re[i], im[i]) / n + 1e-9) + 85) / 70) * 255));
  return out;
}
