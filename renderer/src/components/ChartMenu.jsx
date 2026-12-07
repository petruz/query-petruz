import React, { useEffect, useRef, useState } from 'react';
import { AreaChart, BarChart3, Check, ChevronDown, Donut, Gauge, Layers, LineChart, Pencil, PieChart, Plus, Radar, Table } from 'lucide-react';

const TYPE_ICONS = { line: LineChart, area: AreaChart, stackedArea: Layers, bar: BarChart3, pie: PieChart, doughnut: Donut, polarArea: Radar, gauge: Gauge };
const TYPE_LABELS = { line: 'Line', area: 'Area', stackedArea: 'Stacked', bar: 'Bar', pie: 'Pie', doughnut: 'Doughnut', polarArea: 'Polar', gauge: 'Gauge' };

export const chartTypeIcon = (type) => TYPE_ICONS[type] || BarChart3;

const segmentClass = (active) =>
    `flex items-center gap-1 px-2 h-6 rounded-[4px] text-xs transition-colors ${active ? 'bg-surface-hover text-fg' : 'text-fg-muted hover:text-fg'}`;

/**
 * Grid / Chart switch of the results bar. "Chart" opens the list of the query's charts,
 * with entries to create a chart and to edit the current one.
 */
const ChartMenu = ({ viewMode, charts, activeChart, onShowGrid, onSelectChart, onNewChart, onEditChart }) => {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
        const onKeyDown = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const run = (action) => () => { setOpen(false); action(); };
    const chartView = viewMode === 'chart' && activeChart;

    return (
        <div ref={rootRef} className="relative">
            <div className="flex items-center p-0.5 rounded bg-surface-0 border border-line">
                <button onClick={onShowGrid} className={segmentClass(!chartView)} title="Grid View">
                    <Table size={12} /> Grid
                </button>
                <button
                    onClick={() => setOpen((o) => !o)}
                    className={segmentClass(chartView)}
                    title="Charts"
                    aria-haspopup="menu"
                    aria-expanded={open}
                >
                    <BarChart3 size={12} /> Chart
                    {chartView && <span className="max-w-[160px] truncate text-fg-muted">· {activeChart.name}</span>}
                    <ChevronDown size={12} className="text-fg-muted" />
                </button>
            </div>

            {open && (
                <div role="menu" className="absolute right-0 top-full mt-1 w-72 z-30 p-1.5 bg-surface-2 border border-line-strong rounded-md shadow-lg">
                    <div className="px-2 pt-1 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-fg-faint">
                        Charts of this query
                    </div>
                    <div className="max-h-[50vh] overflow-y-auto">
                    {charts.length === 0 && (
                        <div className="px-2 py-2 text-xs text-fg-muted">No charts yet.</div>
                    )}
                    {charts.map((chart) => {
                        const Icon = chartTypeIcon(chart.type);
                        const selected = chartView && chart.id === activeChart.id;
                        return (
                            <button
                                key={chart.id}
                                role="menuitem"
                                onClick={run(() => onSelectChart(chart.id))}
                                className={`w-full flex items-center gap-2.5 h-8 px-2 rounded text-[13px] text-left transition-colors ${selected ? 'bg-accent-soft text-fg' : 'text-fg hover:bg-surface-hover'}`}
                            >
                                <Icon size={15} className={selected ? 'text-accent-text' : 'text-fg-muted'} />
                                <span className="flex-1 truncate">{chart.name}</span>
                                <span className="text-[11px] text-fg-faint">{TYPE_LABELS[chart.type] || chart.type}</span>
                                <span className="w-3.5 flex justify-center">
                                    {selected && <Check size={14} className="text-accent-text" />}
                                </span>
                            </button>
                        );
                    })}
                    </div>
                    <div className="h-px bg-line my-1" />
                    <button role="menuitem" onClick={run(onNewChart)}
                        className="w-full flex items-center gap-2.5 h-8 px-2 rounded text-[13px] text-left text-accent-text hover:bg-surface-hover transition-colors">
                        <Plus size={15} /> New chart…
                    </button>
                    {chartView && (
                        <button role="menuitem" onClick={run(onEditChart)}
                            className="w-full flex items-center gap-2.5 h-8 px-2 rounded text-[13px] text-left text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors">
                            <Pencil size={15} /> Edit / delete “{activeChart.name}”…
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default ChartMenu;
