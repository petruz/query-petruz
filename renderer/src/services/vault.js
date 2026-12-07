// Renderer side of the credential vault (see electron/vault.cjs).
// Passwords are handed to the main process and never read back.
const bridge = () => {
    if (!window.queryPetruz?.vault) throw new Error('l.s.d.b desktop bridge is unavailable. Start the app with Electron.');
    return window.queryPetruz.vault;
};

// Electron prefixes errors thrown in ipcMain handlers; keep only the original message.
const cleanError = (error) => new Error(String(error?.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
const call = (action) => async (...args) => {
    try {
        return await bridge()[action](...args);
    } catch (error) {
        throw cleanError(error);
    }
};

export const SECRET_FIELDS = ['password', 'sshPassword'];

export const vaultApi = {
    status: call('status'),
    create: call('create'),
    unlock: call('unlock'),
    reset: call('reset'),
    setSecrets: call('setSecrets'),
    deleteSecrets: call('deleteSecrets'),
    savedFlags: call('savedFlags'),
    exportSecrets: call('exportSecrets'),
    importSecrets: call('importSecrets'),
    pruneSecrets: call('pruneSecrets'),
    changeMaster: call('changeMaster'),
    setRemembered: call('setRemembered'),
};

export const stripSecrets = (connection) => {
    const copy = { ...connection };
    for (const field of SECRET_FIELDS) delete copy[field];
    return copy;
};

const secretValues = (connection) => Object.fromEntries(SECRET_FIELDS.map((field) => [field, connection[field]]));

/** Moves any password found on the given connections into the vault; returns them without secrets. */
export async function moveSecretsToVault(connections) {
    const result = [];
    for (const connection of connections) {
        if (connection?.id && SECRET_FIELDS.some((field) => connection[field])) {
            await vaultApi.setSecrets(connection.id, secretValues(connection));
        }
        result.push(stripSecrets(connection));
    }
    return result;
}

/** One-off migration of the plaintext passwords kept in localStorage by older versions. */
export async function migrateStoredConnections() {
    const raw = localStorage.getItem('qm_connections');
    if (!raw) return 0;
    let connections;
    try {
        connections = JSON.parse(raw);
    } catch {
        return 0;
    }
    if (!Array.isArray(connections)) return 0;
    const withSecrets = connections.filter((c) => SECRET_FIELDS.some((field) => field in (c || {})));
    if (withSecrets.length === 0) return 0;
    const cleaned = await moveSecretsToVault(connections);
    localStorage.setItem('qm_connections', JSON.stringify(cleaned));
    return withSecrets.length;
}
