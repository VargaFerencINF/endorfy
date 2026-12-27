// A Bluetooth külön folyamata: ha egy illesztőprogram lefagy, csak ezt kell újraindítani.
const { Bluetooth } = require('./bluetooth.cjs');
let bt = null, broken = null;
try { bt = new Bluetooth(require('./bt.node')); } catch (e) { broken = e.message; }
const COMMANDS = new Set(['snapshot', 'search', 'connect', 'disconnect', 'pair', 'forget', 'calls', 'power', 'repair', 'diagnose', 'output']);
process.parentPort.on('message', async ({ data: { id, cmd, args } }) => {
  try {
    if (broken) throw new Error(`A Bluetooth-modul nem tölthető be: ${broken}`);
    if (cmd !== 'log' && !COMMANDS.has(cmd)) throw new Error('Ismeretlen parancs.');
    process.parentPort.postMessage({ id, value: cmd === 'log' ? bt.lines.join('\n') : await bt[cmd](...args) });
  } catch (e) { process.parentPort.postMessage({ id, error: e.message, code: e.code }); }
});
