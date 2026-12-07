const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('queryPetruz', {
    platform: process.platform,
    invoke: (method, params) => ipcRenderer.invoke('query-petruz:invoke', method, params),
    importJdbcDriver: () => ipcRenderer.invoke('query-petruz:import-jdbc-driver'),
    // Native menu (macOS) → renderer actions. Returns an unsubscribe function.
    onMenuAction: (callback) => {
        const listener = (_, action) => callback(action);
        ipcRenderer.on('query-petruz:menu-action', listener);
        return () => ipcRenderer.removeListener('query-petruz:menu-action', listener);
    },
    setTheme: (theme) => ipcRenderer.send('query-petruz:set-theme', theme),
    // Credential vault: secrets can be stored/replaced/removed but never read back.
    vault: {
        status: () => ipcRenderer.invoke('query-petruz:vault', 'status'),
        create: (master, remember) => ipcRenderer.invoke('query-petruz:vault', 'create', master, remember),
        unlock: (master, remember) => ipcRenderer.invoke('query-petruz:vault', 'unlock', master, remember),
        reset: () => ipcRenderer.invoke('query-petruz:vault', 'reset'),
        setSecrets: (id, values) => ipcRenderer.invoke('query-petruz:vault', 'setSecrets', id, values),
        deleteSecrets: (id) => ipcRenderer.invoke('query-petruz:vault', 'deleteSecrets', id),
        savedFlags: (ids) => ipcRenderer.invoke('query-petruz:vault', 'savedFlags', ids),
        exportSecrets: (ids, password) => ipcRenderer.invoke('query-petruz:vault', 'exportSecrets', ids, password),
        importSecrets: (box, password) => ipcRenderer.invoke('query-petruz:vault', 'importSecrets', box, password),
        pruneSecrets: (ids) => ipcRenderer.invoke('query-petruz:vault', 'pruneSecrets', ids),
        changeMaster: (current, next) => ipcRenderer.invoke('query-petruz:vault', 'changeMaster', current, next),
        setRemembered: (remember) => ipcRenderer.invoke('query-petruz:vault', 'setRemembered', remember),
    },
});
