// Windows-telepítő készítése Linuxon: npm run installer
// A végleges tömörítés percekig tart; próbához: FAST=1 npm run installer
// Kell hozzá: makensis, mingw-w64 gcc és unzip (Debian/Ubuntu: apt install nsis gcc-mingw-w64-x86-64 unzip).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, rename, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ResEdit from 'resedit';

const ELECTRON = '45.8.2', SHA256 = '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), here = path.join(root, 'desktop'), assets = path.join(root, 'assets'), dist = path.join(root, 'dist'), out = path.join(dist, 'win');
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const zip = process.env.ELECTRON_ZIP ?? path.join(dist, `electron-${ELECTRON}.zip`);
const run = (cmd, args, options) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...options });

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
if (!await stat(zip).catch(() => null)) run('curl', ['-fsSL', '--retry', '5', '--retry-all-errors', '--retry-delay', '10', '-o', zip, `https://github.com/electron/electron/releases/download/v${ELECTRON}/electron-v${ELECTRON}-win32-x64.zip`]);
if (createHash('sha256').update(await readFile(zip)).digest('hex') !== SHA256) throw new Error('Az Electron-csomag ellenőrző összege hibás.');
run('unzip', ['-q', zip, '-d', out]);

// Csak a szükséges részek maradnak
for (const f of await readdir(path.join(out, 'locales'))) if (!['hu.pak', 'en-US.pak'].includes(f)) await rm(path.join(out, 'locales', f));
for (const f of ['resources/default_app.asar', 'dxcompiler.dll', 'dxil.dll']) await rm(path.join(out, f), { force: true }); // a DirectX-fordító csak WebGPU-hoz kellene

const appDir = path.join(out, 'resources', 'app');
await mkdir(appDir, { recursive: true });
run(process.execPath, [path.join(root, 'scripts/build-web.mjs')], { cwd: root });
await cp(path.join(dist, 'arclight.html'), path.join(appDir, 'arclight.html'));
for (const f of ['main.cjs', 'preload.cjs', 'win32.cjs', 'games.cjs', 'updater.cjs', 'bluetooth.cjs', 'bt-host.cjs', 'skins.cjs', 'osd.html']) await cp(path.join(here, f), path.join(appDir, f));
await cp(path.join(assets, 'icon.png'), path.join(appDir, 'icon.png'));
await writeFile(path.join(appDir, 'package.json'), JSON.stringify({ name: 'arclight', productName: 'Arclight', version, main: 'main.cjs' }));
run('x86_64-w64-mingw32-gcc', ['-shared', '-O2', '-s', '-Wall', '-Wextra', '-o', path.join(appDir, 'win32.node'), path.join(here, 'win32.c'), '-luser32', '-lole32', '-loleaut32', '-luuid']);
run('x86_64-w64-mingw32-gcc', ['-shared', '-O2', '-s', '-Wall', '-Wextra', '-o', path.join(appDir, 'bt.node'), path.join(here, 'bt.c'), '-lole32', '-loleaut32', '-luuid', '-lcfgmgr32', '-ladvapi32', '-lbluetoothapis', '-lbthprops', '-lhid']);

// Név, verzió és ikon az exébe
const exe = ResEdit.NtExecutable.from(await readFile(path.join(out, 'electron.exe'))), res = ResEdit.NtExecutableResource.from(exe);
const icon = ResEdit.Data.IconFile.from(await readFile(path.join(assets, 'icon.ico')));
for (const g of ResEdit.Resource.IconGroupEntry.fromEntries(res.entries)) ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icon.icons.map((i) => i.data));
const info = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
info.setFileVersion(`${version}.0`, 1033); info.setProductVersion(`${version}.0`, 1033);
info.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'Arclight', FileDescription: 'Arclight', InternalName: 'Arclight', OriginalFilename: 'Arclight.exe', CompanyName: 'Arclight', LegalCopyright: 'Electron: MIT' });
info.outputToResourceEntries(res.entries);
res.outputResource(exe);
await writeFile(path.join(out, 'electron.exe'), Buffer.from(exe.generate()));
await rename(path.join(out, 'electron.exe'), path.join(out, 'Arclight.exe'));

// Az eltávolító pontosan azt törli, amit telepítettünk
const files = [], dirs = [];
let bytes = 0;
const walk = async (dir) => { for (const e of await readdir(path.join(out, dir), { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { dirs.push(p); await walk(p); } else { files.push(p); bytes += (await stat(path.join(out, p))).size; } } };
await walk('');
const win = (p) => `"$INSTDIR\\${p.replaceAll('/', '\\')}"`, list = path.join(dist, 'files.nsh');
await writeFile(list, `${[...files.map((f) => `Delete ${win(f)}`), ...dirs.reverse().map((d) => `RMDir ${win(d)}`)].join('\n')}\n`);
const target = path.join(dist, `Arclight-telepito-${version}.exe`);
run('makensis', ['-V2', ...(process.env.FAST === '1' ? ['-DFAST'] : []), `-DVERSION=${version}`, `-DSOURCE=${out}`, `-DFILELIST=${list}`, `-DOUT=${target}`, `-DSIZE=${Math.round(bytes / 1024)}`, path.join(here, 'installer.nsi')], { cwd: here });
console.log(`${target}: ${((await stat(target)).size / 1048576).toFixed(1)} MB`);
