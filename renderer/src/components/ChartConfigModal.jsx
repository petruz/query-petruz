import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { newChartId } from '../utils/charts';

const CartesianConfig = ({ config, setConfig, yColumnsInput, setYColumnsInput, errors }) => {
    return (
        <div className="space-y-4">
            {/* X-Axis Column */}
            <div>
                <label className="block text-sm font-medium text-modal-text-muted mb-1">
                    X-Axis Column (0-indexed)
                </label>
                <input
                    type="number"
                    min="0"
                    value={config.xColumn}
                    onChange={(e) => setConfig({ ...config, xColumn: parseInt(e.target.value, 10) || 0 })}
                    className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                />
                {errors.xColumn && (
                    <p className="text-xs text-danger mt-1">{errors.xColumn}</p>
                )}
            </div>

            {/* Y-Axis Columns */}
            <div>
                <label className="block text-sm font-medium text-modal-text-muted mb-1">
                    Y-Axis Columns (comma-separated, 0-indexed)
                </label>
                <input
                    type="text"
                    value={yColumnsInput}
                    onChange={(e) => setYColumnsInput(e.target.value)}
                    placeholder="e.g., 1, 2, 3"
                    className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                />
                <p className="text-xs text-modal-text-muted mt-1">
                    Enter column indices separated by commas (e.g., &quot;1, 2, 3&quot;)
                </p>
                {errors.yColumns && (
                    <p className="text-xs text-danger mt-1">{errors.yColumns}</p>
                )}
            </div>
        </div>
    );
};

const TYPE_NAMES = {
    line: 'Line Chart',
    area: 'Area Chart',
    stackedArea: 'Stacked Area Chart',
    bar: 'Bar Chart',
    pie: 'Pie Chart',
    doughnut: 'Doughnut Chart',
    polarArea: 'Polar Area Chart',
    gauge: 'Gauge',
};

const CircularConfig = ({ config, setConfig, yColumnsInput, setYColumnsInput, errors }) => {
    return (
        <div className="space-y-4">
            {/* Label Column */}
            <div>
                <label className="block text-sm font-medium text-modal-text-muted mb-1">
                    Label Column (0-indexed)
                </label>
                <input
                    type="number"
                    min="0"
                    value={config.xColumn}
                    onChange={(e) => setConfig({ ...config, xColumn: parseInt(e.target.value, 10) || 0 })}
                    className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                />
                {errors.xColumn && (
                    <p className="text-xs text-danger mt-1">{errors.xColumn}</p>
                )}
            </div>

            {/* Value Column */}
            <div>
                <label className="block text-sm font-medium text-modal-text-muted mb-1">
                    Value Column (0-indexed)
                </label>
                <input
                    type="text"
                    value={yColumnsInput}
                    onChange={(e) => setYColumnsInput(e.target.value)}
                    placeholder="e.g., 1"
                    className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                />
                <p className="text-xs text-modal-text-muted mt-1">
                    Enter the column index for values (e.g., &quot;1&quot;)
                </p>
                {errors.yColumns && (
                    <p className="text-xs text-danger mt-1">{errors.yColumns}</p>
                )}
            </div>
        </div>
    );
};

