import React from 'react';
import {
  ClipboardPaste,
  Copy,
  FilePlus2,
  FolderOpen,
  Grid,
  LayoutGrid,
  Lock,
  Maximize2,
  Redo2,
  Ruler,
  Save,
  Scissors,
  Sparkles,
  Undo2,
  Unlock,
  Wand2,
  ZoomIn,
  ZoomOut,
  Download,
  PanelTop,
} from 'lucide-react';
import { ThemeId, THEMES } from '../types/editor';

interface StandardToolbarProps {
  hasDoc: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasClipboard: boolean;
  showRulers: boolean;
  showGrid: boolean;
  layoutLocked: boolean;
  windowMode: 'mdi' | 'tabbed';
  theme: ThemeId;
  zoom: number;
  swarmConnected: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExport: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomOut: () => void;
  onZoom100: () => void;
  onZoomFit: () => void;
  onZoomIn: () => void;
  onToggleRulers: () => void;
  onToggleGrid: () => void;
  onToggleLayoutLock: () => void;
  onToggleWindowMode: () => void;
  onOneStepPhotoFix: () => void;
  onOpenSwarmGenerate: () => void;
  onSetTheme: (t: ThemeId) => void;
}

export const StandardToolbar: React.FC<StandardToolbarProps> = ({
  hasDoc,
  canUndo,
  canRedo,
  hasClipboard,
  showRulers,
  showGrid,
  layoutLocked,
  windowMode,
  theme,
  zoom,
  swarmConnected,
  onNew,
  onOpen,
  onSave,
  onExport,
  onCut,
  onCopy,
  onPaste,
  onUndo,
  onRedo,
  onZoomOut,
  onZoom100,
  onZoomFit,
  onZoomIn,
  onToggleRulers,
  onToggleGrid,
  onToggleLayoutLock,
  onToggleWindowMode,
  onOneStepPhotoFix,
  onOpenSwarmGenerate,
  onSetTheme,
}) => {
  return (
    <div className="psp-toolbar-row" style={{ flex: 1, borderTop: 'none', borderBottom: 'none' }}>
      <button type="button" className="psp-tool-btn" title="New Image (Ctrl+N)" onClick={onNew}>
        <FilePlus2 size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Open Image / .hivebrush Project (Ctrl+O)" onClick={onOpen}>
        <FolderOpen size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Save (Ctrl+S)" disabled={!hasDoc} onClick={onSave}>
        <Save size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Export PNG/JPG/WebP/BMP" disabled={!hasDoc} onClick={onExport}>
        <Download size={14} />
      </button>

      <div className="psp-sep-v" />

      <button type="button" className="psp-tool-btn" title="Cut (Ctrl+X)" disabled={!hasDoc} onClick={onCut}>
        <Scissors size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Copy (Ctrl+C)" disabled={!hasDoc} onClick={onCopy}>
        <Copy size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Paste As New Layer (Ctrl+L)" disabled={!hasDoc || !hasClipboard} onClick={onPaste}>
        <ClipboardPaste size={14} />
      </button>

      <div className="psp-sep-v" />

      <button type="button" className="psp-tool-btn" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
        <Undo2 size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={onRedo}>
        <Redo2 size={14} />
      </button>

      <div className="psp-sep-v" />

      <button type="button" className="psp-tool-btn" title="Zoom Out (-)" disabled={!hasDoc} onClick={onZoomOut}>
        <ZoomOut size={14} />
      </button>
      <button
        type="button"
        className="psp-btn"
        style={{ padding: '1px 6px', height: 22, minWidth: 46, fontSize: 10.5 }}
        title="Click for 100% Normal View"
        disabled={!hasDoc}
        onClick={onZoom100}
      >
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className="psp-tool-btn" title="Zoom In (+)" disabled={!hasDoc} onClick={onZoomIn}>
        <ZoomIn size={14} />
      </button>
      <button type="button" className="psp-tool-btn" title="Fit Image to Window (Ctrl+0)" disabled={!hasDoc} onClick={onZoomFit}>
        <Maximize2 size={13} />
      </button>

      <div className="psp-sep-v" />

      <button
        type="button"
        className={`psp-tool-btn ${showRulers ? 'active' : ''}`}
        title="Toggle Rulers (Ctrl+Alt+R)"
        onClick={onToggleRulers}
      >
        <Ruler size={14} />
      </button>
      <button
        type="button"
        className={`psp-tool-btn ${showGrid ? 'active' : ''}`}
        title="Toggle Pixel Grid (Ctrl+Alt+G)"
        onClick={onToggleGrid}
      >
        <Grid size={14} />
      </button>
      <button
        type="button"
        className={`psp-tool-btn ${windowMode === 'mdi' ? 'active' : ''}`}
        title={windowMode === 'mdi' ? 'MDI Floating Windows (click for Tabbed)' : 'Tabbed Mode (click for Classic MDI)'}
        onClick={onToggleWindowMode}
      >
        {windowMode === 'mdi' ? <LayoutGrid size={14} /> : <PanelTop size={14} />}
      </button>
      <button
        type="button"
        className={`psp-tool-btn ${layoutLocked ? 'active' : ''}`}
        title={
          layoutLocked
            ? 'Workspace Layout Locked — click to unlock dragging & docking of modules'
            : 'Lock Workspace Layout — click to lock palettes & modules in place'
        }
        onClick={onToggleLayoutLock}
      >
        {layoutLocked ? <Lock size={13} /> : <Unlock size={13} />}
      </button>

      <div className="psp-sep-v" />

      <button
        type="button"
        className="psp-btn"
        style={{ height: 22, padding: '0 7px', gap: 4 }}
        title="PSP 8 Signature One Step Photo Fix (Auto Levels + Vibrance + Unsharp)"
        disabled={!hasDoc}
        onClick={onOneStepPhotoFix}
      >
        <Wand2 size={13} />
        <span>One Step Fix</span>
      </button>

      <button
        type="button"
        className="psp-btn"
        disabled={!swarmConnected}
        style={{
          height: 22,
          padding: '0 8px',
          gap: 4,
          marginLeft: 2,
          background: swarmConnected ? '#7a28cb' : undefined,
          color: swarmConnected ? '#ffffff' : undefined,
          fontWeight: 700,
          opacity: swarmConnected ? 1 : 0.55,
        }}
        title={
          swarmConnected
            ? 'Open SwarmUI Generation & Inpainting panel (F10)'
            : 'SwarmUI is not connected — start SwarmUI and click Refresh in Models & LoRAs'
        }
        onClick={onOpenSwarmGenerate}
      >
        <Sparkles size={13} />
        <span>SwarmUI Generate</span>
      </button>

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginRight: 2 }}>
        <span style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>Theme:</span>
        <select
          className="psp-select"
          value={theme}
          onChange={(e) => onSetTheme(e.target.value as ThemeId)}
          style={{ height: 21, minWidth: 104 }}
          title="Switch HiveBrush Retro Theme"
        >
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
