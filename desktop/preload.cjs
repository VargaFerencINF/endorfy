const { contextBridge, ipcRenderer } = require('electron');
const on = (channel) => (fn) => ipcRenderer.on(channel, (_, data) => fn(data));
contextBridge.exposeInMainWorld('desktop', {
  onKeys: on('keys'), onSystem: on('system'), onApp: on('app'), onHotkey: on('hotkey'), onTray: on('tray'), onQuit: on('quit'), onAudio: on('audio'), onPanic: on('panic'), onClick: on('click'), onGame: on('game'), onSafe: on('safe'),
  games: (set) => ipcRenderer.invoke('games', set),
  gameSetup: (game, on) => ipcRenderer.invoke('game-setup', { game, on }),
  hubRunning: () => ipcRenderer.invoke('hub-running'),
  hubClose: () => ipcRenderer.invoke('hub-close'),
  audio: (id) => ipcRenderer.invoke('audio', id),
  outputs: () => ipcRenderer.invoke('outputs'),
  watch: (what) => ipcRenderer.send('watch', what),
  hotkeys: (list) => ipcRenderer.invoke('hotkeys', list),
  tray: (info) => ipcRenderer.send('tray-info', info),
  panicStart: () => ipcRenderer.send('panic-start'),
  onUpdate: on('update'), update: () => ipcRenderer.invoke('update'),
  quitReady: () => ipcRenderer.send('quit-ready'),
  open: (target) => ipcRenderer.invoke('open', target),
  type: (text) => ipcRenderer.invoke('type', text),
  pickFile: () => ipcRenderer.invoke('pick-file'),
  displays: () => ipcRenderer.invoke('displays'),
  useDisplay: (id) => ipcRenderer.send('use-display', id),
  resume: () => ipcRenderer.send('resume'),
  prefs: (change) => ipcRenderer.invoke('prefs', change),
});
