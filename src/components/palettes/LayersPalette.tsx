import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Plus,
  SquareDot,
  Trash2,
  Unlock,
} from 'lucide-react';
import { BLEND_MODES, BlendMode, EditorDocument, Layer } from '../../types/editor';

interface LayersPaletteProps {
  doc: EditorDocument | null;
  renderVersion: number;
  onSelectLayer: (id: string, editMask?: boolean) => void;
  onToggleVisibility: (id: string) => void;
  onChangeOpacity: (id: string, opacity: number) => void;
  onChangeBlendMode: (id: string, mode: BlendMode) => void;
  onToggleLockAlpha: (id: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onNewLayer: () => void;
  onDuplicateLayer: () => void;
  onDeleteLayer: () => void;
  onMergeDown: () => void;
  onAddMask: () => void;
  onMoveLayer: (dir: 'up' | 'down') => void;
}

const LayerThumb: React.FC<{ canvas: HTMLCanvasElement; version: number; isMask?: boolean }> = ({
  canvas,
  version,
  isMask,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ctx = el.getContext('2d')!;
    ctx.clearRect(0, 0, el.width, el.height);
    const scale = Math.min(el.width / Math.max(1, canvas.width), el.height / Math.max(1, canvas.height));
    const dw = canvas.width * scale;
    const dh = canvas.height * scale;
    ctx.drawImage(canvas, (el.width - dw) / 2, (el.height - dh) / 2, dw, dh);
  }, [canvas, version]);

  return (
    <canvas
      ref={ref}
      width={30}
      height={22}
      className={isMask ? '' : 'psp-checkerboard'}
      style={{
        width: 30,
        height: 22,
        border: '1px solid var(--bevel-shadow)',
        background: isMask ? '#000' : undefined,
        flexShrink: 0,
      }}
    />
  );
};