const ChartConfigModal = ({ initialChart, columns = [], onSave, onDelete, onCancel }) => {
    const editing = Boolean(initialChart);
    const [config, setConfig] = useState(() => ({
        name: '',
        showTitle: true,
        type: 'line',
        xColumn: 0,
        yColumns: [],
        defaultToChart: false,
        gaugeMax: 100,
        ...initialChart,
    }));
    const [yColumnsInput, setYColumnsInput] = useState(() => (initialChart?.yColumns || []).join(', '));
    const [errors, setErrors] = useState({});
    const [confirmDelete, setConfirmDelete] = useState(false);

    // One value column, one item per row (slices, gauges)
    const isCircular = ['pie', 'doughnut', 'polarArea', 'gauge'].includes(config.type);
    const isGauge = config.type === 'gauge';

    const validateConfig = () => {
        const newErrors = {};
        if (!config.name?.trim()) newErrors.name = 'Give the chart a name';

        // Validate X/Label column
        if (config.xColumn < 0) {
            newErrors.xColumn = `${isCircular ? 'Label' : 'X'} column must be non-negative`;
        } else if (columns.length > 0 && config.xColumn >= columns.length) {
            newErrors.xColumn = `${isCircular ? 'Label' : 'X'} column must be between 0 and ${columns.length - 1}`;
        }

        // Validate Y/Value columns
        const yColumns = yColumnsInput
            .split(',')
            .map(s => s.trim())
            .filter(s => s !== '')
            .map(s => parseInt(s, 10));

        if (yColumns.length === 0) {
            newErrors.yColumns = `At least one ${isCircular ? 'Value' : 'Y'} column is required`;
        } else if (isCircular && yColumns.length > 1) {
            newErrors.yColumns = `${TYPE_NAMES[config.type]} supports only one value column`;
        } else {
            for (const col of yColumns) {
                if (isNaN(col)) {
                    newErrors.yColumns = 'Columns must be valid numbers';
                    break;
                }
                if (col < 0) {
                    newErrors.yColumns = 'Columns must be non-negative';
                    break;
                }
                if (columns.length > 0 && col >= columns.length) {
                    newErrors.yColumns = `Columns must be between 0 and ${columns.length - 1}`;
                    break;
                }
                if (col === config.xColumn) {
                    newErrors.yColumns = `${isCircular ? 'Value' : 'Y'} column cannot be the same as ${isCircular ? 'Label' : 'X'} column`;
                    break;
                }
            }
        }

        if (isGauge && !(Number(config.gaugeMax) > 0)) newErrors.gaugeMax = 'The maximum must be a number greater than 0';

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSave = () => {
        if (!validateConfig()) return;

        const yColumns = yColumnsInput
            .split(',')
            .map(s => s.trim())
            .filter(s => s !== '')
            .map(s => parseInt(s, 10));

        onSave({
            ...config,
            id: config.id || newChartId(),
            name: config.name.trim(),
            yColumns,
        });
    };

    const getColumnPreview = () => {
        const yColumns = yColumnsInput
            .split(',')
            .map(s => s.trim())
            .filter(s => s !== '')
            .map(s => parseInt(s, 10))
            .filter(n => !isNaN(n) && n >= 0 && (columns.length === 0 || n < columns.length));

        const xLabel = columns.length > 0 ? columns[config.xColumn] : `Column ${config.xColumn}`;
        const yLabels = yColumns.map(col => columns.length > 0 ? columns[col] : `Column ${col}`);

        return {
            x: xLabel || 'Invalid',
            y: yLabels
        };
    };

    const preview = getColumnPreview();

    return (
        <div className="fixed inset-0 bg-modal-overlay flex items-center justify-center z-50">
            <div className="bg-modal-bg border border-modal-border rounded-lg shadow-xl w-[500px] p-6 max-h-[90vh] overflow-y-auto">
                <h2 className="text-xl font-bold text-modal-text mb-4">{editing ? 'Edit Chart' : 'New Chart'}</h2>

                <div className="space-y-4">
                    {/* Chart name: shown in the chart list and, optionally, as the chart title */}
                    <div>
                        <label className="block text-sm font-medium text-modal-text-muted mb-1">Name</label>
                        <input
                            type="text"
                            autoFocus
                            value={config.name}
                            onChange={(e) => setConfig({ ...config, name: e.target.value })}
                            placeholder="e.g. Orders by month"
                            className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                        />
                        {errors.name && <p className="text-xs text-danger mt-1">{errors.name}</p>}
                        <label className="flex items-center gap-2 mt-2 text-sm text-modal-text select-none cursor-pointer">
                            <input
                                type="checkbox"
                                checked={config.showTitle !== false}
                                onChange={(e) => setConfig({ ...config, showTitle: e.target.checked })}
                            />
                            Show the name as chart title
                        </label>
                    </div>

                    {/* Chart Type */}
                    <div>
                        <label className="block text-sm font-medium text-modal-text-muted mb-2">Chart Type</label>
                        <select
                            value={config.type}
                            onChange={(e) => setConfig({ ...config, type: e.target.value })}
                            className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                        >
                            {Object.entries(TYPE_NAMES).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                    </div>

                    {isGauge && (
                        <div>
                            <label className="block text-sm font-medium text-modal-text-muted mb-1">Maximum value</label>
                            <input
                                type="number"
                                min="0"
                                value={config.gaugeMax}
                                onChange={(e) => setConfig({ ...config, gaugeMax: e.target.value === '' ? '' : Number(e.target.value) })}
                                className="w-full bg-modal-input-bg border border-modal-input-border rounded px-3 py-2 text-modal-input-text focus:outline-none focus:border-accent"
                            />
                            <p className="text-xs text-modal-text-muted mt-1">One gauge per row: value ÷ maximum (100 for percentages).</p>
                            {errors.gaugeMax && <p className="text-xs text-danger mt-1">{errors.gaugeMax}</p>}
                        </div>
                    )}

                    {/* Default View Preference */}
                    <div className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            id="defaultToChart"
                            checked={config.defaultToChart}
                            onChange={(e) => setConfig({ ...config, defaultToChart: e.target.checked })}
                            className="rounded bg-modal-input-bg border-modal-input-border text-modal-button-primary-bg focus:ring-modal-button-primary-bg"
                        />
                        <label htmlFor="defaultToChart" className="text-sm font-medium text-modal-text cursor-pointer select-none">
                            Open this chart by default when the query is selected
                        </label>
                    </div>

                    {/* Chart Configuration Form */}
                    {isCircular ? (
                        <CircularConfig
                            config={config}
                            setConfig={setConfig}
                            yColumnsInput={yColumnsInput}
                            setYColumnsInput={setYColumnsInput}
                            errors={errors}
                        />
                    ) : (
                        <CartesianConfig
                            config={config}
                            setConfig={setConfig}
                            yColumnsInput={yColumnsInput}
                            setYColumnsInput={setYColumnsInput}
                            errors={errors}
                        />
                    )}

                    {/* Preview */}
                    <div className="bg-modal-input-bg border border-modal-input-border rounded p-3">
                        <h3 className="text-sm font-medium text-modal-text mb-2">Preview</h3>
                        <div className="space-y-1 text-sm text-modal-text-secondary">
                            <div>
                                <span className="font-medium">{isCircular ? 'Label:' : 'X-Axis:'}</span> {preview.x} (Column {config.xColumn})
                            </div>
                            {preview.y.length > 0 && (
                                <div>
                                    <span className="font-medium">{isCircular ? 'Value:' : 'Y-Axis Series:'}</span>
                                    <ul className="ml-4 mt-1 space-y-0.5">
                                        {preview.y.map((col, idx) => (
                                            <li key={idx}>• {col}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {preview.y.length === 0 && (
                                <div className="text-modal-text-muted italic">No valid columns specified</div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex justify-end items-center gap-2 mt-6">
                    {editing && onDelete && (
                        <button
                            type="button"
                            onClick={() => (confirmDelete ? onDelete(config.id) : setConfirmDelete(true))}
                            onBlur={() => setConfirmDelete(false)}
                            className={`mr-auto flex items-center gap-1.5 px-3 py-2 text-sm rounded transition-colors ${confirmDelete ? 'bg-danger text-white' : 'text-danger hover:bg-surface-hover'}`}
                        >
                            <Trash2 size={14} /> {confirmDelete ? 'Click again to delete' : 'Delete chart'}
                        </button>
                    )}
                    <button
                        onClick={onCancel}
                        className="px-4 py-2 bg-transparent border border-modal-input-border text-modal-text-secondary hover:bg-modal-button-secondary-bg transition-colors text-sm font-medium rounded"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        className="px-4 py-2 bg-modal-button-primary-bg hover:bg-modal-button-primary-hover text-modal-button-text border border-modal-button-primary-bg rounded text-sm font-medium transition-colors"
                    >
                        Save
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ChartConfigModal;
