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
});
