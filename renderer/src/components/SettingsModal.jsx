import React from 'react';
import { Settings as SettingsIcon, X, Moon, Sun, Check } from 'lucide-react';
import clsx from 'clsx';
import { useTheme } from '../context/ThemeContext';
import SecuritySettings from './SecuritySettings';

const MODES = [
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'light', label: 'Light', icon: Sun },
];

const SettingsModal = ({ settings, onUpdateSettings, onClose }) => {
    const { theme, switchTheme, accent, availableAccents, switchAccent } = useTheme();

    return (
        <div className="fixed inset-0 bg-modal-overlay flex items-center justify-center z-50">
            <div className="bg-modal-bg border border-modal-border rounded-lg shadow-xl w-[32rem] max-w-[90vw] max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-modal-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <SettingsIcon size={18} className="text-accent-text" />
                        <h2 className="text-lg font-bold text-modal-text">Settings</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-modal-text-muted hover:text-modal-text transition-colors p-1 rounded"
                        title="Close"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-5 space-y-6 overflow-y-auto">
                    {/* Section: Theme */}
                    <div>
                        <h3 className="text-xs font-semibold text-modal-text-muted mb-3">
                            Theme
                        </h3>
                        <div className="bg-modal-input-bg border border-modal-input-border rounded-lg p-4 space-y-4">
                            <div className="flex items-center justify-between gap-4">
                                <span className="text-sm font-medium text-modal-text">Mode</span>
                                <div className="flex items-center p-0.5 rounded bg-surface-1 border border-line">
                                    {MODES.map(({ id, label, icon: Icon }) => (
                                        <button
                                            key={id}
                                            onClick={() => switchTheme(id)}
                                            className={clsx(
                                                'flex items-center gap-1.5 px-3 h-7 rounded-[4px] text-[13px] transition-colors',
                                                theme === id ? 'bg-surface-hover text-fg' : 'text-fg-muted hover:text-fg'
                                            )}
                                        >
                                            <Icon size={13} />
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-start justify-between gap-4">
                                <span className="text-sm font-medium text-modal-text pt-1.5">Accent</span>
                                <div className="flex items-start gap-3">
                                    {availableAccents.map(({ id, label, swatch }) => (
                                        <button
                                            key={id}
                                            onClick={() => switchAccent(id)}
                                            className="group flex flex-col items-center gap-1"
                                            title={label}
                                        >
                                            <span
                                                className={clsx(
                                                    'w-7 h-7 rounded-full flex items-center justify-center transition-shadow',
                                                    accent === id
                                                        ? 'ring-2 ring-offset-2 ring-offset-[var(--modal-input-bg)] ring-[var(--fg-muted)]'
                                                        : 'group-hover:ring-1 group-hover:ring-offset-2 group-hover:ring-offset-[var(--modal-input-bg)] group-hover:ring-[var(--line-strong)]'
                                                )}
                                                style={{ backgroundColor: swatch }}
                                            >
                                                {accent === id && <Check size={14} className="text-white drop-shadow" strokeWidth={3} />}
                                            </span>
                                            <span className={clsx('text-[11px]', accent === id ? 'text-fg' : 'text-fg-faint group-hover:text-fg-muted')}>
                                                {label}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Section: Security */}
                    <div>
                        <h3 className="text-xs font-semibold text-modal-text-muted mb-3">
                            Security
                        </h3>
                        <SecuritySettings />
                    </div>

                    {/* Section: File Export */}
                    <div>
                        <h3 className="text-xs font-semibold text-modal-text-muted mb-3">
                            File Export
                        </h3>
                        <div className="bg-modal-input-bg border border-modal-input-border rounded-lg p-4">
                            <label className="flex items-start gap-3 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={Boolean(settings.normalizeExportFileName)}
                                    onChange={(e) => onUpdateSettings({ normalizeExportFileName: e.target.checked })}
                                    className="mt-0.5 rounded border-modal-border bg-modal-bg text-accent focus:ring-0 focus:ring-offset-0 h-4 w-4 cursor-pointer accent-[var(--accent)]"
                                />
                                <div className="flex flex-col">
                                    <span className="text-sm font-medium text-modal-text">
                                        Normalize export file names
                                    </span>
                                    <span className="text-xs text-modal-text-muted mt-0.5 leading-relaxed">
                                        Converts proposed file names to lowercase and replaces spaces with underscores (e.g. <code className="font-mono text-[11px] text-accent-text">my_query_name.csv</code>). If unchecked, the original query name is preserved as-is.
                                    </span>
                                </div>
                            </label>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 bg-modal-bg border-t border-modal-border flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-modal-button-primary-bg hover:bg-modal-button-primary-hover text-modal-button-text rounded text-sm font-medium transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SettingsModal;
