// The only bridge between the UI and the system: a fixed list of calls and events.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const EVENTS = ['hub:msg', 'hub:status', 'fs:changed', 'term:data', 'runs:changed', 'run:file', 'ws:request', 'repo.local', 'repo.pulled', 'repo.canPull', 'update:state', 'win:state', 'app:recovered'];

contextBridge.exposeInMainWorld('tide', {
  call: async (channel, arg) => {
    const r = await ipcRenderer.invoke(channel, arg);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  },
  on: (event, cb) => {
    if (!EVENTS.includes(event)) throw new Error('Unknown event ' + event);
    const fn = (_e, data) => cb(data);
    ipcRenderer.on(event, fn);
    return () => ipcRenderer.removeListener(event, fn);
  },
  // For dropping a folder onto the window: the real path of a dropped file.
  pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
});
