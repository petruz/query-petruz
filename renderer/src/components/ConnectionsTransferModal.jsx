import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';

const inputClass = 'w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent';
const MIN_LENGTH = 8;

/**
 * Export: asks whether to include the passwords; if so they are encrypted with an export password.
 * Import: asks for the export password of a file that contains encrypted passwords.
 */
const ConnectionsTransferModal = ({ mode, connectionCount, onExport, onImport, onCancel }) => {
    const exporting = mode === 'export';
    const [includePasswords, setIncludePasswords] = useState(false);
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const passwordRef = useRef(null);

    useEffect(() => {
        if (!exporting || includePasswords) passwordRef.current?.focus();
    }, [exporting, includePasswords]);

    const run = async (action) => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (err) {
            setError(err.message);
            setPassword('');
            passwordRef.current?.focus();
        } finally {
            setBusy(false);
        }
    };

    const submit = (e) => {
        e.preventDefault();
        if (exporting) {
            if (includePasswords) {
                if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`);
                if (password !== confirm) return setError('The two passwords do not match.');
            }
            return run(() => onExport(includePasswords ? password : null));
        }
        return run(() => onImport(password));
    };

    return (
        <div className="fixed inset-0 bg-modal-overlay flex items-center justify-center z-50">
            <form onSubmit={submit} className="bg-modal-bg border border-modal-border rounded-lg shadow-xl w-96 p-6 space-y-4">
                <div className="flex items-center gap-2">
                    {exporting ? <Download size={18} className="text-accent-text" /> : <Upload size={18} className="text-accent-text" />}
                    <h2 className="text-lg font-bold text-modal-text">{exporting ? 'Save connections' : 'Load connections'}</h2>
                </div>

                {exporting ? (
                    <>
                        <p className="text-xs text-modal-text-muted leading-relaxed">
                            {connectionCount} connection(s) will be saved. Without passwords, they must be entered again after loading the file.
                        </p>
                        <label className="flex items-center gap-2 text-sm text-modal-text select-none">
                            <input type="checkbox" checked={includePasswords} onChange={(e) => setIncludePasswords(e.target.checked)} disabled={busy} />
                            Include passwords (encrypted)
                        </label>
                        {includePasswords && (
                            <>
                                <p className="text-xs text-modal-text-muted leading-relaxed">
                                    Choose a password for this file. It is needed to load the passwords and cannot be recovered.
                                </p>
                                <div>
                                    <label className="block text-sm font-medium text-modal-text-muted mb-1">File password</label>
                                    <input ref={passwordRef} type="password" autoComplete="new-password" value={password}
                                        onChange={(e) => setPassword(e.target.value)} className={inputClass} disabled={busy} />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-modal-text-muted mb-1">Confirm password</label>
                                    <input type="password" autoComplete="new-password" value={confirm}
                                        onChange={(e) => setConfirm(e.target.value)} className={inputClass} disabled={busy} />
                                </div>
                            </>
                        )}
                    </>
                ) : (
                    <>
                        <p className="text-xs text-modal-text-muted leading-relaxed">
                            This file contains encrypted passwords for {connectionCount} connection(s). Enter the password chosen when it was saved.
                        </p>
                        <div>
                            <label className="block text-sm font-medium text-modal-text-muted mb-1">File password</label>
                            <input ref={passwordRef} type="password" autoComplete="current-password" value={password}
                                onChange={(e) => setPassword(e.target.value)} className={inputClass} disabled={busy} />
                        </div>
                    </>
                )}

                {error && <p className="text-sm text-danger">{error}</p>}

                <div className="flex justify-end items-center gap-2 pt-1">
                    {!exporting && (
                        <button type="button" onClick={() => run(() => onImport(null))} disabled={busy}
                            className="mr-auto text-xs text-modal-text-muted hover:text-modal-text hover:underline">
                            Load without passwords
                        </button>
                    )}
                    <button type="button" onClick={onCancel} disabled={busy}
                        className="px-3 py-1.5 text-sm text-fg-muted hover:text-fg transition-colors">
                        Cancel
                    </button>
                    <button type="submit" disabled={busy || ((!exporting || includePasswords) && !password)}
                        className="px-3 py-1.5 text-sm bg-primary text-primary-fg rounded hover:bg-primary-hover transition-colors disabled:opacity-50">
                        {busy ? 'Please wait…' : (exporting ? 'Save…' : 'Load')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ConnectionsTransferModal;
