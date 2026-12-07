import React, { useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { Line, Bar, Pie, PolarArea } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    RadialLinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler
} from 'chart.js';

ChartJS.register(
    CategoryScale,
    LinearScale,
    RadialLinearScale,
    PointElement,
    LineElement,
    BarElement,
    ArcElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

// "Infographic" palette: warm, saturated colours that read on both the dark and the light theme.
// Neighbours differ in lightness as well as hue, so adjacent series stay distinguishable.
const CHART_PALETTE = [
    '#4fc1b0', // teal
    '#f7941d', // orange
    '#ef4b5a', // coral
    '#4a9fe0', // blue
    '#fcc93a', // yellow
    '#8e4b8c', // plum
    '#c2264a', // crimson
    '#7b61c9', // violet
];
const paletteColor = (i) => CHART_PALETTE[i % CHART_PALETTE.length];

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const formatValue = (v) => (typeof v === 'number' && Number.isFinite(v) ? numberFormat.format(v) : '');

const toNumber = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
};

/** Draws each bar's value above it (skipped when the bars are too narrow to fit a label). */
const barValueLabels = {
    id: 'barValueLabels',
    afterDatasetsDraw(chart, _args, opts) {
        const { ctx } = chart;
        ctx.save();
        ctx.font = `600 11px ${opts.fontFamily}`;
        ctx.fillStyle = opts.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        chart.data.datasets.forEach((dataset, di) => {
            const meta = chart.getDatasetMeta(di);
            if (meta.hidden) return;
            meta.data.forEach((bar, i) => {
                const text = formatValue(dataset.data[i]);
                if (!text || bar.width < ctx.measureText(text).width * 0.6 || bar.width < 12) return;
                const negative = dataset.data[i] < 0;
                ctx.textBaseline = negative ? 'top' : 'bottom';
                ctx.fillText(text, bar.x, negative ? bar.y + 4 : bar.y - 4);
            });
        });
        ctx.restore();
    },
};

/** Writes each slice's percentage just outside the pie, in the slice colour. */
const slicePercentLabels = {
    id: 'slicePercentLabels',
    afterDatasetsDraw(chart, _args, opts) {
        const { ctx } = chart;
        const dataset = chart.data.datasets[0];
        const meta = chart.getDatasetMeta(0);
        if (!dataset || !meta) return;
        const visible = meta.data.map((_, i) => chart.getDataVisibility(i));
        const total = dataset.data.reduce((sum, v, i) => sum + (visible[i] && v > 0 ? v : 0), 0);
        if (!total) return;
        ctx.save();
        ctx.font = `700 13px ${opts.fontFamily}`;
        ctx.textBaseline = 'middle';
        meta.data.forEach((arc, i) => {
            const value = dataset.data[i];
            if (!visible[i] || !(value > 0)) return;
            const share = value / total;
            if (share < 0.02) return; // too thin to label
            const angle = (arc.startAngle + arc.endAngle) / 2;
            const radius = arc.outerRadius + 16;
            const x = arc.x + Math.cos(angle) * radius;
            const y = arc.y + Math.sin(angle) * radius;
            ctx.textAlign = Math.abs(Math.cos(angle)) < 0.2 ? 'center' : (Math.cos(angle) > 0 ? 'left' : 'right');
            ctx.fillStyle = Array.isArray(dataset.backgroundColor) ? dataset.backgroundColor[i] : opts.color;
            ctx.fillText(`${Math.round(share * 100)}%`, x, y);
        });
        ctx.restore();
    },
};

