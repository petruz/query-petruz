import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, CornerDownLeft } from 'lucide-react';
import clsx from 'clsx';
import DbLogo from './DbLogo';

const GROUP_ORDER = ['Commands', 'Queries', 'Connections'];
const MAX_RESULTS = 60;

/**
 * Score how well `text` matches `query`: substring matches rank highest (earlier = better),
 * then in-order character (subsequence) matches. Returns null when it doesn't match.
 */
const score = (text, query) => {
    const t = text.toLowerCase();
    const index = t.indexOf(query);
    if (index !== -1) return 1000 - index * 2 - (t.length - query.length) * 0.1;
    let ti = 0;
    let gaps = 0;
    for (const ch of query) {
        const found = t.indexOf(ch, ti);
        if (found === -1) return null;
        gaps += found - ti;
        ti = found + 1;
    }
    return 500 - gaps;
};

/**
 * Cmd/Ctrl+K command palette.
 * items: [{ id, group, label, hint?, shortcut?, icon?: Component, run: () => void }]
 */
const CommandPalette = ({ items, onClose }) => {
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef(null);
    const listRef = useRef(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const results = useMemo(() => {
        const q = query.trim().toLowerCase();
        let matched;
        if (!q) {
            matched = items.map((item, i) => ({ item, s: -i }));
        } else {
            matched = items
                .map((item) => {
                    const labelScore = score(item.label, q);
                    const hintScore = item.hint ? score(item.hint, q) : null;
                    const s = Math.max(labelScore ?? -Infinity, hintScore !== null ? hintScore - 300 : -Infinity);
                    return s === -Infinity ? null : { item, s };
                })
                .filter(Boolean);
        }
        // Group, then sort by score inside each group
        return GROUP_ORDER.flatMap((group) =>
            matched.filter(({ item }) => item.group === group).sort((a, b) => b.s - a.s).map(({ item }) => item)
        ).slice(0, MAX_RESULTS);
    }, [items, query]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [activeIndex]);

    const runItem = (item) => {
        onClose();
        // Let the palette unmount before running (e.g. so focus can move to the editor/filter)
        setTimeout(() => item.run(), 0);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (results[activeIndex]) runItem(results[activeIndex]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
        }
    };

    let lastGroup = null;

    return (
        <div
            className="fixed inset-0 z-[60] bg-surface-overlay flex justify-center items-start pt-[14vh]"
            onMouseDown={onClose}
        >
            <div
                className="w-[600px] max-w-[90vw] bg-surface-2 border border-line-strong rounded-lg shadow-2xl shadow-black/50 overflow-hidden"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center gap-2.5 px-3.5 h-12 border-b border-line">
                    <Search size={16} className="text-fg-faint flex-shrink-0" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Search queries, connections and commands..."
                        className="flex-1 bg-transparent text-[14px] text-fg placeholder-fg-faint focus:outline-none"
                    />
                    <kbd className="text-[10px] text-fg-faint border border-line rounded px-1.5 py-0.5 font-sans">Esc</kbd>
                </div>

                <div ref={listRef} className="max-h-[52vh] overflow-y-auto py-1.5">
                    {results.length === 0 && (
                        <div className="px-4 py-6 text-center text-sm text-fg-faint">No results</div>
                    )}
                    {results.map((item, index) => {
                        const showGroup = item.group !== lastGroup;
                        lastGroup = item.group;
                        const Icon = item.icon;
                        const isActive = index === activeIndex;
                        return (
                            <React.Fragment key={item.id}>
                                {showGroup && (
                                    <div className="px-3.5 pt-2 pb-1 text-[11px] font-semibold text-fg-faint">{item.group}</div>
                                )}
                                <div
                                    data-index={index}
                                    className={clsx(
                                        'mx-1.5 flex items-center gap-2.5 px-2.5 h-8 rounded cursor-pointer text-[13px]',
                                        isActive ? 'bg-accent-soft text-fg' : 'text-fg-muted'
                                    )}
                                    onMouseMove={() => setActiveIndex(index)}
                                    onClick={() => runItem(item)}
                                >
                                    {item.dbType
                                        ? <DbLogo type={item.dbType} size={14} />
                                        : Icon && <Icon size={14} className={clsx('flex-shrink-0', isActive ? 'text-accent-text' : 'text-fg-faint')} />}
                                    <span className={clsx('truncate', isActive && 'text-fg')}>{item.label}</span>
                                    {item.hint && <span className="truncate text-xs text-fg-faint">{item.hint}</span>}
                                    <span className="flex-1" />
                                    {item.shortcut && (
                                        <kbd className="text-[11px] text-fg-faint font-sans tracking-wide">{item.shortcut}</kbd>
                                    )}
                                    {isActive && !item.shortcut && <CornerDownLeft size={12} className="text-fg-faint" />}
                                </div>
                            </React.Fragment>
                        );
                    })}
                </div>

                <div className="flex items-center gap-4 px-3.5 h-8 border-t border-line text-[11px] text-fg-faint">
                    <span>↑↓ navigate</span>
                    <span>↵ run</span>
                    <span>esc close</span>
                </div>
            </div>
        </div>
    );
};

export default CommandPalette;
