import React from 'react';
import { EditorDocument, ToolId } from '../types/editor';
import { CursorSampleInfo } from './CanvasViewport';

interface StatusBarProps {
  activeDoc: EditorDocument | null;
  activeTool: ToolId;
  cursorInfo: CursorSampleInfo | null;
  statusMessage: string | null;
}

const TOOL_HINTS: Record<ToolId, string> = {
  pan: 'Drag to pan image. Ctrl+Wheel to zoom.',
  zoom: 'Left-click to zoom in; Right-click to zoom out.',
  pick: 'Drag to reposition active layer. Double-click layer in palette to rename.',
  crop: 'Drag to create crop region, then click Apply Crop in Tool Options.',
  'select-rect': 'Drag to create rectangular selection. Shift=Add, Ctrl=Subtract.',
  'select-ellipse': 'Drag to create elliptical selection. Shift=Add, Ctrl=Subtract.',
  'select-lasso': 'Click and drag freehand selection path.',
  'select-poly': 'Click points to trace polygon; double-click to close selection.',
  'magic-wand': 'Click a color region to select similar pixels.',
  dropper: 'Left-click samples Foreground; Right-click samples Background.',
  brush: 'Left-drag paints Foreground; Right-drag paints Background color.',
  airbrush: 'Hold and drag for soft airbrush spray. Right-drag uses Background.',
  pencil: 'Crisp pixel-accurate drawing without anti-aliasing.',
  'color-replacer': 'Drag to replace Background color pixels with Foreground color.',
  clone: 'Right-click to pick clone source point, then Left-drag to clone.',
  eraser: 'Drag to erase active layer pixels to transparency.',
  'bg-eraser': 'Click & drag to erase pixels matching the initial sampled color.',
  fill: 'Left-click fills with Foreground; Right-click fills with Background.',
  gradient: 'Drag across canvas to draw an interactive gradient.',
  text: 'Click anywhere on canvas to add an editable Text Layer.',
  shape: 'Drag to draw Preset Shape (FG stroke, BG fill).',
  'lighten-darken': 'Hold mouse down to continuously lighten (Left) or darken (Right) pixels until mouse-up.',
  'dodge-burn': 'Hold or drag to photometrically dodge (brighten) or burn (deepen) tonal exposure.',
  'soften-sharpen': 'Drag to locally soften (blur) or sharpen details.',
  smudge: 'Drag to push and blend colors smoothly.',
  saturation: 'Drag to boost or reduce color saturation locally.',
  'red-eye': 'Brush over red-eye pupils to neutralize red reflection.',
  'scratch-remover': 'Scratch Remover Tool: Click and drag along a scratch to select and remove it cleanly.',
  warp: 'Warp Brush: Drag to push, contract, expand, twirl, add noise, iron out, or unwarp pixels.',
  'ai-mask': 'Paint white mask overlay over the area to inpaint with SwarmUI (Right-drag erases mask).',
};

export const StatusBar: React.FC<StatusBarProps> = ({
  activeDoc,
  activeTool,
  cursorInfo,
  statusMessage,
}) => {
  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId);
  const hasAiMask = Boolean(activeDoc?.aiMask && activeDoc.aiMask.some((v) => v > 0));

  return (
    <div className="psp-statusbar">
      <div
        className="psp-status-well"
        style={{ flex: 1, minWidth: 160 }}
        title="Active tool usage hint and recent action feedback"
      >
        {statusMessage || TOOL_HINTS[activeTool]}
      </div>

      {cursorInfo && (
        <div
          className="psp-status-well"
          style={{ width: 178, gap: 6 }}
          title="Live cursor pixel coordinates (X, Y) and sampled RGB color under pointer"
        >
          <span>
            ({cursorInfo.x}, {cursorInfo.y})
          </span>
          {cursorInfo.inside && (
            <>
              <span
                style={{
                  width: 10,
                  height: 10,
                  background: `rgb(${cursorInfo.r},${cursorInfo.g},${cursorInfo.b})`,
                  border: '1px solid var(--bevel-shadow)',
                  display: 'inline-block',
                  flexShrink: 0,
                }}
              />
              <span style={{ color: 'var(--text-muted)' }}>
                RGB:{cursorInfo.r},{cursorInfo.g},{cursorInfo.b}
              </span>
            </>
          )}
        </div>
      )}

      {activeDoc?.selection?.bounds && (
        <div
          className="psp-status-well"
          style={{ minWidth: 112 }}
          title="Active selection bounding dimensions (Width × Height in pixels)"
        >
          Sel: {activeDoc.selection.bounds.w}×{activeDoc.selection.bounds.h}
        </div>
      )}

      {hasAiMask && (
        <div
          className="psp-status-well"
          style={{ color: '#7a28cb', fontWeight: 700 }}
          title="White SwarmUI Inpaint Mask is painted on this document (Ctrl+Z to undo, or click Clear Mask)"
        >
          ⬜ Inpaint Mask Active
        </div>
      )}

      {activeLayer && (
        <div
          className="psp-status-well"
          style={{ maxWidth: 195 }}
          title={`Active Layer: ${activeLayer.name}${activeLayer.editingMask ? ' [Editing Layer Mask]' : ''}`}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Layer: {activeLayer.name}
            {activeLayer.editingMask ? ' [Mask]' : ''}
          </span>
        </div>
      )}

      {activeDoc && (
        <>
          <div
            className="psp-status-well"
            style={{ minWidth: 122 }}
            title={`Document canvas dimensions: ${activeDoc.width} × ${activeDoc.height} pixels (32-bit RGBA)`}
          >
            {activeDoc.width} × {activeDoc.height} × RGBA
          </div>
          <div
            className="psp-status-well"
            style={{ minWidth: 52, justifyContent: 'center' }}
            title="Current viewport zoom percentage (Ctrl+Wheel or +/- to zoom, Ctrl+1 for 100%)"
          >
            {Math.round(activeDoc.zoom * 100)}%
          </div>
          <div
            className="psp-status-well"
            style={{ minWidth: 68, justifyContent: 'center' }}
            title="Undo/Redo history position (Ctrl+Z to Undo, Ctrl+Y to Redo)"
          >
            Undo {activeDoc.historyIndex + 1}/{activeDoc.history.length}
          </div>
        </>
      )}
    </div>
  );
};
