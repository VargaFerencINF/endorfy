// War Thunder: letöltött skinek beszerelése. A skin egy mappa egy .blk leíróval és a textúráival; a játék UserSkins mappájában a helye.
// Az archívumból csak leírót és képet másol át: programot, parancsfájlt vagy hivatkozást soha.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const ARCHIVE = /\.(zip|rar|7z)$/i, ALLOWED = /\.(blk|dds|tga|png|jpe?g|txt)$/i, TEXTURE = /\.(dds|tga|png|jpe?g)$/i, STEAM_ID = '236390', MAX = 6 * 1024 ** 3;
const run = (file, args) => new Promise((done) => execFile(file, args, { windowsHide: true, timeout: 180000, env: process.platform === 'win32' ? process.env : { ...process.env, LC_ALL: 'C.UTF-8' }, maxBuffer: 16777216 }, (e, out) => done({ ok: !e, out: String(out ?? '') })));
const isGame = (root) => { try { return ['win64', 'win32', ''].some((d) => fs.existsSync(path.join(root, d, 'aces.exe'))); } catch { return false; } };

// Az összes megtalált példány; elöl az, amelyikkel utoljára játszottál
async function findGames({ libraries = [], saved = null, reg = run, env = process.env, win = process.platform === 'win32' } = {}) {
  const list = [[saved, 'saját'], ...libraries.map((l) => [path.join(l, 'steamapps', 'common', 'War Thunder'), 'Steam'])];
  if (win) {
    for (const d of [env.LOCALAPPDATA, env.ProgramFiles, env['ProgramFiles(x86)'], ...[...'CDEFGH'].flatMap((x) => [`${x}:\\`, `${x}:\\Games`])]) if (d) for (const n of ['WarThunder', 'War Thunder']) list.push([path.join(d, n), 'Gaijin']);
    for (const key of ['HKCU\\Software', 'HKLM\\Software', 'HKLM\\Software\\WOW6432Node']) for (const m of (await reg('reg', ['query', `${key}\\Microsoft\\Windows\\CurrentVersion\\Uninstall`, '/s', '/v', 'InstallLocation'])).out.matchAll(/InstallLocation\s+REG_SZ\s+(.+)/g)) if (/thunder/i.test(m[1])) list.push([m[1].trim().replace(/^"|"$/g, ''), 'Gaijin']);
  }
  const seen = new Set(), used = (r) => { try { return fs.statSync(path.join(r, 'config.blk')).mtimeMs; } catch { return 0; } };
  return list.filter(([r]) => { const k = r && path.resolve(r).toLowerCase(); if (!k || seen.has(k) || !isGame(r)) return false; seen.add(k); return true; }).map(([root, kind]) => ({ root: path.resolve(root), kind: /steamapps/i.test(root) ? 'Steam' : kind, used: used(root) })).sort((a, b) => (b.root === (saved && path.resolve(saved))) - (a.root === (saved && path.resolve(saved))) || b.used - a.used);
}

