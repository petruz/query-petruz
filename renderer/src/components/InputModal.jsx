import React, { useState, useEffect, useRef } from 'react';

const InputModal = ({ title, initialValue, onConfirm, onCancel }) => {
    const [value, setValue] = useState(initialValue || '');
    const inputRef = useRef(null);

    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, []);

    const handleSubmit = (e) => {
        e.preventDefault();
        onConfirm(value);
    };

    return (
        <div className="fixed inset-0 bg-surface-overlay flex items-center justify-center z-50">
            <div className="bg-surface-2 border border-line-strong rounded-lg shadow-xl p-4 w-80">
                <h3 className="text-lg font-medium text-fg mb-4">{title}</h3>
                <form onSubmit={handleSubmit}>
                    <input
                        ref={inputRef}
                        type="text"
                        className="w-full bg-surface-0 border border-line-strong rounded px-3 py-2 text-fg focus:outline-none focus:border-accent mb-4"
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={onCancel}
                            className="px-3 py-1.5 text-sm text-fg-muted hover:text-fg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-3 py-1.5 text-sm bg-primary text-primary-fg rounded hover:bg-primary-hover transition-colors"
                        >
                            Confirm
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default InputModal;
