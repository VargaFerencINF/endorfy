// Apró DOM-segédek.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
    else if (k === 'pressed') el.setAttribute('aria-pressed', String(v));
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
// missing: ez látszik, ha a beállított érték már nincs a listában
export const select = (value, options, onchange, { missing, ...props } = {}) => h('select', { ...props, onchange: (e) => onchange(e.target.value) },
  missing !== undefined && !options.some(([v]) => String(v) === String(value)) && h('option', { value: '', selected: true, disabled: true }, missing),
  options.map(([v, label]) => h('option', { value: v, selected: String(v) === String(value) }, label)));

export function slider(label, value, [min, max, step], show, oninput) {
  const out = h('output', {}, show(value));
  return h('label', { class: 'field' }, label,
    h('input', { type: 'range', min, max, step, value, oninput: (e) => { const v = Number(e.target.value); out.textContent = show(v); oninput(v); } }), out);
}
let toastTimer;
export function toast(text, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.className = bad ? 'toast bad' : 'toast';
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, bad ? 8000 : 3500);
}
// Saját párbeszédablak; a megadott szöveget vagy null értéket ad vissza.
export function ask({ title, text, input, ok, cancel = 'Mégse' }) {
  const dlg = document.getElementById('dialog');
  return new Promise((resolve) => {
    let answer = null;
    const field = input === undefined ? null : h('input', { type: 'text', value: input, maxlength: 40, 'aria-label': title });
    const form = h('form', { method: 'dialog', onsubmit: () => { answer = field ? field.value.trim() || null : true; } },
      h('h2', {}, title), text && h('p', { class: 'soft' }, text), field,
      h('div', { class: 'row' }, h('button', { class: 'cap strong' }, ok), h('button', { class: 'cap', type: 'button', onclick: () => dlg.close() }, cancel)));
    dlg.replaceChildren(form);
    dlg.onclose = () => resolve(answer); // bezárás után: addigra a fókusz is visszakerült a helyére
    dlg.showModal();
    field?.select();
  });
}
export function download(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
