import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, LockKeyhole } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { vaultApi, migrateStoredConnections } from '../services/vault';
import logoDark from '../assets/lsdb_about_dark.png';
import logoLight from '../assets/lsdb_about_light.png';

const inputClass = 'w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent';

/**
 * Asks for the application master password (or creates it on first start) before the app is
 * rendered, then moves any plaintext password left by older versions into the vault.
 */
const VaultGate = ({ children }) => {
    const { theme } = useTheme();
    const [status, setStatus] = useState(null);
    const [ready, setReady] = useState(false);
    const [master, setMaster] = useState('');
    const [confirm, setConfirm] = useState('');
    const [remember, setRemember] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [confirmReset, setConfirmReset] = useState(false);
    const inputRef = useRef(null);

    const finish = async () => {
        await migrateStoredConnections();
        setReady(true);
    };

    useEffect(() => {
        vaultApi.status()
            .then(async (next) => {
                setStatus(next);
                if (next.unlocked) {
                    await migrateStoredConnections();
                    setReady(true);
                }
            })
            .catch((e) => setError(e.message));
    }, []);
    useEffect(() => { inputRef.current?.focus(); }, [status?.exists]);

    if (ready) return children;

    const creating = status && !status.exists;

    const submit = async (e) => {
        e.preventDefault();
        setError(null);
        if (creating) {
            if (master.length < status.minLength) return setError(`Use at least ${status.minLength} characters.`);
            if (master !== confirm) return setError('The two passwords do not match.');
        }
        setBusy(true);
        try {
            const next = creating ? await vaultApi.create(master, remember) : await vaultApi.unlock(master, remember);
            setStatus(next);
            setMaster('');
            setConfirm('');
            await finish();
        } catch (err) {
            setError(err.message);
            setMaster('');
            inputRef.current?.focus();
        } finally {
            setBusy(false);
        }
    };

    const resetVault = async () => {
        setBusy(true);
        try {
            const next = await vaultApi.reset();
            setStatus(next);
            setConfirmReset(false);
            setError(null);
            setMaster('');
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="h-screen w-screen flex flex-col bg-surface-0 text-fg">
            <div className="app-drag h-10 flex-shrink-0" />
            <div className="flex-1 flex items-center justify-center pb-10">
                {status && (
                    <form onSubmit={submit} className="bg-modal-bg border border-modal-border rounded-lg shadow-xl w-96 p-6 space-y-4">
                        <img
                            src={theme === 'light' ? logoLight : logoDark}
                            alt="l.s.d.b"
                            className="w-24 h-24 mx-auto object-contain select-none"
                            draggable={false}
                        />
                        <div className="flex items-center gap-2">
                            {creating ? <KeyRound size={18} className="text-accent-text" /> : <LockKeyhole size={18} className="text-accent-text" />}
                            <h2 className="text-lg font-bold text-modal-text">
                                {creating ? 'Create master password' : 'Unlock l.s.d.b'}
                            </h2>
                        </div>
                        <p className="text-xs text-modal-text-muted leading-relaxed">
                            {creating
                                ? 'All database and SSH passwords are encrypted with this master password. It cannot be recovered: if you forget it, the saved passwords must be entered again.'
                                : 'Enter the master password to decrypt the saved database and SSH passwords.'}
                        </p>

                        <div>
                            <label className="block text-sm font-medium text-modal-text-muted mb-1">Master password</label>
                            <input
                                ref={inputRef}
                                type="password"
                                autoComplete={creating ? 'new-password' : 'current-password'}
                                value={master}
                                onChange={(e) => setMaster(e.target.value)}
                                className={inputClass}
                                disabled={busy}
                            />
                        </div>
                        {creating && (
                            <div>
                                <label className="block text-sm font-medium text-modal-text-muted mb-1">Confirm password</label>
                                <input
                                    type="password"
                                    autoComplete="new-password"
                                    value={confirm}
                                    onChange={(e) => setConfirm(e.target.value)}
                                    className={inputClass}
                                    disabled={busy}
                                />
                            </div>
                        )}

                        {status.canRemember && (
                            <label className="flex items-center gap-2 text-sm text-modal-text select-none">
                                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={busy} />
                                Remember on this computer
                            </label>
                        )}

                        {error && <p className="text-sm text-danger">{error}</p>}

                        <button
                            type="submit"
                            disabled={busy || !master}
                            className="w-full px-3 py-2 text-sm bg-primary text-primary-fg rounded hover:bg-primary-hover transition-colors disabled:opacity-50"
                        >
                            {busy ? 'Please wait…' : (creating ? 'Create and continue' : 'Unlock')}
                        </button>

                        {!creating && (
                            <div className="pt-1 border-t border-modal-border text-xs text-modal-text-muted">
                                {confirmReset ? (
                                    <div className="space-y-2 pt-2">
                                        <p>All saved passwords will be deleted. Connections are kept, but their passwords must be entered again.</p>
                                        <div className="flex justify-end gap-2">
                                            <button type="button" onClick={() => setConfirmReset(false)} className="px-2 py-1 hover:text-fg">Cancel</button>
                                            <button type="button" onClick={resetVault} disabled={busy} className="px-2 py-1 text-danger hover:underline">Delete saved passwords</button>
                                        </div>
                                    </div>
                                ) : (
                                    <button type="button" onClick={() => setConfirmReset(true)} className="pt-2 hover:text-fg hover:underline">
                                        Forgot the master password?
                                    </button>
                                )}
                            </div>
                        )}
                    </form>
                )}
                {!status && error && <p className="text-sm text-danger">{error}</p>}
            </div>
        </div>
    );
};

export default VaultGate;
