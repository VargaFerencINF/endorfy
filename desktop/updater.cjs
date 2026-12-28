// Frissítés egy gombbal: a saját GitHub-kiadásból letölti a telepítőt, és csak egyező SHA-256 összeggel adja tovább.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const REPO = 'VargaFerencINF/endorfy', LATEST = `https://api.github.com/repos/${REPO}/releases/latest`, FILES = `https://github.com/${REPO}/releases/download/`, MAX = 400 * 1048576;
const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

async function get(fetch, url, headers) {
  let r;
  try { r = await fetch(url, { headers, redirect: 'follow' }); } catch { throw new Error('Nem érem el a letöltést. Ellenőrizd az internetet, és próbáld újra.'); }
  if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? 'A GitHub most túl sok kérést kapott. Próbáld később.' : `A letöltés nem sikerült (${r.status}). Próbáld később.`);
  return r;
}
// Visszaadja az ellenőrzött telepítő útvonalát
async function download({ current, fetch, dir, progress = () => {}, idle = 30000 }) {
  const release = await (await get(fetch, LATEST, { Accept: 'application/vnd.github+json' })).json(), version = /^v(\d+\.\d+\.\d+)$/.exec(release?.tag_name ?? '')?.[1];
  if (!version || !newer(version, current)) throw new Error('Nincs ennél újabb változat.');
  const name = `Arclight-telepito-${version}.exe`, asset = (n) => { const url = release.assets?.find((a) => a.name === n)?.browser_download_url; if (url !== `${FILES}v${version}/${n}`) throw new Error('Az új változat még nem teljes. Próbáld pár perc múlva.'); return url; };
  const exeUrl = asset(name), sums = await (await get(fetch, asset('SHA256SUMS.txt'))).text();
  const expected = sums.split('\n').map((l) => /^([0-9a-f]{64})\s+\*?(\S+)$/i.exec(l.trim())).find((m) => m && path.basename(m[2]) === name)?.[1].toLowerCase();
  if (!expected) throw new Error('Az új változathoz nincs ellenőrző összeg, ezért nem telepítem.');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const reply = await get(fetch, exeUrl), total = Number(reply.headers.get('content-length')) || 0, part = path.join(dir, `${name}.part`), hash = crypto.createHash('sha256'), file = fs.openSync(part, 'w');
  let done = 0, told = 0;
  try {
    // Ha fél percig egy bájt sem jön, megszakadtnak veszi: különben örökre várna
    const it = reply.body[Symbol.asyncIterator]();
    for (;;) {
      let timer; const { done: end, value: chunk } = await Promise.race([it.next(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('elakadt')), idle); })]).finally(() => clearTimeout(timer));
      if (end) break;
      fs.writeSync(file, chunk); hash.update(chunk); done += chunk.length;
      if (done > MAX) throw new Error('A letöltött fájl túl nagy, ezért megállítottam.');
      if (Date.now() - told > 120) { told = Date.now(); progress({ done, total }); }
    }
  } catch (e) { throw /túl nagy/.test(e.message) ? e : new Error('Megszakadt a letöltés. Próbáld újra.'); } finally { fs.closeSync(file); }
  if (hash.digest('hex') !== expected) { fs.rmSync(part, { force: true }); throw new Error('A letöltött fájl sérült, ezért nem telepítem. Próbáld újra.'); }
  progress({ done, total: done, stage: 'install' });
  const target = path.join(dir, name); fs.renameSync(part, target);
  return target;
}
module.exports = { download, newer };
