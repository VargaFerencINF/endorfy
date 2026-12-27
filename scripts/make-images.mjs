// Képek és animációk a leíráshoz: node scripts/make-images.mjs (Playwright és ffmpeg kell hozzá)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const open = async (width, height, scale = 1) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.clock.install({ time: new Date('2026-06-01T10:24:00') });
  await page.goto(pathToFileURL('dist/arclight.html').href);
  await page.clock.pauseAt(new Date('2026-06-01T10:25:00'));
  return page;
};
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function film(name, prepare, seconds) {
  const page = await open(1100, 900), dir = await mkdtemp(path.join(tmpdir(), 'arclight-')), step = 80;
  await click(page, 'Élő effekt'); await prepare(page);
  await page.evaluate(() => { document.getElementById('scroll').scrollTop = 0; });
  const box = await page.locator('#board').boundingBox(), clip = { x: box.x - 20, y: box.y - 16, width: box.width + 40, height: box.height + 32 };
  for (let i = 0; i < (seconds * 1000) / step; i++) {
    await page.clock.runFor(step);
    await page.waitForTimeout(90); // az órajelet adó háttérszál valós időben jár
    await page.screenshot({ path: path.join(dir, `${String(i).padStart(3, '0')}.png`), clip });
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(1000 / step), '-i', path.join(dir, '%03d.png'), '-vf', 'scale=600:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', `docs/images/${name}.gif`]);
  await rm(dir, { recursive: true });
  await page.close();
}
async function still(name, prepare) {
  const page = await open(1280, 860, 1.5);
  await prepare(page); await page.clock.runFor(1200); await page.waitForTimeout(150);
  await page.evaluate(() => { document.getElementById('scroll').scrollTop = 0; });
  await page.screenshot({ path: `docs/images/${name}.png` });
  await page.close();
}
const only = process.argv[2]?.split(',');
const scene = (name, title, seconds) => [name, () => film(name, async (p) => { await click(p, title); await click(p, 'Lejátszás hanggal'); }, seconds)];
const jobs = [
  scene('tankloves', 'Tanklövés', 4.38), scene('robbanas', 'Robbanás', 2.28), scene('tankparbaj', 'Tankpárbaj', 8.5), scene('legicsapas', 'Légicsapás', 5.5), scene('aknamezo', 'Aknamező', 6.9), scene('atombomba', 'Atombomba', 10.8),
  ['fenyek', () => still('fenyek', async (p) => { await click(p, 'Élő effekt'); await click(p, 'Neonváros'); })],
  ['kiosztas', () => still('kiosztas', async (p) => { await click(p, 'Élő effekt'); await click(p, 'Naplemente'); await click(p, 'Kiosztás'); await p.locator('.key[data-id="63"]').click(); await click(p, 'Billentyű vagy kombináció'); })],
];
await Promise.all(jobs.filter(([name]) => !only || only.includes(name)).map(([, run]) => run()));
await browser.close();
