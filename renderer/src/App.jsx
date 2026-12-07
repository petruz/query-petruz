import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import QueryEditor from './components/QueryEditor';
import ResultsTable from './components/ResultsTable';
import StatusFooter from './components/StatusFooter';
import TitleBar from './components/TitleBar';
import ContextMenu from './components/ContextMenu';
import InputModal from './components/InputModal';
import CommentModal from './components/CommentModal';
import ConnectionModal from './components/ConnectionModal';
import ConnectionsTransferModal from './components/ConnectionsTransferModal';
import AboutModal from './components/AboutModal';
import SettingsModal from './components/SettingsModal';
import ChartConfigModal from './components/ChartConfigModal';
import ChartMenu from './components/ChartMenu';
import CommandPalette from './components/CommandPalette';
import Splitter from './components/Splitter';
import QueryHeader from './components/QueryHeader';
import CommentPanel from './components/CommentPanel';
import {
    Search, Play, Save, PanelLeft, PanelTop, Filter, Plug, FileUp, FolderOpen,
    FolderDown, Upload, Download, SunMoon, Settings, Info, FileText, Database,
} from 'lucide-react';
import { DndContext, DragOverlay } from '@dnd-kit/core';
import { useTheme } from './context/ThemeContext';
import { useLayout } from './hooks/useLayout';
import { useModals } from './hooks/useModals';
import { useConnections } from './hooks/useConnections';
import { useQueryExecution } from './hooks/useQueryExecution';
import { useQueryTree } from './hooks/useQueryTree';
import { useHotkeys, MOD_LABEL } from './hooks/useHotkeys';
import { queryPetruzApi, desktopShell } from './services/queryPetruzApi';
import { dbTypeOf } from './utils/dbType';
import { getCharts, getDefaultChart } from './utils/charts';

// Chart.js is only needed in chart view: load it on demand.
const ChartView = lazy(() => import('./components/ChartView'));

