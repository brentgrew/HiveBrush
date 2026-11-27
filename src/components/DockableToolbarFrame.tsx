import React from 'react';
import { GripVertical, Lock, PanelTop, PictureInPicture2, X } from 'lucide-react';
import { ToolbarId, ToolbarLayout } from '../types/editor';

export interface ToolbarDragInfo {
  id: ToolbarId;
  title: string;
  clientX: number;
  clientY: number;
  targetZone: 'top' | 'canvas-top' | 'bottom' | 'left' | 'right' | 'floating';
}

interface DockableToolbarFrameProps {
  layout: ToolbarLayout;
  title: string;
  locked: boolean;
  isDraggingThis: boolean;
  onGripPointerDown: (e: React.PointerEvent, id: ToolbarId) => void;
  onToggleFloatDock: (id: ToolbarId) => void;
  onClose: (id: ToolbarId) => void;
  onBringToFront: (id: ToolbarId) => void;
  children: React.ReactNode;
}

export const DockableToolbarFrame: React.FC<DockableToolbarFrameProps> = ({
  layout,
  title,
  locked,
  isDraggingThis,
  onGripPointerDown,
  onToggleFloatDock,
  onClose,
  onBringToFront,
  children,
}) => {
  const isFloating = layout.dock === 'floating';
  const isVertical = layout.dock === 'left' || layout.dock === 'right';

  if (isFloating) {
    return (
      <div
        className="psp-floating-toolbar psp-outset"
        style={{
          position: 'fixed',
          left: layout.floatX,
          top: layout.floatY,
          zIndex: layout.zIndex,
          maxWidth: 'calc(100vw - 24px)',
          background: 'var(--bg-chrome)',
          boxShadow: '4px 6px 18px rgba(0, 0, 0, 0.52)',
        }}
        onMouseDown={() => onBringToFront(layout.id)}
      >
        <div
          className={`psp-palette-header ${locked ? 'locked' : 'draggable'}`}
          style={{ height: 18, fontSize: 10 }}
          title={
            locked
              ? `${title} — Layout is locked`
              : `${title} — Drag titlebar to move anywhere, or drop near Top / Above Canvas / Left / Right / Bottom to dock`
          }
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            onBringToFront(layout.id);
            onGripPointerDown(e, layout.id);
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {locked ? <Lock size={9} /> : <GripVertical size={10} />}
            <span>{title}</span>
          </span>
          <div style={{ display: 'flex', gap: 2 }}>
            <button
              type="button"
              className="psp-win-btn"
              style={{ width: 15, height: 13 }}
              disabled={locked}
              title="Dock toolbar back into workspace"
              onClick={() => !locked && onToggleFloatDock(layout.id)}
            >
              <PanelTop size={9} />
            </button>
            <button
              type="button"
              className="psp-win-btn close"
              style={{ width: 15, height: 13 }}
              title={`Hide ${title} (re-enable anytime from View menu)`}
              onClick={() => onClose(layout.id)}
            >
              <X size={9} />
            </button>
          </div>
        </div>
        <div style={{ padding: 2 }}>{children}</div>
      </div>
    );
  }

  return (
    <div
      data-toolbar-id={layout.id}
      style={{
        display: 'flex',
        flexDirection: isVertical ? 'column' : 'row',
        alignItems: 'stretch',
        opacity: isDraggingThis ? 0.45 : 1,
        flexShrink: 0,
        background: 'var(--bg-chrome)',
        borderTop: isVertical ? undefined : '1px solid var(--bevel-light)',
        borderBottom: isVertical ? undefined : '1px solid var(--bevel-dark)',
        borderLeft: layout.dock === 'right' ? '1px solid var(--bevel-dark)' : undefined,
        borderRight: layout.dock === 'left' ? '1px solid var(--bevel-dark)' : undefined,
      }}
    >
      {/* Draggable Retro Grip Handle */}
      <div
        onPointerDown={(e) => onGripPointerDown(e, layout.id)}
        onDoubleClick={() => !locked && onToggleFloatDock(layout.id)}
        title={
          locked
            ? `${title} — Layout is locked (unlock in View menu or Lock button to move)`
            : `${title} — Drag grip to move/dock (Top, Above Canvas, Left, Right, Bottom, or Floating). Double-click to float!`
        }
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: locked ? 'default' : 'grab',
          padding: isVertical ? '3px 2px' : '0 3px',
          background: 'var(--bg-chrome)',
          borderRight: isVertical ? undefined : '1px solid var(--bevel-mid)',
          borderBottom: isVertical ? '1px solid var(--bevel-mid)' : undefined,
          flexShrink: 0,
        }}
      >
        {isVertical ? (
          <div className="psp-grip-h" style={{ margin: '1px auto', pointerEvents: 'none' }} />
        ) : (
          <div className="psp-grip" style={{ margin: '0 1px', pointerEvents: 'none' }} />
        )}
      </div>

      {/* Toolbar Content */}
      <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex' }}>{children}</div>

      {/* Subtle Undock / Float Quick Button */}
      {!locked && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isVertical ? '2px 0' : '0 3px',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="psp-tool-btn"
            style={{ width: 16, height: 16, opacity: 0.72 }}
            title={`Undock ${title} into a movable floating bar`}
            onClick={() => onToggleFloatDock(layout.id)}
          >
            <PictureInPicture2 size={10} />
          </button>
        </div>
      )}
    </div>
  );
};
