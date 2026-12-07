import { useCallback, useEffect, useRef, useState } from 'react';

const MIN_WIDTH = 60; // room for a short label, the sort icon and the cell padding
const MAX_AUTOFIT_WIDTH = 600;
const AUTOFIT_SAMPLE_ROWS = 1000;

const identity = (count) => Array.from({ length: count }, (_, i) => i);

/**
 * Column order and widths for the results grid.
 * - order: display position → original column index
 * - widths: original column index → px, or null while the table still sizes columns itself.
 *   The first resize freezes the current widths of every column (fixed table layout).
 * The layout is kept while the result has the same columns (e.g. re-running the query) and
 * reset when the columns change.
 */
export function useColumnLayout(columns = []) {
    const signature = `${columns.length}\u0001${columns.join('\u0001')}`;
    const [layout, setLayout] = useState({ signature, order: identity(columns.length), widths: null });
    const headerRefs = useRef([]);
    const suppressClickRef = useRef(false);
    const [dragFrom, setDragFrom] = useState(null);
    const [dropTarget, setDropTarget] = useState(null); // { position, side: 'left' | 'right' }

    const current = layout.signature === signature ? layout : { signature, order: identity(columns.length), widths: null };
    useEffect(() => {
        if (layout.signature !== signature) setLayout({ signature, order: identity(columns.length), widths: null });
    }, [signature, layout.signature, columns.length]);

    const measuredWidths = () => Object.fromEntries(current.order.map((colIndex) => [
        colIndex, Math.max(MIN_WIDTH, Math.ceil(headerRefs.current[colIndex]?.getBoundingClientRect().width || 120) + 1),
    ]));

    // --- Resize -------------------------------------------------------------------------
    const startResize = useCallback((event, colIndex) => {
        event.preventDefault();
        event.stopPropagation();
        const widths = current.widths || measuredWidths();
        const startX = event.clientX;
        const startWidth = widths[colIndex];
        setLayout({ ...current, widths });

        const onMove = (e) => {
            const width = Math.max(MIN_WIDTH, Math.round(startWidth + e.clientX - startX));
            setLayout((prev) => ({ ...prev, widths: { ...prev.widths, [colIndex]: width } }));
        };
        const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            // The mouseup lands on the header: don't let it trigger a sort.
            suppressClickRef.current = true;
            setTimeout(() => { suppressClickRef.current = false; }, 0);
        };
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current]);

    // Double-click on the resize handle: fit the column to its content.
    const autoFit = useCallback((event, colIndex, rows) => {
        event.preventDefault();
        event.stopPropagation();
        const header = headerRefs.current[colIndex];
        const cell = header?.closest('table')?.querySelector('tbody td');
        const canvas = document.createElement('canvas').getContext('2d');
        let max = 0;
        if (cell) {
            canvas.font = getComputedStyle(cell).font;
            for (const row of rows.slice(0, AUTOFIT_SAMPLE_ROWS)) {
                max = Math.max(max, canvas.measureText(row[colIndex] === null || row[colIndex] === undefined ? 'NULL' : String(row[colIndex])).width);
            }
        }
        if (header) {
            canvas.font = getComputedStyle(header).font;
            max = Math.max(max, canvas.measureText(columns[colIndex]).width + 20); // + sort icon
        }
        const width = Math.min(MAX_AUTOFIT_WIDTH, Math.max(MIN_WIDTH, Math.ceil(max + 28))); // + cell padding
        const widths = current.widths || measuredWidths();
        setLayout({ ...current, widths: { ...widths, [colIndex]: width } });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current, columns]);

    // --- Reorder (HTML5 drag & drop on the headers) ----------------------------------------
    // The dragged position lives in a ref (events can arrive before React re-renders); the state
    // copy only drives the visual feedback.
    const dragFromRef = useRef(null);
    const sideOf = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        return e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
    };
    const endDrag = () => {
        dragFromRef.current = null;
        setDragFrom(null);
        setDropTarget(null);
    };
    const dragProps = (position) => ({
        draggable: true,
        onDragStart: (e) => {
            dragFromRef.current = position;
            setDragFrom(position);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(position));
        },
        onDragOver: (e) => {
            if (dragFromRef.current === null) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            const side = sideOf(e);
            setDropTarget((prev) => (prev?.position === position && prev?.side === side ? prev : { position, side }));
        },
        onDrop: (e) => {
            e.preventDefault();
            const from = dragFromRef.current;
            if (from !== null) {
                let to = position + (sideOf(e) === 'right' ? 1 : 0);
                if (from < to) to -= 1;
                if (to !== from) {
                    setLayout((prev) => {
                        const order = [...prev.order];
                        const [moved] = order.splice(from, 1);
                        order.splice(to, 0, moved);
                        return { ...prev, order };
                    });
                }
            }
            endDrag();
        },
        onDragEnd: endDrag,
    });

    return {
        order: current.order,
        widths: current.widths,
        totalWidth: current.widths ? current.order.reduce((sum, i) => sum + current.widths[i], 0) : null,
        headerRef: (colIndex) => (el) => { headerRefs.current[colIndex] = el; },
        startResize,
        autoFit,
        dragProps,
        dragFrom,
        dropTarget,
        shouldSuppressClick: () => suppressClickRef.current,
    };
}
