import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto';
import updater from '../../desktop/updater.cjs';

const BASE = 'https://github.com/VargaFerencINF/endorfy/releases/download/v9.1.0/', exe = Buffer.alloc(300000, 7), name = 'Arclight-telepito-9.1.0.exe', sum = createHash('sha256').update(exe).digest('hex');
const server = ({ tag = 'v9.1.0', body = exe, sums = `${sum}  ${name}\n`, assets, status = 200 } = {}) => {
  const asked = [];
  const fetch = async (url) => {
    asked.push(url);
    if (url.includes('api.github.com')) return new Response(JSON.stringify({ tag_name: tag, assets: assets ?? [name, 'SHA256SUMS.txt'].map((n) => ({ name: n, browser_download_url: BASE + n })) }), { status });
    return new Response(url.endsWith('.txt') ? sums : body, { headers: { 'content-length': String(body.length) } });
  };
  return { fetch, asked };
};
const dir = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kopogo-')), 'frissites');
const go = (o, current = '3.0.0', d = dir()) => updater.download({ current, fetch: server(o).fetch, dir: d }).then((f) => ({ f, d }));

test('frissítő: letölti, ellenőrzi, és jelzi a haladást', async () => {
  const seen = [], f = await updater.download({ current: '3.0.0', fetch: server().fetch, dir: dir(), progress: (x) => seen.push(x) });
  assert.equal(path.basename(f), name); assert.ok(fs.readFileSync(f).equals(exe)); assert.equal(seen.at(-1).stage, 'install'); assert.equal(seen.at(-1).done, exe.length);
});
test('frissítő: sérült vagy ellenőrizhetetlen fájlt nem ad tovább, és nem hagy ott', async () => {
  const d = dir(); await assert.rejects(go({ body: Buffer.alloc(300000, 8) }, '3.0.0', d), /sérült/); assert.deepEqual(fs.readdirSync(d), []);
  await assert.rejects(go({ sums: '' }), /nincs ellenőrző összeg/); await assert.rejects(go({ sums: `${sum}  masik.exe` }), /nincs ellenőrző összeg/);
});
test('frissítő: csak újabbat, és csak a saját kiadás címéről', async () => {
  await assert.rejects(go({}, '9.1.0'), /Nincs ennél újabb/); await assert.rejects(go({}, '10.0.0'), /Nincs ennél újabb/); await assert.rejects(go({ tag: 'v9.1.0-beta' }), /Nincs ennél újabb/);
  await assert.rejects(go({ assets: [{ name, browser_download_url: `https://gonosz.example/${name}` }] }), /nem teljes/); await assert.rejects(go({ assets: [] }), /nem teljes/); await assert.rejects(go({ status: 403 }), /túl sok kérést/);
});
test('elakadt letöltés: hibát ad, nem vár örökké', async () => {
  const base = 'https://github.com/VargaFerencINF/endorfy/releases/download/v9.0.0/', names = ['Arclight-telepito-9.0.0.exe', 'SHA256SUMS.txt'], dir = path.join(os.tmpdir(), `arclight-proba-${process.pid}`);
  const fetch = async (url) => ({ ok: true, headers: new Headers(), json: async () => ({ tag_name: 'v9.0.0', assets: names.map((name) => ({ name, browser_download_url: base + name })) }), text: async () => `${'a'.repeat(64)}  ${names[0]}`, body: url.endsWith('.exe') ? (async function* () { yield Buffer.from('x'); await new Promise(() => {}); })() : null });
  await assert.rejects(updater.download({ current: '1.0.0', fetch, dir, idle: 80 }), /Megszakadt a letöltés/); fs.rmSync(dir, { recursive: true, force: true });
});
