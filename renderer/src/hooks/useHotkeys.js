import { useEffect, useRef } from 'react';
import { isMac } from '../services/queryPetruzApi';

/** Display prefix for the platform modifier key. */
export const MOD_LABEL = isMac ? '⌘' : 'Ctrl+';

/**
 * Global keyboard shortcuts with the platform modifier (Cmd on macOS, Ctrl elsewhere).
 * `bindings` maps a key (as in KeyboardEvent.key, lowercase) to a handler.
 * The listener runs in the capture phase so shortcuts also work inside the SQL editor
 * textarea, before the editor's own key handling (e.g. Enter = newline).
 */
export function useHotkeys(bindings) {
    const bindingsRef = useRef(bindings);
    bindingsRef.current = bindings;

    useEffect(() => {
        const handleKeyDown = (e) => {
            const mod = isMac ? e.metaKey : e.ctrlKey;
            if (!mod || e.altKey || e.shiftKey) return;
            const handler = bindingsRef.current[e.key.toLowerCase()];
            if (!handler) return;
            e.preventDefault();
            e.stopPropagation();
            handler(e);
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, []);
}
