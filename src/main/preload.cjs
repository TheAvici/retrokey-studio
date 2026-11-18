// Renderer'ın ana sürece açılan TEK kapısı. Node API'leri renderer'a sızmaz.
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, ...args) => ipcRenderer.invoke(ch, ...args);
const on = (ch, cb) => {
  const h = (_e, data) => cb(data);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('vgn', {
  app: {
    info: () => invoke('app:info'),
    getSettings: () => invoke('app:getSettings'),
    setSettings: (patch) => invoke('app:setSettings', patch),
    openExternalDocs: (name) => invoke('app:openDoc', name),
  },
  win: {
    minimize: () => invoke('win:minimize'),
    toggleMaximize: () => invoke('win:toggleMaximize'),
    close: () => invoke('win:close'),
  },
  device: {
    info: () => invoke('device:info'),
    state: () => invoke('device:state'),
    apply: (section, data) => invoke('device:apply', section, data),
    applyProfile: (profile) => invoke('device:applyProfile', profile),
    syncTime: () => invoke('device:syncTime'),
    factoryReset: () => invoke('device:factoryReset'),
    log: () => invoke('device:log'),
    scan: () => invoke('device:scan'),
    readDescriptor: (path) => invoke('device:readDescriptor', path),
    readParams: () => invoke('device:readParams'),
    listBackups: () => invoke('device:listBackups'),
    readBattery: () => invoke('device:readBattery'),
    writeSettings: (part) => invoke('device:writeSettings', part),
    restoreBackup: (file) => invoke('device:restoreBackup', file),
    syncClock: () => invoke('device:syncClock'),
    setMockConnection: (mode) => invoke('device:setMockConnection', mode),
    onLog: (cb) => on('device:log', cb),
    onBattery: (cb) => on('device:battery', cb),
  },
  profiles: {
    list: () => invoke('profiles:list'),
    load: (id) => invoke('profiles:load', id),
    save: (profile, opts) => invoke('profiles:save', profile, opts),
    remove: (id) => invoke('profiles:remove', id),
    rename: (id, name) => invoke('profiles:rename', id, name),
    exportFile: (profile) => invoke('profiles:export', profile),
    importFile: () => invoke('profiles:import'),
    getActive: () => invoke('profiles:getActive'),
    setActive: (id) => invoke('profiles:setActive', id),
  },
});
