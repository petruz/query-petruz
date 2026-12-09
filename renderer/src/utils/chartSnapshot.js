/**
 * Image of the chart shown in `container`, for the PNG / PDF export.
 *
 * A single Chart.js chart is one canvas and is exported as it is. A gauge grid is many canvases
 * plus HTML text (title, labels, values): those are marked with `data-export-root` (the area to
 * capture) and `data-export-text` (text to draw), and are composed into one canvas at the positions
 * they have on screen, including the part of the grid that is scrolled out of view.
 */
export function snapshotChart(container) {
    if (!container) return null;
    const root = container.querySelector('[data-export-root]');
    if (!root) return container.querySelector('canvas');

    const dpr = window.devicePixelRatio || 1;
    const origin = root.getBoundingClientRect();
    const width = root.scrollWidth;
    const height = root.scrollHeight;
    // Position of an element inside the whole (scrollable) root, in CSS pixels
    const place = (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - origin.left + root.scrollLeft, y: r.top - origin.top + root.scrollTop, w: r.width, h: r.height };
    };

    const out = document.createElement('canvas');
    out.width = Math.round(width * dpr);
    out.height = Math.round(height * dpr);
    const ctx = out.getContext('2d');
    ctx.scale(dpr, dpr);

    // Opaque background: the text uses the theme colours, which would be unreadable on a
    // transparent PNG or on the white PDF page with the dark theme.
    ctx.fillStyle = findBackground(root);
    ctx.fillRect(0, 0, width, height);

    root.querySelectorAll('canvas').forEach((canvas) => {
        const p = place(canvas);
        if (p.w > 0 && p.h > 0) ctx.drawImage(canvas, p.x, p.y, p.w, p.h);
    });

    root.querySelectorAll('[data-export-text]').forEach((el) => {
        const text = el.textContent;
        if (!text) return;
        const p = place(el);
        const style = getComputedStyle(el);
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y, p.w, p.h); // labels are truncated on screen: keep them inside their box
        ctx.clip();
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        ctx.fillStyle = style.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        let line = text;
        if (ctx.measureText(line).width > p.w) {
            while (line.length > 1 && ctx.measureText(`${line}…`).width > p.w) line = line.slice(0, -1);
            line = `${line}…`;
        }
        ctx.fillText(line, p.x + p.w / 2, p.y + p.h / 2);
        ctx.restore();
    });
    return out;
}

/** The first non-transparent background colour from `el` up through its ancestors. */
function findBackground(el) {
    for (let node = el; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor;
        if (color && color !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(color)) return color;
    }
    return getComputedStyle(document.body).backgroundColor || '#ffffff';
}