const ChartView = ({ results, chartConfig }) => {
    const chartRef = useRef(null);
    // Re-render on theme change so axis/legend colors follow the design tokens
    const { theme } = useTheme();
    const textColor = cssVar('--fg-muted');
    const titleColor = cssVar('--fg');
    const gridColor = cssVar('--line');
    const axisColor = cssVar('--line-strong');
    const surface = cssVar('--surface-0');
    const tooltipBg = cssVar('--surface-2');
    const fontFamily = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';

    if (!results || !results.rows || results.rows.length === 0) {
        return (
            <div className="flex items-center justify-center h-full text-modal-text-muted">
                No data to display
            </div>
        );
    }

    if (!chartConfig) {
        return (
            <div className="flex items-center justify-center h-full text-modal-text-muted">
                No chart selected. Use the Chart menu to create one.
            </div>
        );
    }

    // Validate column indices
    const maxCol = results.columns.length - 1;
    if (chartConfig.xColumn < 0 || chartConfig.xColumn > maxCol) {
        return (
            <div className="flex items-center justify-center h-full text-danger">
                Invalid X column index: {chartConfig.xColumn}. Must be between 0 and {maxCol}.
            </div>
        );
    }

    for (const yCol of chartConfig.yColumns) {
        if (yCol < 0 || yCol > maxCol) {
            return (
                <div className="flex items-center justify-center h-full text-danger">
                    Invalid Y column index: {yCol}. Must be between 0 and {maxCol}.
                </div>
            );
        }
    }

    const { type } = chartConfig;
    const isCircular = ['pie', 'polarArea'].includes(type);

    // Rows are arrays aligned with results.columns
    const labels = results.rows.map(row => {
        const value = row[chartConfig.xColumn];
        return value !== null && value !== undefined ? String(value) : '';
    });
    const columnValues = (colIndex) => results.rows.map(row => toNumber(row[colIndex]));

    let datasets;
    if (isCircular) {
        const yColIndex = chartConfig.yColumns[0];
        const sliceColors = results.rows.map((_, i) => paletteColor(i));
        datasets = [{
            label: results.columns[yColIndex],
            data: columnValues(yColIndex),
            backgroundColor: type === 'polarArea' ? sliceColors.map((c) => `${c}cc`) : sliceColors,
            borderColor: surface,
            borderWidth: 2,
            hoverOffset: 6,
        }];
    } else {
        const singleBarSeries = type === 'bar' && chartConfig.yColumns.length === 1;
        datasets = chartConfig.yColumns.map((colIndex, i) => {
            const color = paletteColor(i);
            const base = { label: results.columns[colIndex], data: columnValues(colIndex) };
            if (type === 'bar') {
                return {
                    ...base,
                    // One series: every bar gets its own colour, as in an infographic.
                    backgroundColor: singleBarSeries ? results.rows.map((_, r) => paletteColor(r)) : color,
                    borderRadius: 4,
                    borderSkipped: 'start',
                    maxBarThickness: 48,
                    categoryPercentage: 0.75,
                    barPercentage: 0.9,
                };
            }
            const area = type === 'area';
            return {
                ...base,
                borderColor: color,
                backgroundColor: area ? `${color}1f` : color,
                borderWidth: 2.5,
                tension: area ? 0.4 : 0,
                fill: area ? 'origin' : false,
                // Hollow markers: filled with the canvas colour, ringed with the series colour
                pointRadius: results.rows.length > 60 ? 0 : 4,
                pointHoverRadius: 6,
                pointBackgroundColor: surface,
                pointBorderColor: color,
                pointBorderWidth: 2,
                pointHoverBackgroundColor: color,
            };
        });
    }

    const font = { family: fontFamily };
    const cartesianScale = (axis) => ({
        ticks: { color: textColor, font: { ...font, size: 11 }, ...(axis === 'x' ? { maxRotation: 45, minRotation: 0 } : {}) },
        grid: { color: gridColor, drawTicks: false, display: !(axis === 'x' && type === 'bar') },
        border: { color: axisColor },
        ...(axis === 'y' ? { beginAtZero: type === 'bar' || type === 'area' } : {}),
    });

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: isCircular ? 28 : { top: type === 'bar' ? 16 : 4, right: 8 } },
        plugins: {
            title: {
                display: chartConfig.showTitle !== false && !!chartConfig.name,
                text: chartConfig.name,
                color: titleColor,
                font: { ...font, size: 15, weight: '600' },
                padding: { bottom: 12 },
            },
            legend: {
                position: 'top',
                // A single-series bar chart colours bars individually: a legend would be misleading.
                display: !(type === 'bar' && datasets.length === 1),
                labels: { color: textColor, font: { ...font, size: 12 }, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 16 },
            },
            tooltip: {
                mode: isCircular ? 'nearest' : 'index',
                intersect: isCircular,
                backgroundColor: tooltipBg,
                titleColor,
                bodyColor: titleColor,
                borderColor: axisColor,
                borderWidth: 1,
                padding: 10,
                cornerRadius: 6,
                usePointStyle: true,
                boxPadding: 4,
                titleFont: { ...font, weight: '600' },
                bodyFont: font,
            },
            barValueLabels: { color: titleColor, fontFamily },
            slicePercentLabels: { color: titleColor, fontFamily },
        },
        scales: type === 'pie' ? {} : type === 'polarArea' ? {
            r: {
                ticks: { display: false }, // values are in the tooltip: ring labels would pile up in the centre
                grid: { color: gridColor },
                angleLines: { color: gridColor },
            },
        } : {
            x: cartesianScale('x'),
            y: cartesianScale('y'),
        },
        interaction: isCircular ? {} : { mode: 'nearest', axis: 'x', intersect: false },
    };

    const plugins = type === 'bar' ? [barValueLabels] : type === 'pie' ? [slicePercentLabels] : [];
    const chartProps = { ref: chartRef, data: { labels, datasets }, options, plugins };

    return (
        <div className="w-full h-full p-4">
            <div className="w-full h-full">
                {(type === 'line' || type === 'area') ? (
                    <Line key={theme} {...chartProps} />
                ) : type === 'bar' ? (
                    <Bar key={theme} {...chartProps} />
                ) : (
                    <div className="relative w-full h-full flex justify-center">
                        <div className="w-full max-w-2xl">
                            {type === 'pie' ? <Pie key={theme} {...chartProps} /> : <PolarArea key={theme} {...chartProps} />}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ChartView;
