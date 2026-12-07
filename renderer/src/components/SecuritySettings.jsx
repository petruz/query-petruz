import React, { useEffect, useState } from 'react';
import { vaultApi } from '../services/vault';

const inputClass = 'w-full bg-modal-bg border border-modal-input-border rounded px-3 py-1.5 text-sm text-modal-input-text focus:outline-none focus:border-accent';

/** Settings section for the credential vault: remember toggle and master password change. */
const SecuritySettings = () => {
    const [status, setStatus] = useState(null);
    const [changing, setChanging] = useState(false);
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    useEffect(() => {
        vaultApi.status().then(setStatus).catch((e) => setError(e.message));
    }, []);

    const run = async (action, successMessage) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            setStatus(await action());
            if (successMessage) setNotice(successMessage);
            return true;
        } catch (e) {
            setError(e.message);
            return false;
        } finally {
            setBusy(false);
        }
    };

    const toggleRemember = (e) => {
        const remember = e.target.checked;
        run(() => vaultApi.setRemembered(remember),
            remember ? 'The master password will no longer be asked on this computer.' : 'The master password will be asked at every start.');
    };

    const closeForm = () => {
        setChanging(false);
        setCurrent('');
        setNext('');
        setConfirm('');
    };

    const submitChange = async (e) => {
        e.preventDefault();
        setNotice(null);
        if (next.length < (status?.minLength || 8)) return setError(`Use at least ${status?.minLength || 8} characters.`);
        if (next !== confirm) return setError('The two new passwords do not match.');
        if (await run(() => vaultApi.changeMaster(current, next), 'Master password changed.')) closeForm();
        else setCurrent('');
    };

    if (!status) return error ? <p className="text-sm text-danger">{error}</p> : null;

    return (
        <div className="bg-modal-input-bg border border-modal-input-border rounded-lg p-4 space-y-4">
            <label className={`flex items-start gap-3 select-none ${status.canRemember ? 'cursor-pointer' : 'opacity-60'}`}>
                <input
                    type="checkbox"
                    checked={status.remembered}
                    onChange={toggleRemember}
                    disabled={busy || (!status.canRemember && !status.remembered)}
                    className="mt-0.5 h-4 w-4 cursor-pointer accent-[var(--accent)]"
                />
                <div className="flex flex-col">
                    <span className="text-sm font-medium text-modal-text">Remember master password on this computer</span>
                    <span className="text-xs text-modal-text-muted mt-0.5 leading-relaxed">
                        {status.canRemember
                            ? 'Stored in the system key store (Keychain, Windows DPAPI or Linux keyring). Anyone using this OS account can open the saved passwords.'
                            : 'Not available: no secure system key store was found.'}
                    </span>
                </div>
            </label>

            <div className="border-t border-modal-input-border pt-4">
                {changing ? (
                    <form onSubmit={submitChange} className="space-y-3">
                        <div>
                            <label className="block text-xs font-medium text-modal-text-muted mb-1">Current master password</label>
                            <input type="password" autoComplete="current-password" autoFocus value={current}
                                onChange={(e) => setCurrent(e.target.value)} className={inputClass} disabled={busy} />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-modal-text-muted mb-1">New master password</label>
                            <input type="password" autoComplete="new-password" value={next}
                                onChange={(e) => setNext(e.target.value)} className={inputClass} disabled={busy} />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-modal-text-muted mb-1">Confirm new password</label>
                            <input type="password" autoComplete="new-password" value={confirm}
                                onChange={(e) => setConfirm(e.target.value)} className={inputClass} disabled={busy} />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => { closeForm(); setError(null); }} disabled={busy}
                                className="px-3 py-1.5 text-sm text-fg-muted hover:text-fg transition-colors">
                                Cancel
                            </button>
                            <button type="submit" disabled={busy || !current || !next}
                                className="px-3 py-1.5 text-sm bg-primary text-primary-fg rounded hover:bg-primary-hover transition-colors disabled:opacity-50">
                                {busy ? 'Please wait…' : 'Change password'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-col">
                            <span className="text-sm font-medium text-modal-text">Master password</span>
                            <span className="text-xs text-modal-text-muted mt-0.5">Encrypts all saved database and SSH passwords.</span>
                        </div>
                        <button type="button" onClick={() => { setChanging(true); setError(null); setNotice(null); }}
                            className="flex-shrink-0 px-3 py-1.5 text-sm border border-modal-input-border rounded text-modal-text hover:bg-surface-hover transition-colors">
                            Change…
                        </button>
                    </div>
                )}
            </div>

            {error && <p className="text-sm text-danger">{error}</p>}
            {notice && <p className="text-sm text-success">{notice}</p>}
        </div>
    );
};

export default SecuritySettings;
