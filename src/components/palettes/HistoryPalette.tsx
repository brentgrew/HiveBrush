import React from 'react';
import { EditorDocument } from '../../types/editor';

interface HistoryPaletteProps {
  doc: EditorDocument | null;
  onJumpToHistory: (index: number) => void;
}

export const HistoryPalette: React.FC<HistoryPaletteProps> = ({ doc, onJumpToHistory }) => {
  return (
    <div className="psp-palette-body">
      <div
        className="psp-inset"
        style={{
          height: 104,
          overflowY: 'auto',
          background: 'var(--bg-list)',
        }}
      >
        {!doc ? (
          <div style={{ padding: 8, color: 'var(--text-muted)', textAlign: 'center' }}>No history</div>
        ) : (
          doc.history.map((entry, idx) => {
            const isCurrent = idx === doc.historyIndex;
            const isFuture = idx > doc.historyIndex;
            return (
              <div
                key={entry.id}
                title={`Jump to history state #${idx + 1}: ${entry.label} (Ctrl+Z Undo / Ctrl+Y Redo)`}
                onClick={() => onJumpToHistory(idx)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '2px 6px',
                  cursor: 'pointer',
                  background: isCurrent ? 'var(--accent)' : 'transparent',
                  color: isCurrent ? 'var(--accent-text)' : isFuture ? 'var(--text-disabled)' : 'var(--text-main)',
                  fontWeight: isCurrent ? 700 : 400,
                  borderBottom: '1px solid var(--bevel-mid)',
                }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {idx + 1}. {entry.label}
                </span>
                <span style={{ fontSize: 9.5, opacity: 0.72 }}>
                  {new Date(entry.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