function App() {
    // Theme
    const { theme, switchTheme } = useTheme();

    // Custom hooks
    const layout = useLayout();
    const modals = useModals();
    const connections = useConnections();
    const queryTree = useQueryTree();
    const queryExecution = useQueryExecution(queryTree.selectedQuery, connections.markDisconnected);

    // Connection editing state
    const [editingConnection, setEditingConnection] = React.useState(null);
    // Charts: the modal edits one chart ({ query, chart: null for a new one }); the active chart
    // is per session and starts from the query's default chart.
    const [chartModal, setChartModal] = useState(null);
    const [activeChartId, setActiveChartId] = useState(null);
    const [commentModalQuery, setCommentModalQuery] = React.useState(null);
    const [visibleRowCount, setVisibleRowCount] = useState(null);
    const [isPaletteOpen, setIsPaletteOpen] = useState(false);
    // Floating comment panel: { name, comment } of the query it was opened for
    const [commentPanel, setCommentPanel] = useState(null);
    const filterInputRef = useRef(null);
    const [settings, setSettings] = React.useState(() => {
        return {
            normalizeExportFileName: localStorage.getItem('qm_normalize_export_filename') === 'true',
        };
    });
    const headerComment = queryTree.selectedQuery?.comment || queryExecution.queryComments;

    const handleUpdateSettings = (newSettings) => {
        setSettings((prev) => {
            const updated = { ...prev, ...newSettings };
            if (newSettings.normalizeExportFileName !== undefined) {
                localStorage.setItem('qm_normalize_export_filename', String(newSettings.normalizeExportFileName));
            }
            return updated;
        });
    };

    const getExportFileName = () => {
        const rawName = queryTree.selectedQuery?.name || '';
        if (!rawName.trim()) return 'query-results';
        if (settings.normalizeExportFileName) {
            return rawName.trim().replace(/\s+/g, '_').toLowerCase();
        }
        return rawName.trim();
    };

    // Update SQL when another query is selected (not when the selected one is updated, e.g. its
    // charts are saved: that must keep the current results).
    const selectedQueryId = queryTree.selectedQuery?.id;
    useEffect(() => {
        if (queryTree.selectedQuery) {
            queryExecution.updateSqlFromQuery(queryTree.selectedQuery);
            setActiveChartId(getDefaultChart(queryTree.selectedQuery)?.id ?? null);
        }
        // Only when the selected query changes: queryExecution is a new object on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedQueryId]);

    const charts = getCharts(queryTree.selectedQuery);
    const activeChart = charts.find((c) => c.id === activeChartId) || null;

    // Handle query save
    const handleSaveQuery = () => {
        if (!queryTree.selectedQuery) return;
        queryTree.handleSaveQuery(queryTree.selectedQuery, queryExecution.sql);
    };

    // Handle modal actions
    const handleModalConfirm = (value) => {
        if (modals.modal.type === 'RENAME') {
            queryTree.handleRename(modals.modal.node, value);
        } else if (modals.modal.type === 'ADD_FOLDER') {
            queryTree.handleAddFolder(value, modals.modal.parentNode);
        } else if (modals.modal.type === 'ADD_QUERY') {
            queryTree.handleAddQuery(value, modals.modal.parentNode);
        }
        modals.setModal(null);
    };

    const handleNewConnection = () => {
        setEditingConnection(null);
        modals.setConnectionModal(true);
    };

    // Handle connection edit
    const handleEditConnection = (connection) => {
        setEditingConnection(connection);
        modals.setConnectionModal(true);
    };

    // Handle connection select or reconnect
    const handleConnectionChange = async (id) => {
        queryExecution.setError(null);
        await connections.selectConnection(id);
    };

    const handleReconnect = async () => {
        queryExecution.setError(null);
        await connections.reconnect();
    };

    // Charts
    const showChart = (chartId) => {
        setActiveChartId(chartId);
        queryExecution.setViewMode('chart');
    };

    const handleSaveChart = (chart) => {
        const { query } = chartModal;
        queryTree.handleSaveChart(query, chart);
        setChartModal(null);
        if (query.id === selectedQueryId) showChart(chart.id);
    };

    const handleDeleteChart = (chartId) => {
        const { query } = chartModal;
        queryTree.handleDeleteChart(query, chartId);
        setChartModal(null);
        if (query.id === selectedQueryId && chartId === activeChartId) {
            setActiveChartId(null);
            queryExecution.setViewMode('grid');
        }
    };

    const handleImportDriver = async () => {
        try {
            const result = await queryPetruzApi.importJdbcDriver();
            if (!result.canceled) alert(`Imported ${result.fileName}. Open a new connection to refresh the driver list.`);
        } catch (error) {
            alert(`Failed to import JDBC driver: ${error.message}`);
        }
    };

    const menuProps = {
        onOpenLibrary: queryTree.handleOpenLibrary,
        onSaveLibrary: queryTree.handleSaveLibrary,
        onNewConnection: handleNewConnection,
        onImportDriver: handleImportDriver,
        onLoadConnections: connections.handleLoadConnectionsFromFile,
        onSaveConnections: connections.handleSaveConnectionsToFile,
        onAbout: () => modals.setAboutModal(true),
        onOpenSettings: () => modals.setSettingsModal(true),
    };

    // Native macOS menu → same handlers as the in-app menu bar.
    // A ref keeps the subscription stable while always calling the latest handlers.
    const menuPropsRef = useRef(menuProps);
    menuPropsRef.current = menuProps;
    useEffect(() => desktopShell.onMenuAction((action) => {
        const m = menuPropsRef.current;
        const actions = {
            'open-library': m.onOpenLibrary,
            'save-library': m.onSaveLibrary,
            'new-connection': m.onNewConnection,
            'import-driver': m.onImportDriver,
            'load-connections': m.onLoadConnections,
            'save-connections': m.onSaveConnections,
            'about': m.onAbout,
            'settings': m.onOpenSettings,
        };
        actions[action]?.();
    }), []);

    // Keep native chrome (window background, controls overlay) in sync with the mode
    useEffect(() => {
        desktopShell.setTheme(theme);
    }, [theme]);

    const hasResults = !!queryExecution.results?.rows;
    const totalRows = queryExecution.results?.rows?.length ?? 0;
    const isFiltering = queryExecution.filterText.trim() !== '';
    const isDirty = Boolean(queryTree.selectedQuery) && queryExecution.sql !== (queryTree.selectedQuery.query || '');
    const canExecute = !queryExecution.loading && Boolean(queryExecution.sql);

    const executeIfReady = () => {
        if (canExecute) queryExecution.handleExecute();
    };

    const focusResultsFilter = () => {
        filterInputRef.current?.focus();
        filterInputRef.current?.select();
    };

    const isAnyModalOpen = Boolean(
        modals.modal || modals.connectionModal || connections.transfer || modals.aboutModal || modals.settingsModal || commentModalQuery || chartModal
    );

    // Keyboard shortcuts (Cmd on macOS, Ctrl elsewhere)
    useHotkeys({
        k: () => { if (!isAnyModalOpen) setIsPaletteOpen((open) => !open); },
        enter: () => { if (!isAnyModalOpen && !isPaletteOpen) executeIfReady(); },
        s: () => { if (!isAnyModalOpen && !isPaletteOpen && isDirty) handleSaveQuery(); },
        b: () => { if (!isAnyModalOpen && !isPaletteOpen) layout.toggleSidebar(); },
        f: () => { if (!isAnyModalOpen && !isPaletteOpen) focusResultsFilter(); },
    });

    // Extra native-menu actions (macOS) for the shortcut-driven commands
    const shortcutActionsRef = useRef({});
    shortcutActionsRef.current = {
        'execute': executeIfReady,
        'save-query': () => { if (isDirty) handleSaveQuery(); },
        'command-palette': () => setIsPaletteOpen(true),
        'toggle-sidebar': layout.toggleSidebar,
        'toggle-editor': layout.toggleEditor,
        'focus-filter': focusResultsFilter,
    };
    useEffect(() => desktopShell.onMenuAction((action) => shortcutActionsRef.current[action]?.()), []);

    // Command palette entries: commands, saved queries (with folder path), connections
    const paletteItems = React.useMemo(() => {
        if (!isPaletteOpen) return [];
        const otherTheme = theme === 'light' ? 'dark' : 'light';
        const commands = [
            { id: 'cmd:execute', label: 'Execute query', icon: Play, shortcut: `${MOD_LABEL}↵`, run: executeIfReady },
            { id: 'cmd:save', label: 'Save query changes', icon: Save, shortcut: `${MOD_LABEL}S`, run: handleSaveQuery },
            { id: 'cmd:filter', label: 'Filter results', icon: Filter, shortcut: `${MOD_LABEL}F`, run: focusResultsFilter },
            { id: 'cmd:sidebar', label: layout.isSidebarVisible ? 'Hide sidebar' : 'Show sidebar', icon: PanelLeft, shortcut: `${MOD_LABEL}B`, run: layout.toggleSidebar },
            { id: 'cmd:editor', label: layout.isEditorVisible ? 'Hide editor' : 'Show editor', icon: PanelTop, run: layout.toggleEditor },
            { id: 'cmd:new-connection', label: 'New connection', icon: Plug, run: handleNewConnection },
            { id: 'cmd:import-driver', label: 'Import JDBC driver', icon: FileUp, run: handleImportDriver },
            { id: 'cmd:open-library', label: 'Open library', icon: FolderOpen, run: queryTree.handleOpenLibrary },
            { id: 'cmd:save-library', label: 'Save library', icon: FolderDown, run: queryTree.handleSaveLibrary },
            { id: 'cmd:load-connections', label: 'Load connections', icon: Upload, run: connections.handleLoadConnectionsFromFile },
            { id: 'cmd:save-connections', label: 'Save connections', icon: Download, run: connections.handleSaveConnectionsToFile },
            { id: 'cmd:theme', label: `Switch to ${otherTheme} mode`, icon: SunMoon, run: () => switchTheme(otherTheme) },
            { id: 'cmd:settings', label: 'Settings', icon: Settings, run: () => modals.setSettingsModal(true) },
            { id: 'cmd:about', label: 'About l.s.d.b', icon: Info, run: () => modals.setAboutModal(true) },
        ].map((c) => ({ ...c, group: 'Commands' }));

        const queries = [];
        const walk = (nodes, path) => {
            for (const node of nodes || []) {
                if (node.type === 'FOLDER') walk(node.children, [...path, node.name]);
                else queries.push({
                    id: `query:${node.id}`,
                    group: 'Queries',
                    label: node.name,
                    hint: path.join(' / '),
                    icon: FileText,
                    run: () => queryTree.handleSelectQuery(node),
                });
            }
        };
        walk(queryTree.treeData, []);

        const connectionItems = connections.connections.map((conn) => ({
            id: `connection:${conn.id}`,
            group: 'Connections',
            label: conn.name,
            hint: conn.id === connections.activeConnectionId ? 'active · reconnect' : 'connect',
            icon: Database,
            dbType: dbTypeOf(conn), // shown as the database logo
            run: () => handleConnectionChange(conn.id),
        }));

        return [...commands, ...queries, ...connectionItems];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPaletteOpen]);

    return (
        <DndContext sensors={queryTree.sensors} onDragStart={queryTree.handleDragStart} onDragEnd={queryTree.handleDragEnd}>
            <div className="flex flex-col h-screen bg-ui-bg-primary text-ui-text-primary overflow-hidden font-sans" onClick={() => modals.setContextMenu(null)}>
                {/* Title bar + toolbar */}
                <TitleBar
                    theme={theme}
                    menuProps={menuProps}
                    isEditorVisible={layout.isEditorVisible}
                    onToggleEditor={layout.toggleEditor}
                    isSidebarVisible={layout.isSidebarVisible}
                    onToggleSidebar={layout.toggleSidebar}
                    onOpenPalette={() => setIsPaletteOpen(true)}
                    onExecute={queryExecution.handleExecute}
                    canExecute={canExecute}
                />

                <div className="flex flex-1 overflow-hidden">
                    {/* Sidebar */}
                    {layout.isSidebarVisible && (
                    <div
                        className="flex flex-col border-r border-ui-border relative flex-shrink-0"
                        style={{ width: layout.sidebarWidth }}
                    >
                        <Sidebar
                            nodes={queryTree.treeData}
                            onSelect={queryTree.handleSelectQuery}
                            selectedId={queryTree.selectedQuery?.id}
                            onContextMenu={modals.handleNodeContextMenu}
                            onAddFolder={() => modals.setModal({ type: 'ADD_FOLDER' })}
                            connections={connections.connections}
                            activeConnectionId={connections.activeConnectionId}
                            onConnectionChange={handleConnectionChange}
                            onDeleteConnection={connections.handleDeleteConnection}
                            onEditConnection={handleEditConnection}
                            connectionStatus={connections.connectionStatus}
                            onReconnect={handleReconnect}
                        />

                        <Splitter
                            edge="right"
                            active={layout.activeSplitter === 'sidebar'}
                            onMouseDown={layout.startResizingSidebar}
                            onDoubleClick={layout.resetSidebarWidth}
                        />
                    </div>
                    )}

                    {/* Main Content */}
                    <div className="flex-1 flex flex-col min-w-0 h-full">
                        {/* Query title (aligned with the SQL text), comment, save */}
                        <QueryHeader
                            queryName={queryTree.selectedQuery?.name}
                            comment={headerComment}
                            isDirty={isDirty}
                            onSave={handleSaveQuery}
                            onOpenComment={() => setCommentPanel({ name: queryTree.selectedQuery?.name || 'Query', comment: headerComment })}
                        />

                        {/* Top: Editor */}
                        {layout.isEditorVisible && (
                            <div
                                className="flex flex-col bg-editor-bg border-b border-editor-border relative flex-shrink-0"
                                style={{ height: layout.editorHeight }}
                            >
                                <div className="flex-1 relative overflow-hidden">
                                    <QueryEditor value={queryExecution.sql} onChange={queryExecution.setSql} />
                                </div>
                                <Splitter
                                    edge="bottom"
                                    active={layout.activeSplitter === 'editor'}
                                    onMouseDown={layout.startResizingEditor}
                                    onDoubleClick={layout.resetEditorHeight}
                                />
                            </div>
                        )}

                        {/* Middle: Results */}
                        <div className="flex-1 overflow-hidden bg-grid-bg flex flex-col min-h-0">
                            {/* Results bar: filter, row count, view toggle */}
                            <div className="h-9 flex-shrink-0 flex items-center gap-3 px-2 bg-surface-1 border-b border-line select-none">
                                <div className="relative">
                                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-fg-faint pointer-events-none" size={13} />
                                    <input
                                        ref={filterInputRef}
                                        type="text"
                                        placeholder={`Filter results... (${MOD_LABEL}F)`}
                                        value={queryExecution.filterText}
                                        onChange={(e) => queryExecution.setFilterText(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Escape') queryExecution.setFilterText(''); }}
                                        className="h-7 w-64 pl-7 pr-2 text-[13px] bg-surface-0 border border-line rounded text-fg placeholder-fg-faint focus:outline-none focus:border-accent transition-colors"
                                    />
                                </div>
                                <span className="text-xs text-fg-muted tabular-nums">
                                    {!hasResults
                                        ? 'No results'
                                        : isFiltering && visibleRowCount !== null
                                            ? `${visibleRowCount} of ${totalRows} rows`
                                            : `${totalRows} ${totalRows === 1 ? 'row' : 'rows'}`}
                                </span>
                                <div className="flex-1" />
                                {queryTree.selectedQuery && (
                                    <ChartMenu
                                        viewMode={queryExecution.viewMode}
                                        charts={charts}
                                        activeChart={activeChart}
                                        onShowGrid={() => queryExecution.setViewMode('grid')}
                                        onSelectChart={showChart}
                                        onNewChart={() => setChartModal({ query: queryTree.selectedQuery, chart: null })}
                                        onEditChart={() => setChartModal({ query: queryTree.selectedQuery, chart: activeChart })}
                                    />
                                )}
                            </div>

                            {queryExecution.error && (
                                <div className="px-4 py-2.5 text-sm bg-ui-error-bg text-ui-error-text border-b border-ui-error-border flex-shrink-0 font-mono whitespace-pre-wrap">
                                    {queryExecution.error}
                                </div>
                            )}
                            <div className="flex-1 overflow-auto">
                                {queryExecution.viewMode === 'chart' && activeChart ? (
                                    <div className="h-full w-full bg-grid-bg">
                                        <div ref={queryExecution.chartViewRef} className="h-full w-full">
                                            <Suspense fallback={null}>
                                                <ChartView
                                                    results={queryExecution.results}
                                                    chartConfig={activeChart}
                                                />
                                            </Suspense>
                                        </div>
                                    </div>
                                ) : (
                                    <ResultsTable
                                        ref={queryExecution.resultsTableRef}
                                        results={queryExecution.results}
                                        loading={queryExecution.loading}
                                        filterText={queryExecution.filterText}
                                        queryName={getExportFileName()}
                                        onVisibleCountChange={setVisibleRowCount}
                                    />
                                )}
                            </div>

                            {/* Bottom: Footer */}
                            <div
                                className="relative bg-ui-bg-secondary border-t border-ui-border flex-shrink-0"
                                style={{ height: layout.footerHeight }}
                            >
                                <Splitter
                                    edge="top"
                                    active={layout.activeSplitter === 'footer'}
                                    onMouseDown={layout.startResizingFooter}
                                    onDoubleClick={layout.resetFooterHeight}
                                />
                                <StatusFooter
                                    executionTime={queryExecution.results?.executionTimeMs}
                                    rowCount={queryExecution.results?.rows?.length}
                                    onExportCSV={() => queryExecution.handleExportCSV(getExportFileName())}
                                    onExportExcel={() => queryExecution.handleExportExcel(getExportFileName())}
                                    onExportPDF={() => queryExecution.handleExportPDF(getExportFileName())}
                                    onExportChartImage={() => queryExecution.handleExportChartImage(getExportFileName())}
                                    onExportChartPDF={() => queryExecution.handleExportChartPDF(getExportFileName())}
                                    hasResults={!!queryExecution.results && queryExecution.results.rows && queryExecution.results.rows.length > 0}
                                    viewMode={queryExecution.viewMode}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {commentPanel && (
                    <CommentPanel
                        queryName={commentPanel.name}
                        comment={commentPanel.comment}
                        onClose={() => setCommentPanel(null)}
                    />
                )}

                {isPaletteOpen && (
                    <CommandPalette items={paletteItems} onClose={() => setIsPaletteOpen(false)} />
                )}

                {/* Modals & Menus */}
                {modals.contextMenu && (
                    <ContextMenu
                        x={modals.contextMenu.x}
                        y={modals.contextMenu.y}
                        onClose={() => modals.setContextMenu(null)}
                        onRename={() => {
                            modals.setModal({ type: 'RENAME', node: modals.contextMenu.node });
                            modals.setContextMenu(null);
                        }}
                        onDelete={() => {
                            queryTree.handleDelete(modals.contextMenu.node);
                            modals.setContextMenu(null);
                        }}
                        onAddQuery={() => {
                            modals.setModal({ type: 'ADD_QUERY', parentNode: modals.contextMenu.node });
                            modals.setContextMenu(null);
                        }}
                        onAddFolder={() => {
                            modals.setModal({ type: 'ADD_FOLDER', parentNode: modals.contextMenu.node });
                            modals.setContextMenu(null);
                        }}
                        onConfigureChart={() => {
                            setChartModal({ query: modals.contextMenu.node, chart: null });
                            modals.setContextMenu(null);
                        }}
                        onEditComment={() => {
                            setCommentModalQuery(modals.contextMenu.node);
                            modals.setContextMenu(null);
                        }}
                        type={modals.contextMenu.node.type}
                    />
                )}

                {modals.modal && (
                    <InputModal
                        title={
                            modals.modal.type === 'RENAME' ? 'Rename Item' :
                                modals.modal.type === 'ADD_FOLDER' ? 'New Folder' : 'New Query'
                        }
                        initialValue={modals.modal.type === 'RENAME' ? modals.modal.node.name : ''}
                        onConfirm={handleModalConfirm}
                        onCancel={() => modals.setModal(null)}
                    />
                )}

                {modals.connectionModal && (
                    <ConnectionModal
                        initialData={editingConnection}
                        onSave={async (formData) => {
                            if (editingConnection) {
                                await connections.handleEditConnection(editingConnection.id, formData);
                            } else {
                                await connections.handleSaveConnection(formData);
                            }
                            modals.setConnectionModal(false);
                            setEditingConnection(null);
                        }}
                        onCancel={() => {
                            modals.setConnectionModal(false);
                            setEditingConnection(null);
                        }}
                        onTest={connections.handleTestConnection}
                    />
                )}

                {connections.transfer && (
                    <ConnectionsTransferModal
                        mode={connections.transfer.mode}
                        connectionCount={connections.transfer.mode === 'import'
                            ? connections.transfer.file.connections.length
                            : connections.connections.length}
                        onExport={connections.exportConnections}
                        onImport={connections.importConnections}
                        onCancel={connections.cancelTransfer}
                    />
                )}

                {commentModalQuery && (
                    <CommentModal
                        initialValue={commentModalQuery.comment}
                        onSave={(comment) => {
                            queryTree.handleSaveComment(commentModalQuery, comment);
                            setCommentModalQuery(null);
                        }}
                        onCancel={() => setCommentModalQuery(null)}
                    />
                )}

                {modals.aboutModal && (
                    <AboutModal onClose={() => modals.setAboutModal(false)} />
                )}

                {modals.settingsModal && (
                    <SettingsModal
                        settings={settings}
                        onUpdateSettings={handleUpdateSettings}
                        onClose={() => modals.setSettingsModal(false)}
                    />
                )}

                {chartModal && (
                    <ChartConfigModal
                        initialChart={chartModal.chart}
                        columns={chartModal.query.id === selectedQueryId ? queryExecution.results?.columns || [] : []}
                        onSave={handleSaveChart}
                        onDelete={handleDeleteChart}
                        onCancel={() => setChartModal(null)}
                    />
                )}

                <DragOverlay>
                    {queryTree.activeDragNode ? (
                        <div className="px-2 py-1 bg-tree-item-hover rounded shadow text-tree-text opacity-80">
                            {queryTree.activeDragNode.name}
                        </div>
                    ) : null}
                </DragOverlay>
            </div>
        </DndContext >
    );
}

export default App;
