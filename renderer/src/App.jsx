import React, { useEffect, useRef, useState } from 'react';
import Sidebar from './components/Sidebar';
import QueryEditor from './components/QueryEditor';
import ResultsTable from './components/ResultsTable';
import StatusFooter from './components/StatusFooter';
import TitleBar from './components/TitleBar';
import ContextMenu from './components/ContextMenu';
import InputModal from './components/InputModal';
import CommentModal from './components/CommentModal';
import ConnectionModal from './components/ConnectionModal';
import AboutModal from './components/AboutModal';
import SettingsModal from './components/SettingsModal';
import ChartConfigModal from './components/ChartConfigModal';
import ChartView from './components/ChartView';
import { Search, BarChart3, Table } from 'lucide-react';
import { DndContext, DragOverlay } from '@dnd-kit/core';
import { useTheme } from './context/ThemeContext';
import { useLayout } from './hooks/useLayout';
import { useModals } from './hooks/useModals';
import { useConnections } from './hooks/useConnections';
import { useQueryExecution } from './hooks/useQueryExecution';
import { useQueryTree } from './hooks/useQueryTree';
import { queryPetruzApi, desktopShell } from './services/queryPetruzApi';

function App() {
    // Theme
    const { theme, availableThemes, switchTheme } = useTheme();

    // Custom hooks
    const layout = useLayout();
    const modals = useModals();
    const connections = useConnections();
    const queryTree = useQueryTree();
    const queryExecution = useQueryExecution(queryTree.selectedQuery, connections.markDisconnected);

    // Connection editing state
    const [editingConnection, setEditingConnection] = React.useState(null);
    // Chart config state
    const [chartConfigModal, setChartConfigModal] = React.useState(false);
    const [commentModalQuery, setCommentModalQuery] = React.useState(null);
    const [visibleRowCount, setVisibleRowCount] = useState(null);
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

    // Update SQL when selected query changes
    useEffect(() => {
        if (queryTree.selectedQuery) {
            queryExecution.updateSqlFromQuery(queryTree.selectedQuery);
        }
    }, [queryTree.selectedQuery]);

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

    // Handle chart config
    const handleConfigureChart = () => {
        setChartConfigModal(true);
        modals.setContextMenu(null);
    };

    const handleSaveChartConfig = (config) => {
        queryTree.handleSaveChartConfig(queryTree.selectedQuery, config);
        setChartConfigModal(false);
        // Auto-switch to chart view
        queryExecution.setViewMode('chart');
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
        currentTheme: theme,
        availableThemes,
        onThemeChange: switchTheme,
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
        if (action.startsWith('theme:')) m.onThemeChange(action.slice('theme:'.length));
        else actions[action]?.();
    }), []);

    // Keep native chrome (menu radio, window controls overlay) in sync with the theme
    useEffect(() => {
        desktopShell.setTheme(theme);
    }, [theme]);

    const hasResults = !!queryExecution.results?.rows;
    const totalRows = queryExecution.results?.rows?.length ?? 0;
    const isFiltering = queryExecution.filterText.trim() !== '';
    const isDirty = Boolean(queryTree.selectedQuery) && queryExecution.sql !== (queryTree.selectedQuery.query || '');

    return (
        <DndContext sensors={queryTree.sensors} onDragStart={queryTree.handleDragStart} onDragEnd={queryTree.handleDragEnd}>
            <div className="flex flex-col h-screen bg-ui-bg-primary text-ui-text-primary overflow-hidden font-sans" onClick={() => modals.setContextMenu(null)}>
                {/* Title bar + toolbar */}
                <TitleBar
                    theme={theme}
                    menuProps={menuProps}
                    queryName={queryTree.selectedQuery?.name}
                    comment={headerComment}
                    isDirty={isDirty}
                    onSave={handleSaveQuery}
                    isEditorVisible={layout.isEditorVisible}
                    onToggleEditor={() => layout.setIsEditorVisible(!layout.isEditorVisible)}
                    onExecute={queryExecution.handleExecute}
                    canExecute={!queryExecution.loading && Boolean(queryExecution.sql)}
                />

                <div className="flex flex-1 overflow-hidden">
                    {/* Sidebar */}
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

                        {/* Sidebar Resizer Handle */}
                        <div
                            className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-ui-resize-handle transition-colors z-10"
                            onMouseDown={layout.startResizingSidebar}
                        />
                    </div>

                    {/* Main Content */}
                    <div className="flex-1 flex flex-col min-w-0 h-full">
                        {/* Top: Editor */}
                        {layout.isEditorVisible && (
                            <div
                                className="flex flex-col bg-editor-bg border-b border-editor-border relative flex-shrink-0"
                                style={{ height: layout.editorHeight }}
                            >
                                <div className="flex-1 relative overflow-hidden">
                                    <QueryEditor value={queryExecution.sql} onChange={queryExecution.setSql} />
                                </div>
                                {/* Editor Resizer Handle */}
                                <div
                                    className="absolute bottom-0 left-0 w-full h-1 cursor-row-resize hover:bg-ui-resize-handle transition-colors z-10"
                                    onMouseDown={layout.startResizingEditor}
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
                                        type="text"
                                        placeholder="Filter results..."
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
                                {queryTree.selectedQuery?.chartConfig && (
                                    <div className="flex items-center p-0.5 rounded bg-surface-0 border border-line">
                                        <button
                                            onClick={() => queryExecution.setViewMode('grid')}
                                            className={`flex items-center gap-1 px-2 h-6 rounded-[4px] text-xs transition-colors ${queryExecution.viewMode === 'grid' ? 'bg-surface-hover text-fg' : 'text-fg-muted hover:text-fg'}`}
                                            title="Grid View"
                                        >
                                            <Table size={12} /> Grid
                                        </button>
                                        <button
                                            onClick={() => queryExecution.setViewMode('chart')}
                                            className={`flex items-center gap-1 px-2 h-6 rounded-[4px] text-xs transition-colors ${queryExecution.viewMode === 'chart' ? 'bg-surface-hover text-fg' : 'text-fg-muted hover:text-fg'}`}
                                            title="Chart View"
                                        >
                                            <BarChart3 size={12} /> Chart
                                        </button>
                                    </div>
                                )}
                            </div>

                            {queryExecution.error && (
                                <div className="px-4 py-2.5 text-sm bg-ui-error-bg text-ui-error-text border-b border-ui-error-border flex-shrink-0 font-mono whitespace-pre-wrap">
                                    {queryExecution.error}
                                </div>
                            )}
                            <div className="flex-1 overflow-auto">
                                {queryExecution.viewMode === 'chart' ? (
                                    <div className="h-full w-full bg-grid-bg">
                                        <div ref={queryExecution.chartViewRef} className="h-full w-full">
                                            <ChartView
                                                results={queryExecution.results}
                                                chartConfig={queryTree.selectedQuery?.chartConfig}
                                            />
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
                                {/* Footer Resizer Handle */}
                                <div
                                    className="absolute top-0 left-0 w-full h-1 cursor-row-resize hover:bg-ui-resize-handle transition-colors z-10"
                                    onMouseDown={layout.startResizingFooter}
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
                        onConfigureChart={handleConfigureChart}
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

                {chartConfigModal && queryTree.selectedQuery && (
                    <ChartConfigModal
                        initialConfig={queryTree.selectedQuery.chartConfig}
                        columns={queryExecution.results?.columns || []}
                        onSave={handleSaveChartConfig}
                        onCancel={() => setChartConfigModal(false)}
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