export const LayersPalette: React.FC<LayersPaletteProps> = ({
  doc,
  renderVersion,
  onSelectLayer,
  onToggleVisibility,
  onChangeOpacity,
  onChangeBlendMode,
  onToggleLockAlpha,
  onRenameLayer,
  onNewLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMergeDown,
  onAddMask,
  onMoveLayer,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const activeLayer: Layer | undefined = doc?.layers.find((l) => l.id === doc.activeLayerId);

  return (
    <div
      className="psp-palette-body"
      style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, minHeight: 165 }}
    >
          {/* Blend Mode + Opacity + Lock Alpha */}
          {activeLayer && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <select
                  className="psp-select"
                  style={{ flex: 1 }}
                  value={activeLayer.blendMode}
                  onChange={(e) => onChangeBlendMode(activeLayer.id, e.target.value as BlendMode)}
                  title="Layer Blend Mode"
                >
                  {BLEND_MODES.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`psp-tool-btn ${activeLayer.lockedAlpha ? 'active' : ''}`}
                  style={{ width: 22, height: 21 }}
                  title="Lock Transparency"
                  onClick={() => onToggleLockAlpha(activeLayer.id)}
                >
                  {activeLayer.lockedAlpha ? <Lock size={12} /> : <Unlock size={12} />}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }} title="Adjust active layer opacity (0% invisible to 100% solid)">
                <span style={{ fontSize: 10.5 }}>Opacity:</span>
                <input
                  type="range"
                  className="psp-slider"
                  min={0}
                  max={100}
                  value={activeLayer.opacity}
                  title={`Layer Opacity: ${activeLayer.opacity}%`}
                  onChange={(e) => onChangeOpacity(activeLayer.id, Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span style={{ minWidth: 30, textAlign: 'right' }}>{activeLayer.opacity}%</span>
              </div>
            </div>
          )}

          {/* Layer List (topmost layer rendered first like PSP 8) */}
          <div
            className="psp-inset"
            style={{
              flex: 1,
              minHeight: 80,
              overflowY: 'auto',
              background: 'var(--bg-list)',
            }}
          >
            {!doc ? (
              <div style={{ padding: 10, color: 'var(--text-muted)', textAlign: 'center' }}>
                No document open
              </div>
            ) : (
              [...doc.layers].reverse().map((layer) => {
                const isActive = layer.id === doc.activeLayerId;
                return (
                  <div
                    key={layer.id}
                    onClick={() => onSelectLayer(layer.id, false)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '3px 5px',
                      borderBottom: '1px solid var(--bevel-mid)',
                      background: isActive ? 'var(--accent)' : 'transparent',
                      color: isActive ? 'var(--accent-text)' : 'var(--text-main)',
                      cursor: 'pointer',
                    }}
                  >
                    <button
                      type="button"
                      title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(layer.id);
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        padding: 1,
                        display: 'flex',
                        opacity: layer.visible ? 1 : 0.45,
                      }}
                    >
                      {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>

                    <div
                      title="Click thumbnail to edit this layer's color pixels"
                      style={{
                        outline: isActive && !layer.editingMask ? '1px solid #fff' : 'none',
                        display: 'flex',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectLayer(layer.id, false);
                      }}
                    >
                      <LayerThumb canvas={layer.canvas} version={renderVersion} />
                    </div>

                    {layer.mask && (
                      <div
                        title="Click to paint directly on Layer Mask"
                        style={{
                          outline: isActive && layer.editingMask ? '2px solid #ff0' : 'none',
                          display: 'flex',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectLayer(layer.id, true);
                        }}
                      >
                        <LayerThumb canvas={layer.mask} version={renderVersion} isMask />
                      </div>
                    )}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      {editingId === layer.id ? (
                        <input
                          autoFocus
                          className="psp-input"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => {
                            if (editValue.trim()) onRenameLayer(layer.id, editValue.trim());
                            setEditingId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editValue.trim()) onRenameLayer(layer.id, editValue.trim());
                              setEditingId(null);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          onClick={(e) => e.stopPropagation()}
                          style={{ width: '100%', padding: '1px 3px' }}
                        />
                      ) : (
                        <div
                          title={`${layer.name} — Click to select layer, double-click to rename`}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingId(layer.id);
                            setEditValue(layer.name);
                          }}
                          style={{
                            fontWeight: isActive ? 700 : 400,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {layer.type === 'text' ? 'T ' : ''}
                          {layer.name}
                        </div>
                      )}
                      <div style={{ fontSize: 9.5, opacity: 0.78 }}>
                        {layer.blendMode} · {layer.opacity}%{layer.editingMask ? ' · Editing Mask' : ''}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Classic PSP 8 Layer Actions Bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button type="button" className="psp-tool-btn" title="New Raster Layer" disabled={!doc} onClick={onNewLayer}>
              <Plus size={13} />
            </button>
            <button type="button" className="psp-tool-btn" title="Duplicate Layer" disabled={!doc} onClick={onDuplicateLayer}>
              <Copy size={12} />
            </button>
            <button type="button" className="psp-tool-btn" title="Add Layer Mask" disabled={!doc} onClick={onAddMask}>
              <SquareDot size={13} />
            </button>
            <button type="button" className="psp-tool-btn" title="Merge All — flatten every layer into a single Background layer (Ctrl+E)" disabled={!doc || doc.layers.length < 2} onClick={onMergeDown}>
              <Layers size={13} />
            </button>
            <div style={{ flex: 1 }} />
            <button type="button" className="psp-tool-btn" title="Move Layer Up" disabled={!doc} onClick={() => onMoveLayer('up')}>
              <ArrowUp size={13} />
            </button>
            <button type="button" className="psp-tool-btn" title="Move Layer Down" disabled={!doc} onClick={() => onMoveLayer('down')}>
              <ArrowDown size={13} />
            </button>
            <button
              type="button"
              className="psp-tool-btn"
              title="Delete Layer"
              disabled={!doc || doc.layers.length <= 1}
              onClick={onDeleteLayer}
            >
              <Trash2 size={13} />
            </button>
          </div>
    </div>
  );
};