/* ---------- Kicsomagolás ---------- */
const programs = (env = process.env) => [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean);
function unpackers(file, to, win = process.platform === 'win32', env = process.env) {
  const list = [[win ? path.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'bsdtar', ['-xf', file, '-C', to]]];
  // A tar az ékezetes neveken elakadhat, a Windows saját zip-kezelője nem, ezért zipnél az az első
  if (win && /\.zip$/i.test(file)) list.unshift(['powershell', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory('${file.replace(/'/g, "''")}','${to.replace(/'/g, "''")}')`]]);
  if (!win) list.push(['unzip', ['-q', '-o', file, '-d', to]]);
  for (const p of win ? programs(env) : []) list.push([path.join(p, '7-Zip', '7z.exe'), ['x', '-y', `-o${to}`, file]], [path.join(p, 'WinRAR', 'UnRAR.exe'), ['x', '-y', '-p-', file, `${to}\\`]]);
  return list.filter(([exe]) => !path.isAbsolute(exe) || fs.existsSync(exe));
}
async function unpack(file, to) {
  for (const [exe, args] of unpackers(file, to)) {
    fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
    if ((await run(exe, args)).ok && fs.readdirSync(to).length) return;
  }
  throw new Error(/\.zip$/i.test(file) ? `Nem sikerült kicsomagolni: ${path.basename(file)}. Lehet, hogy sérült vagy jelszavas. Töltsd le újra.` : `Nem sikerült kicsomagolni: ${path.basename(file)}. A .rar és .7z fájlokhoz ezen a gépen kell az ingyenes 7-Zip (7-zip.org). Telepítsd, és próbáld újra.`);
}
const walk = (dir, visit, depth = 0) => { if (depth > 8) return; const items = fs.readdirSync(dir, { withFileTypes: true }); visit(dir, items.filter((x) => x.isFile()).map((x) => x.name), depth); for (const x of items) if (x.isDirectory()) walk(path.join(dir, x.name), visit, depth + 1); };
const isSkin = (dir, files) => { const blk = files.filter((f) => /\.blk$/i.test(f)); if (!blk.length) return false; if (files.some((f) => TEXTURE.test(f))) return true; try { return blk.some((f) => /(replace|set)_tex/i.test(fs.readFileSync(path.join(dir, f), 'latin1').slice(0, 200000))); } catch { return false; } };
// Csak olyan név, amelyet a Windows is elfogad mappának
const cleanName = (n) => n.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').replace(/^\.+/, '').slice(0, 100).trim() || 'skin';
const archiveName = (f) => cleanName(path.basename(f).replace(ARCHIVE, '').replace(/\s*\(\d+\)$/, ''));

// Megkeresi az archívumban a skineket: { name, dir, vehicle }
async function open(file, work, level = 0) {
  const to = path.join(work, `${level}-${Math.random().toString(36).slice(2, 8)}`); await unpack(file, to);
  const found = [], inner = []; let size = 0;
  walk(to, (dir, files) => {
    for (const f of files) size += fs.lstatSync(path.join(dir, f)).size;
    if (isSkin(dir, files)) found.push({ dir, name: dir === to ? archiveName(file) : cleanName(path.basename(dir)), vehicle: files.find((f) => /\.blk$/i.test(f)).replace(/\.blk$/i, '') });
    else inner.push(...files.filter((f) => ARCHIVE.test(f)).map((f) => path.join(dir, f)));
  });
  if (size > MAX) throw new Error('Ez az archívum túl nagy ahhoz, hogy skin legyen.');
  if (level < 1) for (const f of inner.slice(0, 50)) found.push(...await open(f, work, level + 1)); // csomag a csomagban
  return found;
}
const folder = (root) => path.join(root, 'UserSkins');
function installed(root) {
  let list = []; try { list = fs.readdirSync(folder(root), { withFileTypes: true }).filter((x) => x.isDirectory()); } catch { return []; }
  return list.flatMap((x) => { try { const dir = path.join(folder(root), x.name), files = fs.readdirSync(dir), blk = files.find((f) => /\.blk$/i.test(f)); return blk ? [{ name: x.name, vehicle: blk.replace(/\.blk$/i, ''), added: fs.statSync(dir).mtimeMs }] : []; } catch { return []; } }).sort((a, b) => b.added - a.added);
}
// Beszerelés. Ha már van ilyen nevű, és nem kérték a cserét, semmihez nem nyúl, csak visszaadja a neveket.
async function install(root, files, replace = false) {
  if (!isGame(root)) throw new Error('Nem találom a War Thundert ebben a mappában.');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'arclight-skin-')), done = [], failed = [];
  try {
    const skins = [];
    for (const file of files) {
      try { if (!ARCHIVE.test(file)) throw new Error(`${path.basename(file)}: csak .zip, .rar és .7z fájlt tudok beszerelni.`); const list = await open(file, work); if (!list.length) throw new Error(`${path.basename(file)}: nem War Thunder-skin, mert nincs benne skinleíró (.blk) fájl.`); for (const s of list) skins.push({ ...s, from: archiveName(file) }); } catch (e) { failed.push(e.message); }
    }
    const taken = new Set(); for (const s of skins) { if (taken.has(s.name.toLowerCase())) s.name = cleanName(`${s.from} ${s.name}`); let n = 2; const base = s.name; while (taken.has(s.name.toLowerCase())) s.name = `${base} ${n++}`; taken.add(s.name.toLowerCase()); }
    const exists = skins.filter((s) => fs.existsSync(path.join(folder(root), s.name))).map((s) => s.name);
    if (exists.length && !replace) return { exists, done, failed };
    fs.mkdirSync(folder(root), { recursive: true });
    for (const s of skins) {
      const target = path.join(folder(root), s.name), fresh = `${target}.uj`, old = `${target}.regi`;
      try {
        // Előbb teljesen átmásolja, és csak utána cseréli: félkész skin sosem marad a helyén
        fs.rmSync(fresh, { recursive: true, force: true }); fs.rmSync(old, { recursive: true, force: true }); fs.mkdirSync(fresh);
        for (const f of fs.readdirSync(s.dir)) if (ALLOWED.test(f) && fs.lstatSync(path.join(s.dir, f)).isFile()) fs.copyFileSync(path.join(s.dir, f), path.join(fresh, f));
        if (fs.existsSync(target)) fs.renameSync(target, old);
        try { fs.renameSync(fresh, target); } catch (e) { if (fs.existsSync(old)) fs.renameSync(old, target); throw e; }
        fs.rmSync(old, { recursive: true, force: true }); done.push({ name: s.name, vehicle: s.vehicle });
      } catch (e) { fs.rmSync(fresh, { recursive: true, force: true }); failed.push(`${s.name}: ${e.code === 'ENOSPC' ? 'elfogyott a hely a lemezen' : ['EPERM', 'EACCES', 'EBUSY'].includes(e.code) ? 'a Windows nem engedi írni a mappát. Lépj ki a játékból, és próbáld újra' : e.message}.`); }
    }
    return { exists: [], done, failed };
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
module.exports = { STEAM_ID, isGame, findGames, install, installed, folder, cleanName, unpackers };
