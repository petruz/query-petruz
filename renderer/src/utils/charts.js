import { v4 as uuidv4 } from 'uuid';

/**
 * Charts of a query node.
 * Current shape: node.charts = [{ id, name, type, xColumn, yColumns, showTitle, defaultToChart }].
 * Older trees have a single node.chartConfig = { type, xColumn, yColumns, title?, defaultToChart? }:
 * it is read as a one-chart list and replaced by `charts` the first time the charts are saved.
 */
export function getCharts(node) {
    if (!node) return [];
    if (Array.isArray(node.charts)) return node.charts;
    if (node.chartConfig) {
        const { title, ...rest } = node.chartConfig;
        return [{ ...rest, id: 'legacy', name: title?.trim() || 'Chart', showTitle: Boolean(title?.trim()) }];
    }
    return [];
}

/** The chart opened by default when the query is selected, if any. */
export function getDefaultChart(node) {
    return getCharts(node).find((chart) => chart.defaultToChart) || null;
}

export const newChartId = () => uuidv4();

/** Adds or replaces `chart` (by id); only one chart can be the default one. */
export function upsertChart(charts, chart) {
    const exists = charts.some((c) => c.id === chart.id);
    const next = exists ? charts.map((c) => (c.id === chart.id ? chart : c)) : [...charts, chart];
    return chart.defaultToChart ? next.map((c) => (c.id === chart.id ? c : { ...c, defaultToChart: false })) : next;
}
