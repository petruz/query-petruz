import React from 'react';
import ReactMarkdown from 'react-markdown';

const markdownComponents = {
    p: ({ _node, ...props }) => <p className="mb-1.5 last:mb-0 leading-relaxed text-fg" {...props} />,
    strong: ({ _node, ...props }) => <strong className="font-bold text-fg" {...props} />,
    b: ({ _node, ...props }) => <b className="font-bold text-fg" {...props} />,
    em: ({ _node, ...props }) => <em className="italic text-fg" {...props} />,
    i: ({ _node, ...props }) => <i className="italic text-fg" {...props} />,
    code: ({ _node, _inline, ...props }) => (
        <code className="bg-surface-2 text-warning px-1 py-0.5 rounded text-[11px] font-mono border border-line-strong" {...props} />
    ),
    pre: ({ _node, ...props }) => (
        <pre className="bg-surface-2 p-2 rounded text-[11px] font-mono overflow-x-auto my-1.5 border border-line-strong" {...props} />
    ),
    ul: ({ _node, ...props }) => <ul className="list-disc pl-4 mb-1.5 space-y-0.5 text-fg" {...props} />,
    ol: ({ _node, ...props }) => <ol className="list-decimal pl-4 mb-1.5 space-y-0.5 text-fg" {...props} />,
    li: ({ _node, ...props }) => <li className="leading-relaxed" {...props} />,
    h1: ({ _node, ...props }) => <h1 className="text-sm font-bold text-fg border-b border-line-strong pb-0.5 mb-1" {...props} />,
    h2: ({ _node, ...props }) => <h2 className="text-xs font-bold text-fg mb-1" {...props} />,
    h3: ({ _node, ...props }) => <h3 className="text-xs font-semibold text-fg mb-0.5" {...props} />,
    blockquote: ({ _node, ...props }) => (
        <blockquote className="border-l-2 border-accent pl-2 italic text-fg-muted my-1" {...props} />
    ),
    a: ({ _node, ...props }) => (
        <a className="text-accent-text underline hover:text-accent" target="_blank" rel="noreferrer" {...props} />
    ),
    hr: () => <hr className="border-line-strong my-1.5" />
};

const MarkdownComment = ({ content, className = '', textSize = 'text-xs' }) => {
    if (!content) return null;
    return (
        <div className={`font-normal ${textSize} text-fg ${className}`}>
            <ReactMarkdown components={markdownComponents}>
                {content}
            </ReactMarkdown>
        </div>
    );
};

export default MarkdownComment;
