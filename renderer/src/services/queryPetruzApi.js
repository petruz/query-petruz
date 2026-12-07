// Electron prefixes errors thrown in ipcMain handlers ("Error invoking remote method '…': Error: …");
// keep only the original message for the UI.
export const cleanIpcError = (error) =>
    new Error(String(error?.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))

const invoke = async (method, params = {}) => {
    if (!window.queryPetruz) throw new Error('l.s.d.b desktop bridge is unavailable. Start the app with Electron.')
    try {
        return await window.queryPetruz.invoke(method, params)
    } catch (error) {
        throw cleanIpcError(error)
    }
}

export const queryPetruzApi = {
    drivers: () => invoke('connection:drivers'),
    connect: (connection) => invoke('connection:connect', connection),
    testConnection: (connection) => invoke('connection:test', connection),
    execute: (sql) => invoke('query:execute', { sql }),
    importJdbcDriver: async () => {
        if (!window.queryPetruz?.importJdbcDriver) throw new Error('l.s.d.b desktop bridge is unavailable.')
        try {
            return await window.queryPetruz.importJdbcDriver()
        } catch (error) {
            throw cleanIpcError(error)
        }
    },
}
// Window chrome / native menu integration (no-ops outside Electron)
export const platform = window.queryPetruz?.platform || 'web'
export const isMac = platform === 'darwin'
export const desktopShell = {
    onMenuAction: (callback) => window.queryPetruz?.onMenuAction?.(callback) || (() => {}),
    setTheme: (theme) => window.queryPetruz?.setTheme?.(theme),
}
