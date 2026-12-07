import React, { useState } from 'react';
import { Play, Save, MessageSquare, PanelTopClose, PanelTopOpen } from 'lucide-react';
import MenuBar from './MenuBar';
import MarkdownComment from './MarkdownComment';
import { isMac } from '../services/queryPetruzApi';
import lsdbDarkLogo from '../assets/lsdb_dark.png';
import lsdbLightLogo from '../assets/lsdb_light.png';

// Space reserved for the native window controls
const MAC_TRAFFIC_LIGHTS_WIDTH = 78;
const WINDOW_CONTROLS_OVERLAY_WIDTH = 140;

/**
 * Integrated title bar + main toolbar.
 * macOS: traffic lights on the left, menu is native.
 * Windows/Linux: in-app menu on the left, native controls overlay on the right.
 */
const TitleBar = ({
    theme,
    menuProps,
    queryName,
    comment,
    isDirty,
    onSave,
    isEditorVisible,
    onToggleEditor,
    onExecute,
    canExecute,
}) => {
    const [isCommentPreviewVisible, setIsCommentPreviewVisible] = useState(false);

    return (
        <div
            className="app-drag h-10 flex-shrink-0 flex items-center gap-3 bg-surface-1 border-b border-line select-none"
            style={{
                paddingLeft: isMac ? MAC_TRAFFIC_LIGHTS_WIDTH : 8,
                paddingRight: isMac ? 10 : WINDOW_CONTROLS_OVERLAY_WIDTH,
            }}
        >
            <img
                src={theme === 'light' ? lsdbLightLogo : lsdbDarkLogo}
                alt="l.s.d.b"
                className="h-6 w-auto object-contain pointer-events-none"
                draggable={false}
            />

            {!isMac && (
                <div className="app-no-drag">
                    <MenuBar {...menuProps} />
                </div>
            )}

            <div className="h-4 w-px bg-line" />

            {/* Current query */}
            <div className="flex items-center gap-1.5 min-w-0">
                <div
                    className="relative inline-flex items-center gap-1.5 min-w-0 cursor-default app-no-drag"
                    onMouseEnter={() => setIsCommentPreviewVisible(Boolean(comment))}
                    onMouseLeave={() => setIsCommentPreviewVisible(false)}
                >
                    <span className={`text-[13px] font-medium truncate max-w-[360px] ${queryName ? 'text-fg' : 'text-fg-faint'}`}>
                        {queryName || 'No query selected'}
                    </span>
                    {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" title="Unsaved changes" />}
                    {Boolean(comment) && (
                        <MessageSquare size={13} className="text-fg-faint hover:text-fg-muted flex-shrink-0" />
                    )}
                    {isCommentPreviewVisible && comment && (
                        <div className="absolute left-0 top-full mt-2 w-96 max-w-[80vw] bg-surface-2 border border-line-strong text-fg text-xs rounded-lg py-2.5 px-3.5 z-50 shadow-2xl shadow-black/40 pointer-events-none">
                            <div className="text-[11px] font-medium text-fg-muted mb-1.5 pb-1 border-b border-line">
                                Query Comment
                            </div>
                            <MarkdownComment content={comment} />
                        </div>
                    )}
                </div>
                {isDirty && (
                    <button
                        onClick={onSave}
                        className="p-1 rounded text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors"
                        title="Save Query Change"
                    >
                        <Save size={14} />
                    </button>
                )}
            </div>

            <div className="flex-1" />

            <button
                onClick={onToggleEditor}
                className="p-1.5 rounded text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors"
                title={isEditorVisible ? 'Hide Editor' : 'Show Editor'}
            >
                {isEditorVisible ? <PanelTopClose size={15} /> : <PanelTopOpen size={15} />}
            </button>

            <button
                onClick={onExecute}
                disabled={!canExecute}
                className="flex items-center gap-1.5 h-7 px-3 rounded bg-accent hover:bg-accent-hover disabled:bg-surface-hover disabled:text-fg-faint text-accent-fg text-[13px] font-medium transition-colors shadow-sm"
                title="Execute"
            >
                <Play size={13} className="fill-current" />
                Execute
            </button>
        </div>
    );
};

export default TitleBar;
