import React, { useState, useMemo, forwardRef, useImperativeHandle } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
// Export libraries (exceljs, jspdf + autotable) are loaded on demand to keep the startup bundle small.

const sanitizeFilename = (name, fallback = 'query-results') => {
    if (!name || typeof name !== 'string') return fallback;
    const cleaned = name.trim().replace(/[\\/:*?"<>|]+/g, '_');
    return cleaned || fallback;
};

// Rows are arrays aligned with results.columns (column labels may repeat); SQL NULL is null.
// Values arrive as strings, so the column type from the sidecar decides how to sort them.
const textCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const compareValues = (a, b, type) => {
    if (type === 'number') {
        const diff = Number(a) - Number(b);
        if (!Number.isNaN(diff)) return diff;
    }
    if (type === 'date') return a < b ? -1 : a > b ? 1 : 0; // ISO-like strings sort chronologically
    return textCollator.compare(String(a), String(b));
};

// CSV cell: neutralises spreadsheet formula injection (text starting with = + - @ tab or CR is
// prefixed with an apostrophe; plain numbers such as -5 or +1.2e3 are left untouched) and quotes
// values containing separators, quotes or line breaks.
const NUMBER_PATTERN = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const csvCell = (value) => {
    if (value === null || value === undefined) return '';
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text) && !NUMBER_PATTERN.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const ResultsTable = forwardRef(({ results, loading, filterText = '', queryName = '', onVisibleCountChange }, ref) => {
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [currentPage, setCurrentPage] = useState(1);
    const rowsPerPage = 50;

    // Reset pagination when results or filter change
    React.useEffect(() => {
        setCurrentPage(1);
        setSortConfig({ key: null, direction: 'asc' });
    }, [results, filterText]);

    const sortedRows = useMemo(() => {
        if (!results || !results.rows) return [];

        let sortableRows = [...results.rows];

        // Apply filter if filterText is provided
        if (filterText && filterText.trim() !== '') {
            const lowerFilter = filterText.toLowerCase();
            sortableRows = sortableRows.filter(row => {
                // Check if any column value contains the filter text
                return row.some(value => value !== null && value !== undefined && String(value).toLowerCase().includes(lowerFilter));
            });
        }

        // Apply sorting
        if (sortConfig.key !== null) {
            const index = sortConfig.key;
            const type = results.columnTypes?.[index] || 'text';
            const direction = sortConfig.direction === 'asc' ? 1 : -1;
            sortableRows.sort((a, b) => {
                const aValue = a[index];
                const bValue = b[index];
                // NULLs always last, whatever the direction
                if (aValue === null || aValue === undefined) return (bValue === null || bValue === undefined) ? 0 : 1;
                if (bValue === null || bValue === undefined) return -1;
                return direction * compareValues(aValue, bValue, type);
            });
        }
        return sortableRows;
    }, [results, sortConfig, filterText]);

    // Report the filtered row count (shown in the results bar)
    React.useEffect(() => {
        onVisibleCountChange?.(results?.rows ? sortedRows.length : null);
    }, [sortedRows, results, onVisibleCountChange]);

    const paginatedRows = useMemo(() => {
        const startIndex = (currentPage - 1) * rowsPerPage;
        return sortedRows.slice(startIndex, startIndex + rowsPerPage);
    }, [sortedRows, currentPage]);

    const totalPages = Math.ceil(sortedRows.length / rowsPerPage);

    const requestSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    // Export Functions
    const exportToCSV = async (customName) => {
        if (!results || !results.rows) return;
        const baseName = sanitizeFilename(customName || queryName);

        // Create CSV content
        const headers = results.columns.map(csvCell).join(',');
        const rows = sortedRows.map(row => results.columns.map((_, i) => csvCell(row[i])).join(',')).join('\n');

        const csvContent = `${headers}\n${rows}`;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });

        // Save file
        try {
            if ('showSaveFilePicker' in window) {
                const handle = await window.showSaveFilePicker({
                    suggestedName: `${baseName}.csv`,
                    types: [{
                        description: 'CSV Files',
                        accept: { 'text/csv': ['.csv'] },
                    }],
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
            } else {
                // Fallback
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${baseName}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('Failed to save CSV:', err);
            }
        }
    };

    const exportToExcel = async (customName) => {
        if (!results || !results.rows) return;
        const baseName = sanitizeFilename(customName || queryName);

        // Create workbook and worksheet
        const { Workbook } = await import('exceljs-community');
        const wb = new Workbook();
        const ws = wb.addWorksheet('Query Results');

        // Setup columns with auto-size width
        ws.columns = results.columns.map((col, i) => {
            let maxLength = col.length;
            for (const row of sortedRows) maxLength = Math.max(maxLength, String(row[i] ?? '').length);
            return {
                header: col,
                width: Math.min(Math.max(maxLength + 2, 10), 50),
            };
        });

        // Add rows (positional, NULL → empty cell)
        sortedRows.forEach(row => {
            ws.addRow(row.map(value => value ?? null));
        });

        // Save file
        try {
            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

            if ('showSaveFilePicker' in window) {
                const handle = await window.showSaveFilePicker({
                    suggestedName: `${baseName}.xlsx`,
                    types: [{
                        description: 'Excel Files',
                        accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
                    }],
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
            } else {
                // Fallback
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${baseName}.xlsx`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('Failed to save Excel:', err);
            }
        }
    };

    const exportToPDF = async (customName) => {
        if (!results || !results.rows) return;
        const baseName = sanitizeFilename(customName || queryName);

        try {
            const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
            const doc = new jsPDF({
                orientation: results.columns.length > 5 ? 'landscape' : 'portrait'
            });

            // Add title
            doc.setFontSize(16);
            doc.text(customName || queryName || 'Query Results', 14, 15);

            // Add timestamp
            doc.setFontSize(9);
            doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);

            // Prepare table data
            const tableData = sortedRows.map(row =>
                row.map(value => value ?? 'NULL')
            );

            // Add table using autoTable
            autoTable(doc, {
                startY: 28,
                head: [results.columns],
                body: tableData,
                theme: 'grid',
                headStyles: {
                    fillColor: [31, 41, 55],
                    textColor: [255, 255, 255],
                    fontStyle: 'bold'
                },
                styles: {
                    fontSize: 8,
                    cellPadding: 2,
                },
                alternateRowStyles: {
                    fillColor: [249, 250, 251]
                },
            });

            // Save file
            if ('showSaveFilePicker' in window) {
                const handle = await window.showSaveFilePicker({
                    suggestedName: `${baseName}.pdf`,
                    types: [{
                        description: 'PDF Files',
                        accept: { 'application/pdf': ['.pdf'] },
                    }],
                });
                const pdfBlob = doc.output('blob');
                const writable = await handle.createWritable();
                await writable.write(pdfBlob);
                await writable.close();
            } else {
                // Fallback
                doc.save(`${baseName}.pdf`);
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('Failed to save PDF:', err);
                alert('PDF export failed: ' + err.message);
            }
        }
    };

    // Expose export functions to parent
    useImperativeHandle(ref, () => ({
        exportToCSV,
        exportToExcel,
        exportToPDF
    }));

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full text-ui-text-muted">
                <div className="animate-spin rounded-full h-6 w-6 border-2 border-line-strong border-t-accent"></div>
            </div>
        );
    }

    if (!results) {
        return (
            <div className="flex items-center justify-center h-full text-ui-text-muted text-sm">
                No results to display
            </div>
        );
    }

    if (results.rows.length === 0) {
        return (
            <div className="flex items-center justify-center h-full text-ui-text-secondary text-sm">
                Query returned 0 rows.
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full">
            <div className="flex-1 overflow-auto">
                <table className="min-w-full divide-y divide-grid-border">
                    <thead className="bg-grid-header-bg sticky top-0 z-10">
                        <tr>
                            {results.columns.map((col, colIndex) => (
                                <th
                                    key={colIndex}
                                    scope="col"
                                    className="px-3 py-2 text-left text-xs font-medium whitespace-nowrap border-b border-grid-border cursor-pointer hover:bg-grid-header-hover transition-colors select-none group border-r border-grid-border last:border-r-0"
                                    onClick={() => requestSort(colIndex)}
                                >
                                    <div className="flex items-center gap-1 text-grid-header-text group-hover:text-grid-header-text-hover transition-colors">
                                        {col}
                                        <span className="text-fg-faint group-hover:text-fg-muted">
                                            {sortConfig.key === colIndex ? (
                                                sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                                            ) : (
                                                <div className="w-3.5 h-3.5" /> // Placeholder to prevent jump
                                            )}
                                        </span>
                                    </div>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="bg-grid-bg divide-y divide-grid-row-border">
                        {paginatedRows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-grid-row-hover transition-colors">
                                {results.columns.map((_, colIndex) => (
                                    <td
                                        key={colIndex}
                                        className="px-3 py-1.5 whitespace-nowrap text-[13px] text-grid-text font-mono border-r border-grid-row-border last:border-r-0"
                                    >
                                        {row[colIndex] !== null && row[colIndex] !== undefined
                                            ? String(row[colIndex])
                                            : <span className="text-grid-text-null italic">NULL</span>}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div className="bg-grid-pagination-bg border-t border-grid-border px-4 py-2 flex items-center justify-between flex-shrink-0">
                    <div className="text-xs text-grid-pagination-text">
                        Showing <span className="font-medium text-grid-text">{(currentPage - 1) * rowsPerPage + 1}</span> to <span className="font-medium text-grid-text">{Math.min(currentPage * rowsPerPage, sortedRows.length)}</span> of <span className="font-medium text-grid-text">{sortedRows.length}</span> results
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="p-1 rounded hover:bg-grid-pagination-button-hover disabled:opacity-50 disabled:hover:bg-transparent text-grid-pagination-text transition-colors"
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <span className="text-xs text-grid-pagination-text font-mono">
                            Page {currentPage} of {totalPages}
                        </span>
                        <button
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            className="p-1 rounded hover:bg-grid-pagination-button-hover disabled:opacity-50 disabled:hover:bg-transparent text-grid-pagination-text transition-colors"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
});

ResultsTable.displayName = 'ResultsTable';

export default ResultsTable;
