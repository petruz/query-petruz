import { useState, useRef } from 'react';
import { extractSqlComments } from '../utils/commentExtractor';
import { queryPetruzApi } from '../services/queryPetruzApi';
import { getDefaultChart } from '../utils/charts';
import { snapshotChart } from '../utils/chartSnapshot';

/**
 * Custom hook to manage SQL query execution and results
 * Handles SQL state, execution, results, filtering, and exports
 */
export function useQueryExecution(_selectedQuery, onConnectionError) {
    const [sql, setSql] = useState('');
    const [queryComments, setQueryComments] = useState('');
    const [results, setResults] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [filterText, setFilterText] = useState('');
    const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'chart'

    const resultsTableRef = useRef(null);
    const chartViewRef = useRef(null);

    // Update SQL when selectedQuery changes
    const updateSqlFromQuery = (query) => {
        if (query && query.type === 'QUERY') {
            const queryText = query.query || '';
            setSql(queryText);
            setQueryComments(extractSqlComments(queryText));
            setResults(null);
            setError(null);
            // Open in chart view when the query has a default chart
            setViewMode(getDefaultChart(query) ? 'chart' : 'grid');
        }
    };

    const isConnectionError = (msg) => {
        if (!msg || typeof msg !== 'string') return false;
        const lower = msg.toLowerCase();
        return lower.includes('connection') ||
            lower.includes('connect to a database') ||
            lower.includes('socket') ||
            lower.includes('broken pipe') ||
            lower.includes('reset') ||
            lower.includes('closed') ||
            lower.includes('timeout');
    };

    const handleExecute = async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await queryPetruzApi.execute(sql);
            if (response.success) {
                setResults(response);
            } else {
                setError(response.error);
                setResults(null);
                if (isConnectionError(response.error)) {
                    onConnectionError?.(response.error);
                }
            }
        } catch (err) {
            setError(err.message);
            if (isConnectionError(err.message)) {
                onConnectionError?.(err.message);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleExportCSV = (queryName) => resultsTableRef.current?.exportToCSV(queryName);
    const handleExportExcel = (queryName) => resultsTableRef.current?.exportToExcel(queryName);
    const handleExportPDF = (queryName) => resultsTableRef.current?.exportToPDF(queryName);

    const sanitizeChartFilename = (name) => {
        if (!name || typeof name !== 'string') return 'chart';
        const cleaned = name.trim().replace(/[\\/:*?"<>|]+/g, '_');
        return cleaned || 'chart';
    };

    const handleExportChartImage = async (queryName = 'chart') => {
        // One canvas, or all the gauges of a gauge chart composed into one
        const canvas = snapshotChart(chartViewRef.current);
        if (!canvas) return;

        const baseName = sanitizeChartFilename(queryName);

        // Create a link to download the image
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}.png`;
        a.click();
    };

    const handleExportChartPDF = async (queryName = 'chart') => {
        const canvas = snapshotChart(chartViewRef.current);
        if (!canvas) return;

        const baseName = sanitizeChartFilename(queryName);
        const imgData = canvas.toDataURL('image/png');
        const { jsPDF } = await import('jspdf'); // loaded on demand
        const pdf = new jsPDF('landscape');

        // Fit the image in the page (a tall gauge grid would otherwise run off the bottom), centred
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const scale = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
        const w = canvas.width * scale;
        const h = canvas.height * scale;
        pdf.addImage(imgData, 'PNG', (pageWidth - w) / 2, (pageHeight - h) / 2, w, h);
        pdf.save(`${baseName}.pdf`);
    };

    return {
        sql,
        setSql,
        queryComments,
        setQueryComments,
        results,
        loading,
        error,
        setError,
        filterText,
        setFilterText,
        viewMode,
        setViewMode,
        handleExecute,
        resultsTableRef,
        chartViewRef,
        handleExportCSV,
        handleExportExcel,
        handleExportPDF,
        handleExportChartImage,
        handleExportChartPDF,
        updateSqlFromQuery,
    };
}
