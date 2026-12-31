// War Thunder oldal: letöltött skinek beszerelése, a meglévők listája.
import { h, select, toast } from '../app/ui.js';

export function createSkins(app) {
  const { render, ask, fail } = app;
  let info = null, loading = false, busy = '', result = null;
  const bridge = () => (app.native() ? window.desktop?.skins : null);
  async function load(root) { loading = true; try { info = await bridge()('state', { root }) ?? { games: [], list: [] }; } catch (e) { info = { games: [], list: [] }; fail(e); } finally { loading = false; if (app.view() === 'skins') render(); } }
  const step = async (text, job) => { if (busy) return; busy = text; result = null; render(); try { await job(); } catch (e) { fail(e); } finally { busy = ''; render(); } };
  const install = () => step('Beszerelés…', async () => {
    const files = await bridge()('pick'); if (!files?.length) return;
    let r = await bridge()('install', { root: info.root });
    if (r.exists.length) {
      if (!await ask({ title: r.exists.length > 1 ? `Lecseréled ezt a ${r.exists.length} skint?` : `Lecseréled ezt: ${r.exists[0]}?`, text: r.exists.length > 1 ? `Már bent vannak: ${r.exists.slice(0, 5).join(', ')}${r.exists.length > 5 ? '…' : ''}. A régiek helyére az újak kerülnek.` : 'Ilyen nevű skined már van. A régi helyére az új kerül.', ok: 'Csere' })) return;
      r = await bridge()('install', { root: info.root, replace: true });
    }
    result = r; await load(info.root); if (r.done.length) toast(r.done.length > 1 ? `${r.done.length} skin a helyén van` : `A helyén van: ${r.done[0].name}`);
  });
  const remove = (s) => step('Törlés…', async () => { if (!await ask({ title: `Törlöd ezt: ${s.name}?`, text: 'A skin a Lomtárba kerül, onnan visszahozhatod.', ok: 'Törlés' })) return; await bridge()('remove', { root: info.root, name: s.name }); await load(info.root); toast('A skin a Lomtárba került'); });
  const browse = () => step('Mappa keresése…', async () => { const root = await bridge()('folder'); if (root) await load(root); });
  function panel() {
    if (!bridge()) return [h('p', {}, 'A skinek beszerelése a telepített Windows-programban működik.')];
    if (!info) { if (!loading) load(); return [h('p', { class: 'soft' }, 'Keresem a War Thundert a gépeden…')]; }
    if (!info.root) return [h('div', { class: 'card stack' }, h('h2', {}, 'Nem találom a War Thundert'), h('p', {}, 'Mutasd meg a mappáját: az, amelyikben a launcher.exe van. Steamen: jobb gomb a játékon, Kezelés, Helyi fájlok tallózása.'), h('div', { class: 'row' }, h('button', { class: 'cap strong', disabled: !!busy, onclick: browse }, 'Mappa kiválasztása'), h('button', { class: 'cap', disabled: !!busy, onclick: () => { info = null; render(); } }, 'Keresés újra')))];
    return [h('div', { class: 'cols even' },
      h('div', { class: 'stack' }, h('div', { class: 'card stack' }, h('h2', {}, 'Új skin'), h('p', { class: 'soft' }, 'Válaszd ki a letöltött fájlt (.zip, .rar vagy .7z). Kicsomagolja, és a helyére teszi. Egyszerre többet is kijelölhetsz.'),
        h('button', { class: 'cap strong', disabled: !!busy, onclick: install }, busy || 'Skin kiválasztása'),
        result?.done.length > 0 && h('div', { class: 'stack', role: 'status' }, h('p', {}, `Bekerült: ${result.done.map((d) => d.name).join(', ')}`), h('p', { class: 'soft' }, 'A játékban: a jármű Testreszabás oldalán, a „User Skin” listából válaszd ki. Ha már futott a játék, indítsd újra.')),
        result?.failed.map((f) => h('p', { class: 'error' }, f))),
      h('div', { class: 'card stack' }, h('h2', {}, 'A játék'), info.games.length > 1 && h('p', { class: 'soft' }, 'Több példányt is találtam. Azt válaszd, amelyikkel játszol, különben a skin nem jelenik meg.'),
        info.games.length > 1 ? select(info.root, info.games.map((g) => [g.root, `${g.kind}: ${g.root}`]), (v) => load(v), { 'aria-label': 'Melyik War Thunder' }) : h('p', { class: 'path' }, info.root),
        h('div', { class: 'row' }, h('button', { class: 'cap', onclick: () => bridge()('run', { root: info.root }).catch(fail) }, 'War Thunder indítása'), h('button', { class: 'quiet', onclick: () => bridge()('open', { root: info.root }).catch(fail) }, 'Skinmappa megnyitása'), h('button', { class: 'quiet', disabled: !!busy, onclick: browse }, 'Másik mappa')))),
      h('div', { class: 'card stack' }, h('h2', {}, info.list.length ? `Beszerelt skinek (${info.list.length})` : 'Beszerelt skinek'), info.list.length ? h('div', { class: 'device-list' }, info.list.map((s) => h('div', { class: 'device', role: 'group', 'aria-label': s.name }, h('div', { class: 'who' }, h('b', {}, s.name), h('span', {}, s.vehicle)), h('div', { class: 'row' }, h('button', { class: 'quiet', disabled: !!busy, 'aria-label': `${s.name} törlése`, onclick: () => remove(s) }, 'Törlés'))))) : h('p', { class: 'soft' }, 'Még nincs saját skined.')))];
  }
  return { panel };
}
