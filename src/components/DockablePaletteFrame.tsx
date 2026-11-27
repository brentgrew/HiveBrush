import React from 'react';
import { GripVertical, Lock, PanelRightClose, PictureInPicture2 } from 'lucide-react';
import { PaletteModuleId, PaletteModuleLayout } from '../types/editor';

export interface PaletteDragInfo {
  id: PaletteModuleId;
  title: string;
  clientX: number;
  clientY: number;
  targetZone: 'left' | 'right' | 'floating';
  targetIndex: number;
}

interface DockablePaletteFrameProps {
  layout: PaletteModuleLayout;
  title: string;
  icon?: React.ReactNode;
  headerStyle?: React.CSSProperties;
  extraHeaderButtons?: React.ReactNode;
  locked: boolean;
  isDraggingThis: boolean;
  onToggleCollapse: () => void;
  onToggleFloatDock: () => void;
  onClose: () => void;
  onBringToFront: () => void;
  onHeaderPointerDown: (e: React.PointerEvent, id: PaletteModuleId) => void;
  onResizeFloatingWidth?: (newWidth: number) => void;
  children: React.ReactNode;
}

export const DockablePaletteFrame: React.FC<DockablePaletteFrameProps> = ({
  layout,
  title,
  icon,
  headerStyle,
  extraHeaderButtons,
  locked,
  isDraggingThis,
  onToggleCollapse,
  onToggleFloatDock,
  onClose,
  onBringToFront,
  onHeaderPointerDown,
  onResizeFloatingWidth,
  children,
}) => {
  const isFloating = layout.dock === 'floating';

  const startFloatResize = (e: React.PointerEvent) => {
    if (locked || !onResizeFloatingWidth) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startW = layout.floatWidth;
    const onMove = (ev: PointerEvent) => {
      const nextW = Math.max(228, Math.min(460, startW + (ev.clientX - startX)));
      onResizeFloatingWidth(Math.round(nextW));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const inner = (
    <div
      className="psp-palette"
      data-palette-id={layout.id}
      style={{
        opacity: isDraggingThis && !isFloating ? 0.42 : 1,
        position: 'relative',
      }}
      onMouseDown={isFloating ? onBringToFront : undefined}
    >
      <div
        className={`psp-palette-header ${locked ? 'locked' : 'draggable'}`}
        style={headerStyle}
        title={
          locked
            ? `${title} — Layout is locked (unlock in View menu or toolbar to drag/dock)`
            : `${title} — Drag to reorder, move to Left/Right dock, or float freely`
        }
        onPointerDown={(e) => {
          // Don't start drag when clicking header action buttons
          if ((e.target as HTMLElement).closest('button')) return;
          if (isFloating) onBringToFront();
          onHeaderPointerDown(e, layout.id);
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            minWidth: 0,
            overflow: 'hidden',
          }}
        >
          {locked ? (
            <Lock size={9} style={{ opacity: 0.85, flexShrink: 0 }} />
          ) : (
            <GripVertical size={11} style={{ opacity: 0.78, flexShrink: 0, marginLeft: -2 }} />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse();
            }}
            title={layout.collapsed ? 'Expand Panel' : 'Collapse Panel'}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              padding: '0 2px',
              cursor: 'pointer',
              fontSize: 10,
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            {layout.collapsed ? '▸' : '▾'}
          </button>
          {icon}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </span>
        </span>

        <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
          {extraHeaderButtons}
          <button
            type="button"
            className="psp-win-btn"
            style={{ width: 15, height: 14 }}
            disabled={locked}
            title={
              locked
                ? 'Layout is locked'
                : isFloating
                  ? 'Dock panel back to side dock'
                  : 'Undock panel as floating window'
            }
            onClick={(e) => {
              e.stopPropagation();
              if (!locked) onToggleFloatDock();
            }}
          >
            {isFloating ? <PanelRightClose size={9} /> : <PictureInPicture2 size={9} />}
          </button>
          <button
            type="button"
            className="psp-win-btn"
            style={{ width: 14, height: 14, fontSize: 9 }}
            title={`Hide ${title}`}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {!layout.collapsed && children}

      {isFloating && !locked && (
        <div
          onPointerDown={startFloatResize}
          title="Drag to resize floating palette width"
          style={{
            position: 'absolute',
            top: 20,
            right: 0,
            bottom: 0,
            width: 5,
            cursor: 'ew-resize',
          }}
        />
      )}
    </div>
  );

  if (isFloating) {
    return (
      <div
        className="psp-floating-palette"
        style={{
          left: layout.floatX,
          top: layout.floatY,
          width: layout.floatWidth,
          zIndex: layout.zIndex,
        }}
      >
        {inner}
      </div>
    );
  }

  return inner;
};
