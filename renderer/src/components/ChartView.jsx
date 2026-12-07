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

// Register Chart.js components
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

const CHART_COLORS = [
    '#8b5cf6', // Purple (accent)
    '#10b981', // Green
    '#f59e0b', // Amber
    '#3b82f6', // Blue
    '#ef4444', // Red
    '#ec4899', // Pink
    '#06b6d4', // Cyan
    '#f97316', // Orange
];

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const ChartView = ({ results, chartConfig }) => {
    const chartRef = useRef(null);
    // Re-render on theme change so axis/legend colors follow the design tokens
    const { theme } = useTheme();
    const textColor = cssVar('--fg-muted');
    const titleColor = cssVar('--fg');
    const gridColor = cssVar('--line');
    const sliceBorder = cssVar('--surface-0');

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

    // Transform data for Chart.js
    // Rows are arrays aligned with results.columns
    const labels = results.rows.map(row => {
        const value = row[chartConfig.xColumn];
        return value !== null && value !== undefined ? String(value) : '';
    });

    let datasets = [];
    const isCircular = ['pie', 'polarArea'].includes(chartConfig.type);

    if (isCircular) {
        const yColIndex = chartConfig.yColumns[0];
        const yColName = results.columns[yColIndex];

        datasets = [{
            label: yColName,
            data: results.rows.map(row => {
                const value = row[yColIndex];
                return value !== null && value !== undefined ? Number(value) : null;
            }),
            backgroundColor: results.rows.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
            borderColor: sliceBorder, // Canvas-colored border for separation
            borderWidth: 1,
        }];
    } else {
        datasets = chartConfig.yColumns.map((colIndex, i) => {
            const colName = results.columns[colIndex];
            const colorIndex = i % CHART_COLORS.length;
            const color = CHART_COLORS[colorIndex];

            return {
                label: colName,
                data: results.rows.map(row => {
                    const value = row[colIndex];
                    // Convert to number, handle null/undefined
                    return value !== null && value !== undefined ? Number(value) : null;
                }),
                borderColor: color,
                backgroundColor: chartConfig.type === 'bar' ? color : (chartConfig.type === 'area' ? color + '33' : color), // Opacity for area fill
                borderWidth: 2,
                tension: 0.1, // Smooth lines
                fill: chartConfig.type === 'area',
            };
        });
    }

    const data = {
        labels,
        datasets
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            title: {
                display: chartConfig.showTitle !== false && !!chartConfig.name,
                text: chartConfig.name,
                color: titleColor,
                font: {
                    size: 16,
                    weight: 'bold'
                },
                padding: {
                    bottom: 20
                }
            },
            legend: {
                position: 'top',
                labels: {
                    color: textColor,
                    font: {
                        size: 12
                    }
                }
            },
            tooltip: {
                mode: isCircular ? 'nearest' : 'index',
                intersect: isCircular,
            }
        },
        scales: chartConfig.type === 'pie' ? {
            // Pie charts don't typically use axes/scales
        } : (chartConfig.type === 'polarArea' || isCircular) ? {
            r: {
                ticks: {
                    backdropColor: 'transparent',
                    color: textColor
                },
                grid: {
                    color: gridColor
                }
            }
        } : {
            x: {
                ticks: {
                    color: textColor,
                    maxRotation: 45,
                    minRotation: 0
                },
                grid: {
                    color: gridColor
                }
            },
            y: {
                ticks: {
                    color: textColor
                },
                grid: {
                    color: gridColor
                }
            }
        },
        interaction: isCircular ? {} : {
            mode: 'nearest',
            axis: 'x',
            intersect: false
        }
    };

    return (
        <div className="w-full h-full p-4">
            <div className="w-full h-full">
                {(chartConfig.type === 'line' || chartConfig.type === 'area') ? (
                    <Line key={theme} ref={chartRef} data={data} options={options} />
                ) : chartConfig.type === 'bar' ? (
                    <Bar key={theme} ref={chartRef} data={data} options={options} />
                ) : chartConfig.type === 'pie' ? (
                    <div className="relative w-full h-full flex justify-center">
                        <div className="w-full max-w-2xl">
                            <Pie key={theme} ref={chartRef} data={data} options={options} />
                        </div>
                    </div>
                ) : (
                    <div className="relative w-full h-full flex justify-center">
                        <div className="w-full max-w-2xl">
                            <PolarArea key={theme} ref={chartRef} data={data} options={options} />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ChartView;
