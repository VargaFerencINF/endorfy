// icon.svg -> icon.png és icon.ico (Playwright kell hozzá; csak ikoncserekor kell futtatni)
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');
const svg = await readFile(new URL('../assets/icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch(), page = await browser.newPage(), images = [];
for (const size of [16, 24, 32, 48, 64, 128, 256]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  images.push([size, await page.screenshot({ omitBackground: true })]);
}
await browser.close();
const head = Buffer.alloc(6 + images.length * 16);
head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
let at = head.length;
images.forEach(([size, png], i) => {
  const o = 6 + i * 16;
  head[o] = head[o + 1] = size % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(at, o + 12); at += png.length;
});
await writeFile(new URL('../assets/icon.ico', import.meta.url), Buffer.concat([head, ...images.map((x) => x[1])]));
await writeFile(new URL('../assets/icon.png', import.meta.url), images.at(-1)[1]);
