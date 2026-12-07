import React from 'react';
import clsx from 'clsx';

/**
 * Resize handle: 6px grab area centered on a panel edge, with a 1px line
 * that lights up in the accent color on hover / while dragging.
 * The parent must be `relative`; `edge` picks which edge it sits on.
 */
const EDGE_CLASSES = {
    right: 'top-0 -right-[3px] h-full w-[6px] cursor-col-resize',
    bottom: 'left-0 -bottom-[3px] w-full h-[6px] cursor-row-resize',
    top: 'left-0 -top-[3px] w-full h-[6px] cursor-row-resize',
};

const Splitter = ({ edge, active, onMouseDown, onDoubleClick, title = 'Drag to resize, double-click to reset' }) => {
    const isVertical = edge === 'right';
    return (
        <div
            className={clsx('group absolute z-20', EDGE_CLASSES[edge])}
            onMouseDown={onMouseDown}
            onDoubleClick={onDoubleClick}
            title={title}
        >
            <div
                className={clsx(
                    'absolute transition-colors duration-150',
                    isVertical ? 'inset-y-0 left-1/2 -translate-x-1/2 w-[2px]' : 'inset-x-0 top-1/2 -translate-y-1/2 h-[2px]',
                    active ? 'bg-accent' : 'bg-transparent group-hover:bg-accent group-hover:delay-150'
                )}
            />
        </div>
    );
};

export default Splitter;
