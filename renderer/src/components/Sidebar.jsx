import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronRight, ChevronDown, Folder, FileText, Trash2, Database, RefreshCw, Search, FolderPlus, X } from 'lucide-react';
import clsx from 'clsx';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const ConnectionSelector = ({
    connections,
    activeConnectionId,
    onConnectionChange,
    onDeleteConnection,
    onEditConnection,
    connectionStatus,
    onReconnect
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    const activeConnection = connections.find(c => c.id === activeConnectionId);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (id) => {
        onConnectionChange(id);
        setIsOpen(false);
    };

    const handleDelete = (e, id) => {
        e.stopPropagation();
        onDeleteConnection(id);
    };

    const handleEdit = (e, conn) => {
        e.stopPropagation();
        onEditConnection(conn);
        setIsOpen(false);
    };

    const handleContextMenu = (e, conn) => {
        e.preventDefault();
        e.stopPropagation();
        onEditConnection(conn);
        setIsOpen(false);
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <div className="flex items-center gap-1 w-full">
                <button
                    className="flex-1 min-w-0 h-7 flex items-center justify-between bg-surface-0 border border-line text-fg text-[13px] rounded px-2 hover:bg-surface-hover transition-colors focus:outline-none focus:border-accent"
                    onClick={() => setIsOpen(!isOpen)}
                >
                    <div className="flex items-center gap-2 truncate min-w-0">
                        <Database
                            size={14}
                            className={clsx(
                                "flex-shrink-0",
                                connectionStatus === 'connected' ? "text-success" :
                                connectionStatus === 'connecting' ? "text-warning animate-pulse" :
                                connectionStatus === 'error' ? "text-danger" :
                                "text-tree-text-muted"
                            )}
                        />
                        <span className="truncate">
                            {activeConnection ? activeConnection.name : 'Select Connection'}
                        </span>
                        {connectionStatus === 'error' && (
                            <span className="text-[10px] text-danger font-medium flex-shrink-0">(disconnected)</span>
                        )}
                        {connectionStatus === 'connecting' && (
                            <span className="text-[10px] text-warning font-medium flex-shrink-0 animate-pulse">(connecting...)</span>
                        )}
                    </div>
                    <ChevronDown size={14} className="text-tree-text-muted flex-shrink-0 ml-1" />
                </button>
                {activeConnection && (
                    <button
                        className={clsx(
                            "h-7 w-7 flex items-center justify-center bg-surface-0 border border-line rounded hover:bg-surface-hover text-fg-muted hover:text-fg transition-colors flex-shrink-0",
                            connectionStatus === 'connecting' && "animate-spin text-warning"
                        )}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (onReconnect) onReconnect();
                            else onConnectionChange(activeConnection.id);
                        }}
                        title="Reconnect to database"
                    >
                        <RefreshCw size={13} />
                    </button>
                )}
            </div>

            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-surface-2 border border-line-strong rounded-lg shadow-xl shadow-black/30 z-50 max-h-60 overflow-y-auto py-1">
                    {connections.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-tree-text-muted italic">
                            No connections found
                        </div>
                    ) : (
                        connections.map(conn => (
                            <div
                                key={conn.id}
                                className={clsx(
                                    "flex items-center justify-between px-2.5 py-1.5 text-[13px] cursor-pointer hover:bg-tree-item-hover group",
                                    conn.id === activeConnectionId ? "bg-tree-item-selected-bg text-tree-item-selected-text" : "text-tree-text"
                                )}
                                onClick={() => handleSelect(conn.id)}
                                onContextMenu={(e) => handleContextMenu(e, conn)}
                                title={conn.id === activeConnectionId ? "Click to reconnect. Right-click to edit" : "Click to connect. Right-click to edit"}
                            >
                                <div className="flex items-center gap-2 truncate">
                                    <Database
                                        size={14}
                                        className={clsx(
                                            conn.id === activeConnectionId
                                                ? (connectionStatus === 'connected' ? "text-success" :
                                                   connectionStatus === 'connecting' ? "text-warning animate-pulse" :
                                                   connectionStatus === 'error' ? "text-danger" :
                                                   "text-tree-item-selected-text")
                                                : "text-tree-text-muted"
                                        )}
                                    />
                                    <span className="truncate">{conn.name}</span>
                                    {conn.id === activeConnectionId && connectionStatus === 'connected' && (
                                        <span className="text-[10px] text-success font-medium">●</span>
                                    )}
                                    {conn.id === activeConnectionId && connectionStatus === 'error' && (
                                        <span className="text-[10px] text-danger font-medium">disconnected</span>
                                    )}
                                </div>
                                <div className="flex gap-1">
                                    <button
                                        className="p-1 rounded hover:bg-tree-item-hover hover:text-tree-item-selected-text text-tree-text-muted opacity-0 group-hover:opacity-100 transition-all"
                                        onClick={(e) => handleEdit(e, conn)}
                                        title="Edit Connection"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                            <path d="m15 5 4 4" />
                                        </svg>
                                    </button>
                                    <button
                                        className="p-1 rounded hover:bg-ui-error-bg hover:text-ui-error-text text-tree-text-muted opacity-0 group-hover:opacity-100 transition-all"
                                        onClick={(e) => handleDelete(e, conn.id)}
                                        title="Delete Connection"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

const SortableTreeNode = ({ node, onSelect, selectedId, onContextMenu, level = 0, isSearching = false }) => {
    const [isOpenState, setIsOpen] = useState(true);
    // While searching, every folder in the filtered view is expanded
    const isOpen = isSearching || isOpenState;
    const isFolder = node.type === 'FOLDER';
    const isSelected = node.id === selectedId;

    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({
        id: node.id,
        data: { node, level },
        // Drag & drop works on the real tree only, not on a filtered view
        disabled: isSearching,
    });

    const style = {
        transform: CSS.Translate.toString(transform),
        transition,
        paddingLeft: `${level * 12 + 6}px`,
    };

    const handleClick = (e) => {
        e.stopPropagation();
        if (isFolder) {
            setIsOpen(!isOpen);
        } else {
            onSelect(node);
        }
    };

    const handleContextMenu = (e) => {
        if (onContextMenu) {
            onContextMenu(e, node);
        }
    };

    return (
        <div className={clsx(isDragging && "opacity-50")}>
            <div
                ref={setNodeRef}
                style={style}
                {...attributes}
                {...listeners}
                className={clsx(
                    "flex items-center gap-1.5 pr-2 py-1 cursor-pointer rounded text-[13px] leading-[18px] select-none",
                    isSelected && "bg-tree-item-selected-bg text-tree-item-selected-text hover:opacity-90",
                    !isSelected && "text-tree-text hover:bg-tree-item-hover"
                )}
                onClick={handleClick}
                onContextMenu={handleContextMenu}
            >
                <span className="text-tree-text-muted" onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }}>
                    {isFolder ? (
                        isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />
                    ) : (
                        <span className="block w-[13px]" /> // Spacer
                    )}
                </span>

                {isFolder ? (
                    <Folder size={14} className="text-tree-icon-folder flex-shrink-0" />
                ) : (
                    <FileText size={14} className="text-tree-icon-file flex-shrink-0" />
                )}

                <span className="truncate">{node.name}</span>
            </div>

            {isFolder && isOpen && node.children && (
                <div className="flex flex-col">
                    <SortableContext
                        items={node.children.map(child => child.id)}
                        strategy={verticalListSortingStrategy}
                    >
                        {node.children.map(child => (
                            <SortableTreeNode
                                key={child.id}
                                node={child}
                                onSelect={onSelect}
                                selectedId={selectedId}
                                onContextMenu={onContextMenu}
                                level={level + 1}
                                isSearching={isSearching}
                            />
                        ))}
                    </SortableContext>
                </div>
            )}
        </div>
    );
};

// View-only filter: keeps matching nodes (by name or SQL) and their ancestors.
const filterTree = (nodes, term) => {
    if (!nodes) return [];
    return nodes.reduce((acc, node) => {
        const selfMatch = node.name?.toLowerCase().includes(term) || node.query?.toLowerCase().includes(term);
        if (node.type === 'FOLDER') {
            const children = filterTree(node.children, term);
            if (selfMatch || children.length > 0) acc.push({ ...node, children: selfMatch && children.length === 0 ? node.children : children });
        } else if (selfMatch) {
            acc.push(node);
        }
        return acc;
    }, []);
};

const Sidebar = ({
    nodes,
    onSelect,
    selectedId,
    onContextMenu,
    onAddFolder,
    connections,
    activeConnectionId,
    onConnectionChange,
    onDeleteConnection,
    onEditConnection,
    connectionStatus,
    onReconnect
}) => {
    const [search, setSearch] = useState('');
    const term = search.trim().toLowerCase();
    const isSearching = term.length > 0;
    const visibleNodes = useMemo(() => (isSearching ? filterTree(nodes, term) : nodes), [nodes, term, isSearching]);

    return (
        <div className="flex flex-col h-full bg-tree-bg">
            {/* Connection Selector */}
            <div className="p-2 pb-1.5">
                <ConnectionSelector
                    connections={connections}
                    activeConnectionId={activeConnectionId}
                    onConnectionChange={onConnectionChange}
                    onDeleteConnection={onDeleteConnection}
                    onEditConnection={onEditConnection}
                    connectionStatus={connectionStatus}
                    onReconnect={onReconnect}
                />
            </div>

            {/* Query search */}
            <div className="px-2 pb-2 border-b border-line">
                <div className="relative">
                    <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-fg-faint pointer-events-none" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') setSearch(''); }}
                        placeholder="Search queries..."
                        className="w-full h-7 pl-7 pr-7 text-[13px] bg-surface-0 border border-line rounded text-fg placeholder-fg-faint focus:outline-none focus:border-accent transition-colors"
                    />
                    {isSearching && (
                        <button
                            onClick={() => setSearch('')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-fg-faint hover:text-fg"
                            title="Clear search"
                        >
                            <X size={12} />
                        </button>
                    )}
                </div>
            </div>

            {/* Section header */}
            <div className="flex items-center justify-between pl-3 pr-2 pt-2 pb-1">
                <span className="text-[11px] font-semibold text-fg-faint">Queries</span>
                <button
                    onClick={onAddFolder}
                    className="p-1 rounded text-fg-faint hover:text-fg hover:bg-surface-hover transition-colors"
                    title="Add Folder"
                >
                    <FolderPlus size={13} />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto px-1.5 pb-10 flex flex-col">
                {isSearching && visibleNodes.length === 0 && (
                    <div className="px-2 py-3 text-xs text-fg-faint">No queries match &quot;{search}&quot;</div>
                )}
                {visibleNodes && (
                    <SortableContext
                        items={visibleNodes.map(node => node.id)}
                        strategy={verticalListSortingStrategy}
                    >
                        {visibleNodes.map(node => (
                            <SortableTreeNode
                                key={node.id}
                                node={node}
                                onSelect={onSelect}
                                selectedId={selectedId}
                                onContextMenu={onContextMenu}
                                isSearching={isSearching}
                            />
                        ))}
                    </SortableContext>
                )}
            </div>
        </div>
    );
};

export default Sidebar;
