// A Bluetooth külön folyamata: ha egy illesztőprogram lefagy, csak ezt kell újraindítani.
const fs = require('node:fs');
const os = require('node:os');
const { Bluetooth } = require('./bluetooth.cjs');
const file = process.argv[2]; // ide jegyzi fel, mit kell visszakapcsolnia, ha közben leállítanák
const store = {
  read: () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } },
  write: (o) => { if (!Object.keys(o).length) { fs.rmSync(file, { force: true }); return; } fs.writeFileSync(`${file}.uj`, JSON.stringify(o)); fs.renameSync(`${file}.uj`, file); },
};
let bt = null, broken = null;
try { bt = new Bluetooth(require('./bt.node'), { store, unified: Number(os.release().split('.')[2]) >= 22000, onCode: (code) => process.parentPort.postMessage({ code }), onStage: (stage) => process.parentPort.postMessage({ stage }) }); } catch (e) { broken = e.message; }
const COMMANDS = new Set(['snapshot', 'search', 'connect', 'disconnect', 'pair', 'forget', 'calls', 'power', 'repair', 'diagnose', 'output', 'restore', 'pad', 'off', 'padColor']);
process.parentPort.on('message', async ({ data: { id, cmd, args } }) => {
  if (cmd === 'cancel' || cmd === 'skip') { bt?.[cmd](); return; }
  if (cmd === 'abort') { bt?.abort(); return; } // kilépéskor: ne várjon tovább, csak kapcsoljon vissza mindent
  try {
    if (broken) throw new Error(`A Bluetooth-modul nem tölthető be: ${broken}`);
    if (cmd !== 'log' && !COMMANDS.has(cmd)) throw new Error('Ismeretlen parancs.');
    process.parentPort.postMessage({ id, value: cmd === 'log' ? bt.lines.join('\n') : await bt[cmd](...args) });
  } catch (e) { process.parentPort.postMessage({ id, error: e.message }); }
});
