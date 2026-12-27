// A telepítő képei: node scripts/make-installer-art.mjs (Playwright kell hozzá). 24 bites BMP, kétszeres felbontásban.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { MODELS } from '../src/keyboard/models.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage();
await mkdir('assets/telepito', { recursive: true });
const m = MODELS.thock.ansi, hue = (x, y) => `hsl(${165 + 120 * (0.7 * x + 0.5 * y)} 95% ${52 + 8 * Math.sin(x * 9 + y * 4)}%)`;
const board = m.keys.map(([, x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="${hue(x / m.w, y / m.h)}"/><rect x="${x + 1.6}" y="${y + 1.2}" width="${w - 3.2}" height="${h - 4.2}" rx="2.5" fill="#26272b"/>`).join('');
const mark = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2ff5b4"/><stop offset=".52" stop-color="#35a0ff"/><stop offset="1" stop-color="#b354ff"/></linearGradient></defs><rect x="1" y="1" width="22" height="22" rx="6" fill="url(#m)"/><path d="M8.6 6.500v11M16 6.500l-7 5.7 7 5.3" fill="none" stroke="#17181b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const kb = (w, blur) => `<svg width="${w}" viewBox="-12 -12 ${m.w + 24} ${m.h + 24}" style="${blur ? 'filter:blur(34px) saturate(1.4);opacity:.85;position:absolute;inset:0' : 'position:relative'}"><rect x="-12" y="-12" width="${m.w + 24}" height="${m.h + 24}" rx="12" fill="${blur ? 'none' : '#0d0e10'}"/>${board}</svg>`;
async function bmp(name, width, height, body) {
  await page.setViewportSize({ width, height }); await page.setContent(`<body style="margin:0;background:#17181b;overflow:hidden;width:${width}px;height:${height}px;position:relative">${body}</body>`);
  const png = (await page.screenshot()).toString('base64');
  const px = await page.evaluate(async ([src, w, h]) => { const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode(); const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(0, 0, w, h).data]; }, [png, width, height]);
  const row = Math.ceil((width * 3) / 4) * 4, out = Buffer.alloc(54 + row * height);
  out.write('BM'); out.writeUInt32LE(out.length, 2); out.writeUInt32LE(54, 10); out.writeUInt32LE(40, 14); out.writeInt32LE(width, 18); out.writeInt32LE(height, 22); out.writeUInt16LE(1, 26); out.writeUInt16LE(24, 28); out.writeUInt32LE(row * height, 34);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const s = (y * width + x) * 4, d = 54 + (height - 1 - y) * row + x * 3; out[d] = px[s + 2]; out[d + 1] = px[s + 1]; out[d + 2] = px[s]; }
  await writeFile(`assets/telepito/${name}.bmp`, out);
}
await bmp('oldal', 328, 628, `<div style="position:absolute;left:-330px;top:120px;transform:rotate(-58deg) scale(1.15)"><div style="position:relative">${kb(900, true)}${kb(900)}</div></div><div style="position:absolute;inset:0;background:linear-gradient(#17181bf2,#17181b00 34%,#17181b00 70%,#17181be6)"></div><div style="position:absolute;left:30px;top:32px">${mark(62)}</div>`);
await bmp('fejlec', 300, 114, `<div style="position:absolute;right:20px;top:27px">${mark(60)}</div>`);
await browser.close();
