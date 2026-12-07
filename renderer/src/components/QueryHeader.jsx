import React, { useState } from 'react';
import { Save, MessageSquare } from 'lucide-react';
import MarkdownComment from './MarkdownComment';
import { MOD_LABEL } from '../hooks/useHotkeys';

// Must match the SQL editor padding (QueryEditor `padding={16}`) so the title lines up with the SQL
const EDITOR_PADDING = 16;

/**
 * Header above the SQL editor: query title (aligned with the SQL text), unsaved marker,
 * comment preview on hover and "open comment" on click, Save button.
 */
const QueryHeader = ({ queryName, comment, isDirty, onSave, onOpenComment }) => {
    const [isCommentPreviewVisible, setIsCommentPreviewVisible] = useState(false);

    return (
        <div
            className="h-10 flex-shrink-0 flex items-center gap-2 pr-2 bg-editor-bg border-b border-line select-none"
            style={{ paddingLeft: EDITOR_PADDING }}
        >
            <div
                className="relative inline-flex items-center gap-2 min-w-0"
                onMouseEnter={() => setIsCommentPreviewVisible(Boolean(comment))}
                onMouseLeave={() => setIsCommentPreviewVisible(false)}
            >
                <h2 className={`truncate ${queryName ? 'text-[15px] font-semibold text-fg tracking-tight' : 'text-[13px] text-fg-faint'}`}>
                    {queryName || 'No query selected'}
                </h2>
                {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" title="Unsaved changes" />}
                {Boolean(comment) && (
                    <button
                        onClick={() => {
                            setIsCommentPreviewVisible(false);
                            onOpenComment();
                        }}
                        className="p-1 rounded text-fg-faint hover:text-accent-text hover:bg-surface-hover transition-colors flex-shrink-0"
                        title="Open comment in a floating panel"
                    >
                        <MessageSquare size={14} />
                    </button>
                )}
                {isCommentPreviewVisible && comment && (
                    <div className="absolute left-0 top-full mt-1 w-96 max-w-[80vw] bg-surface-2 border border-line-strong text-fg text-xs rounded-lg py-2.5 px-3.5 z-50 shadow-2xl shadow-black/40 pointer-events-none">
                        <div className="flex items-center justify-between text-[11px] font-medium text-fg-muted mb-1.5 pb-1 border-b border-line">
                            <span>Query Comment</span>
                            <span className="text-fg-faint font-normal">Click the icon to pin</span>
                        </div>
                        <MarkdownComment content={comment} />
                    </div>
                )}
            </div>

            <div className="flex-1" />

            {isDirty && (
                <button
                    onClick={onSave}
                    className="flex items-center gap-1.5 h-7 px-2.5 rounded text-[12px] text-fg-muted hover:text-fg hover:bg-surface-hover border border-line transition-colors"
                    title={`Save Query Change (${MOD_LABEL}S)`}
                >
                    <Save size={13} />
                    Save
                </button>
            )}
        </div>
    );
};

export default QueryHeader;
