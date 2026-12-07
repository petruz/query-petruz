import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, MessageSquare } from 'lucide-react';
import MarkdownComment from './MarkdownComment';

const STORAGE_KEY = 'qm_comment_panel';
const MIN_WIDTH = 280;
const MIN_HEIGHT = 160;
const TITLE_BAR_HEIGHT = 40; // keep the panel below the window title bar

const defaultGeometry = () => ({
    width: 440,
    height: 320,
    x: Math.max(16, window.innerWidth - 440 - 32),
    y: TITLE_BAR_HEIGHT + 56,
});

// Keep the panel fully inside the window
const clampGeometry = ({ x, y, width, height }) => {
    const maxW = Math.max(MIN_WIDTH, window.innerWidth - 16);
    const maxH = Math.max(MIN_HEIGHT, window.innerHeight - TITLE_BAR_HEIGHT - 16);
    const w = Math.min(Math.max(width, MIN_WIDTH), maxW);
    const h = Math.min(Math.max(height, MIN_HEIGHT), maxH);
    return {
        width: w,
        height: h,
        x: Math.min(Math.max(x, 8), window.innerWidth - w - 8),
        y: Math.min(Math.max(y, TITLE_BAR_HEIGHT + 8), window.innerHeight - h - 8),
    };
};

const loadGeometry = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (saved && ['x', 'y', 'width', 'height'].every((k) => typeof saved[k] === 'number')) return clampGeometry(saved);
    } catch { /* fall back to default */ }
    return clampGeometry(defaultGeometry());
};

// Resize handles: edges and corners
const HANDLES = [
    { dir: 'n', className: 'top-0 left-2 right-2 h-1.5 cursor-ns-resize' },
    { dir: 's', className: 'bottom-0 left-2 right-2 h-1.5 cursor-ns-resize' },
    { dir: 'w', className: 'left-0 top-2 bottom-2 w-1.5 cursor-ew-resize' },
    { dir: 'e', className: 'right-0 top-2 bottom-2 w-1.5 cursor-ew-resize' },
    { dir: 'nw', className: 'top-0 left-0 w-3 h-3 cursor-nwse-resize' },
    { dir: 'ne', className: 'top-0 right-0 w-3 h-3 cursor-nesw-resize' },
    { dir: 'sw', className: 'bottom-0 left-0 w-3 h-3 cursor-nesw-resize' },
    { dir: 'se', className: 'bottom-0 right-0 w-3 h-3 cursor-nwse-resize' },
];

/**
 * Floating comment panel: draggable by its header, resizable from any edge/corner,
 * always on top of the application content (it cannot be sent behind); it can only be closed.
 * Position and size are remembered.
 */
const CommentPanel = ({ queryName, comment, onClose }) => {
    const [geometry, setGeometry] = useState(loadGeometry);
    const [interaction, setInteraction] = useState(null); // { type: 'move' | 'resize', dir, startX, startY, start }
    const geometryRef = useRef(geometry);
    geometryRef.current = geometry;

    // Persist once an interaction ends
    useEffect(() => {
        if (!interaction) localStorage.setItem(STORAGE_KEY, JSON.stringify(geometry));
    }, [geometry, interaction]);

    // Keep inside the window when it is resized
    useEffect(() => {
        const onResize = () => setGeometry((g) => clampGeometry(g));
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        if (!interaction) return undefined;
        const { type, dir, startX, startY, start } = interaction;

        const onMove = (e) => {
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (type === 'move') {
                setGeometry(clampGeometry({ ...start, x: start.x + dx, y: start.y + dy }));
                return;
            }
            let { x, y, width, height } = start;
            if (dir.includes('e')) width = start.width + dx;
            if (dir.includes('s')) height = start.height + dy;
            if (dir.includes('w')) {
                width = Math.max(MIN_WIDTH, start.width - dx);
                x = start.x + start.width - width;
            }
            if (dir.includes('n')) {
                height = Math.max(MIN_HEIGHT, start.height - dy);
                y = start.y + start.height - height;
            }
            setGeometry(clampGeometry({ x, y, width, height }));
        };
        const onUp = () => setInteraction(null);

        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        return () => {
            document.body.style.userSelect = '';
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
    }, [interaction]);

    const begin = useCallback((type, dir) => (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        setInteraction({ type, dir, startX: e.clientX, startY: e.clientY, start: geometryRef.current });
    }, []);

    return (
        <div
            className="fixed z-40 flex flex-col bg-surface-2 border border-line-strong rounded-lg shadow-2xl shadow-black/50 overflow-hidden"
            style={{ left: geometry.x, top: geometry.y, width: geometry.width, height: geometry.height }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
            role="dialog"
            aria-label="Query comment"
        >
            {/* Header: drag handle */}
            <div
                className="h-9 flex-shrink-0 flex items-center gap-2 pl-3 pr-1.5 bg-surface-1 border-b border-line cursor-move select-none"
                onMouseDown={begin('move')}
                onDoubleClick={() => setGeometry(clampGeometry(defaultGeometry()))}
                title="Drag to move, double-click to reset"
            >
                <MessageSquare size={13} className="text-accent-text flex-shrink-0" />
                <span className="text-[12px] font-medium text-fg truncate">{queryName}</span>
                <span className="text-[11px] text-fg-faint flex-shrink-0">Comment</span>
                <span className="flex-1" />
                <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={onClose}
                    className="p-1 rounded text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors"
                    title="Close"
                >
                    <X size={14} />
                </button>
            </div>

            <div className="flex-1 overflow-auto px-4 py-3 text-[13px] select-text">
                <MarkdownComment content={comment} textSize="text-[13px]" />
            </div>

            {HANDLES.map(({ dir, className }) => (
                <div key={dir} className={`absolute ${className}`} onMouseDown={begin('resize', dir)} />
            ))}
        </div>
    );
};

export default CommentPanel;
