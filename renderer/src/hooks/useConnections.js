import { useState, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { queryPetruzApi } from '../services/queryPetruzApi';
import { vaultApi, stripSecrets, moveSecretsToVault } from '../services/vault';

/**
 * Custom hook to manage database connections
 * Handles connection CRUD, persistence, selection, and reconnection
 */
export function useConnections() {
    const [connections, setConnections] = useState([]);
    const [activeConnectionId, setActiveConnectionId] = useState(null);
    const [connectionStatus, setConnectionStatus] = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'error'
    const [connectionError, setConnectionError] = useState(null);

    const connectToDatabase = useCallback(async (connection) => {
        if (!connection) return false;
        setConnectionStatus('connecting');
        setConnectionError(null);
        try {
            await queryPetruzApi.connect(connection);
            setConnectionStatus('connected');
            setConnectionError(null);
            return true;
        } catch (err) {
            console.error('Connection failed:', err);
            const errorMessage = err.response?.data?.error || err.message;
            setConnectionStatus('error');
            setConnectionError(errorMessage);
            alert(`Failed to connect to ${connection.name}: ${errorMessage}`);
            return false;
        }
    }, []);

    // Load connections from localStorage on mount and connect to saved active connection
    useEffect(() => {
        const savedConnections = localStorage.getItem('qm_connections');
        const savedActiveId = localStorage.getItem('qm_active_connection_id');

        if (savedConnections) {
            try {
                const loadedConnections = JSON.parse(savedConnections);
                setConnections(loadedConnections);
                if (savedActiveId) {
                    setActiveConnectionId(savedActiveId);
                    const conn = loadedConnections.find(c => c.id === savedActiveId);
                    if (conn) {
                        connectToDatabase(conn);
                    }
                }
            } catch (e) {
                console.error('Failed to parse saved connections from localStorage', e);
            }
        }
    }, [connectToDatabase]);

    // Select and connect/reconnect to a connection (even if already selected)
    const selectConnection = useCallback(async (id, connectionsList = connections) => {
        setActiveConnectionId(id);
        if (id) {
            localStorage.setItem('qm_active_connection_id', id);
            const conn = connectionsList.find(c => c.id === id);
            if (conn) {
                return await connectToDatabase(conn);
            }
        } else {
            localStorage.removeItem('qm_active_connection_id');
            setConnectionStatus('disconnected');
        }
        return false;
    }, [connections, connectToDatabase]);

    // Reconnect to the active connection
    const reconnect = useCallback(async () => {
        if (activeConnectionId) {
            const conn = connections.find(c => c.id === activeConnectionId);
            if (conn) {
                return await connectToDatabase(conn);
            }
        }
        return false;
    }, [activeConnectionId, connections, connectToDatabase]);

    const markDisconnected = useCallback((errorMsg = null) => {
        setConnectionStatus('error');
        if (errorMsg) setConnectionError(errorMsg);
    }, []);

    // Passwords go to the encrypted vault; localStorage only keeps the non-secret fields.
    const storeSecrets = (id, formData) =>
        vaultApi.setSecrets(id, { password: formData.password, sshPassword: formData.sshPassword });

    const handleSaveConnection = async (formData) => {
        const newConn = stripSecrets({ ...formData, id: uuidv4() });
        await storeSecrets(newConn.id, formData);
        const newConnections = [...connections, newConn];
        setConnections(newConnections);
        localStorage.setItem('qm_connections', JSON.stringify(newConnections));
        await selectConnection(newConn.id, newConnections);
        return newConn.id;
    };

    const handleEditConnection = async (id, formData) => {
        await storeSecrets(id, formData);
        const updatedConnections = connections.map(conn =>
            conn.id === id ? stripSecrets({ ...formData, id }) : conn
        );
        setConnections(updatedConnections);
        localStorage.setItem('qm_connections', JSON.stringify(updatedConnections));

        // If editing the active connection, reconnect
        if (id === activeConnectionId) {
            const updatedConn = updatedConnections.find(c => c.id === id);
            if (updatedConn) {
                await connectToDatabase(updatedConn);
            }
        }
    };

    const handleTestConnection = async (formData) => {
        return queryPetruzApi.testConnection(formData);
    };

    const handleDeleteConnection = async (id) => {
        if (window.confirm('Are you sure you want to delete this connection?')) {
            await vaultApi.deleteSecrets(id);
            const updatedConnections = connections.filter(c => c.id !== id);
            setConnections(updatedConnections);
            localStorage.setItem('qm_connections', JSON.stringify(updatedConnections));

            if (activeConnectionId === id) {
                setActiveConnectionId(null);
                localStorage.removeItem('qm_active_connection_id');
                setConnectionStatus('disconnected');
            }
        }
    };

    // --- Connections file (Save / Load connections) ---------------------------------------
    // v2 format: { format, version, connections (no passwords), secrets: null | encrypted box }.
    // Older files are a plain array that may contain plaintext passwords.
    const FILE_FORMAT = 'lsdb-connections';
    const [transfer, setTransfer] = useState(null); // null | { mode: 'export' } | { mode: 'import', file }

    const handleSaveConnectionsToFile = () => setTransfer({ mode: 'export' });
    const cancelTransfer = () => setTransfer(null);

    const exportConnections = async (exportPassword) => {
        // Ask for the destination first, while the click still counts as a user gesture.
        let handle = null;
        if ('showSaveFilePicker' in window) {
            try {
                handle = await window.showSaveFilePicker({
                    suggestedName: 'connections.json',
                    types: [{ description: 'JSON Files', accept: { 'application/json': ['.json'] } }],
                });
            } catch (err) {
                if (err.name === 'AbortError') return setTransfer(null);
                throw err;
            }
        }
        const secrets = exportPassword
            ? await vaultApi.exportSecrets(connections.map(c => c.id), exportPassword)
            : null;
        const fileContent = {
            format: FILE_FORMAT,
            version: 2,
            connections: connections.map(stripSecrets),
            secrets: secrets ? { kdf: secrets.kdf, data: secrets.data } : null,
        };
        const jsonString = JSON.stringify(fileContent, null, 2);
        if (handle) {
            const writable = await handle.createWritable();
            await writable.write(jsonString);
            await writable.close();
        } else {
            const a = document.createElement('a');
            a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonString);
            a.download = 'connections.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
        setTransfer(null);
    };

    const applyLoadedConnections = async (list) => {
        if (!Array.isArray(list) || list.some(c => !c || typeof c.id !== 'string')) throw new Error('Invalid connections file.');
        // Older exports may contain plaintext passwords: move them into the vault.
        const loadedConnections = await moveSecretsToVault(list);
        await vaultApi.pruneSecrets(loadedConnections.map(c => c.id));
        setConnections(loadedConnections);
        localStorage.setItem('qm_connections', JSON.stringify(loadedConnections));
        if (loadedConnections.length > 0) {
            await selectConnection(loadedConnections[0].id, loadedConnections);
        }
    };

    // exportPassword: string to decrypt the passwords, null to load the connections without them.
    const importConnections = async (exportPassword) => {
        const { file } = transfer;
        const list = file.connections.map(stripSecrets);
        if (exportPassword !== null) await vaultApi.importSecrets(file.secrets, exportPassword);
        setTransfer(null);
        await applyLoadedConnections(list);
    };

    const handleLoadConnectionsFromFile = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/json';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const json = JSON.parse(event.target.result);
                    if (Array.isArray(json)) return await applyLoadedConnections(json);
                    if (json?.format !== FILE_FORMAT || !Array.isArray(json.connections)) throw new Error('Invalid connections file.');
                    if (json.secrets) return setTransfer({ mode: 'import', file: json });
                    await applyLoadedConnections(json.connections.map(stripSecrets));
                } catch (err) {
                    alert(`Failed to load connections: ${err.message}`);
                }
            };
            reader.readAsText(file);
        };
        input.click();
    };

    return {
        connections,
        activeConnectionId,
        setActiveConnectionId,
        selectConnection,
        reconnect,
        connectionStatus,
        connectionError,
        markDisconnected,
        handleSaveConnection,
        handleEditConnection,
        handleTestConnection,
        handleDeleteConnection,
        handleSaveConnectionsToFile,
        handleLoadConnectionsFromFile,
        transfer,
        cancelTransfer,
        exportConnections,
        importConnections,
    };
}
