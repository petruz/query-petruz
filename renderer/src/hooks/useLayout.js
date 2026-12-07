import { useState, useEffect, useRef, useCallback } from 'react';

const STORAGE_KEY = 'qm_layout';

const DEFAULTS = {
    sidebarWidth: 256,
    editorHeight: 300,
    footerHeight: 32,
    isEditorVisible: true,
    isSidebarVisible: true,
};

const LIMITS = {
    sidebarWidth: [180, 600],
    editorHeight: [100, Infinity], // upper bound computed from the window height
    footerHeight: [24, 200],
};

const clamp = (value, [min, max]) => Math.min(Math.max(value, min), max);

const loadLayout = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        const layout = { ...DEFAULTS };
        for (const key of Object.keys(DEFAULTS)) {
            if (typeof saved[key] === typeof DEFAULTS[key]) layout[key] = saved[key];
        }
        layout.sidebarWidth = clamp(layout.sidebarWidth, LIMITS.sidebarWidth);
        layout.editorHeight = clamp(layout.editorHeight, LIMITS.editorHeight);
        layout.footerHeight = clamp(layout.footerHeight, LIMITS.footerHeight);
        return layout;
    } catch {
        return { ...DEFAULTS };
    }
};

/**
 * Custom hook to manage resizable panel layout
 * Handles sidebar, editor, and footer panel dimensions, visibility and resizing.
 * Sizes and visibility are persisted in localStorage.
 */
export function useLayout() {
    const [layout, setLayout] = useState(loadLayout);
    // Which splitter is being dragged: 'sidebar' | 'editor' | 'footer' | null
    const [activeSplitter, setActiveSplitter] = useState(null);

    // Pointer offset captured at drag start, so sizes stay relative to the panel
    // being resized rather than to the window edges.
    const dragOffset = useRef(0);

    const update = useCallback((patch) => setLayout((prev) => ({ ...prev, ...patch })), []);

    // Persist layout (skipped while dragging, saved once on release)
    useEffect(() => {
        if (activeSplitter) return;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    }, [layout, activeSplitter]);

    useEffect(() => {
        if (!activeSplitter) return undefined;

        const handleMouseMove = (e) => {
            if (activeSplitter === 'sidebar') {
                update({ sidebarWidth: clamp(e.clientX - dragOffset.current, LIMITS.sidebarWidth) });
            } else if (activeSplitter === 'editor') {
                const max = Math.max(LIMITS.editorHeight[0], window.innerHeight - 200);
                update({ editorHeight: clamp(e.clientY - dragOffset.current, [LIMITS.editorHeight[0], max]) });
            } else if (activeSplitter === 'footer') {
                update({ footerHeight: clamp(dragOffset.current - e.clientY, LIMITS.footerHeight) });
            }
        };

        const handleMouseUp = () => setActiveSplitter(null);

        document.body.style.cursor = activeSplitter === 'sidebar' ? 'col-resize' : 'row-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [activeSplitter, update]);

    // Resize start handlers
    const startResizingSidebar = (e) => {
        e.preventDefault();
        dragOffset.current = e.clientX - layout.sidebarWidth;
        setActiveSplitter('sidebar');
    };

    const startResizingEditor = (e) => {
        e.preventDefault();
        dragOffset.current = e.clientY - layout.editorHeight;
        setActiveSplitter('editor');
    };

    const startResizingFooter = (e) => {
        e.preventDefault();
        dragOffset.current = e.clientY + layout.footerHeight;
        setActiveSplitter('footer');
    };

    return {
        sidebarWidth: layout.sidebarWidth,
        editorHeight: layout.editorHeight,
        footerHeight: layout.footerHeight,
        isEditorVisible: layout.isEditorVisible,
        isSidebarVisible: layout.isSidebarVisible,
        activeSplitter,
        setIsEditorVisible: (visible) => update({ isEditorVisible: visible }),
        setIsSidebarVisible: (visible) => update({ isSidebarVisible: visible }),
        toggleEditor: () => setLayout((prev) => ({ ...prev, isEditorVisible: !prev.isEditorVisible })),
        toggleSidebar: () => setLayout((prev) => ({ ...prev, isSidebarVisible: !prev.isSidebarVisible })),
        // Double-click on a splitter restores the default size
        resetSidebarWidth: () => update({ sidebarWidth: DEFAULTS.sidebarWidth }),
        resetEditorHeight: () => update({ editorHeight: DEFAULTS.editorHeight }),
        resetFooterHeight: () => update({ footerHeight: DEFAULTS.footerHeight }),
        startResizingSidebar,
        startResizingEditor,
        startResizingFooter,
    };
}
