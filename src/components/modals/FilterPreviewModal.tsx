import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FILTER_CATALOG, FilterDefinition } from '../../engine/filtersEngine';
import { NumericInput } from '../NumericInput';

interface FilterPreviewModalProps {
  filterId: string;
  sourceCanvas: HTMLCanvasElement;
  onApply: (filter: FilterDefinition, params: Record<string, number | boolean | string>) => void;
  onClose: () => void;
}

export const FilterPreviewModal: React.FC<FilterPreviewModalProps> = ({
  filterId,
  sourceCanvas,
  onApply,
  onClose,
}) => {
  const filter = FILTER_CATALOG[filterId];
  const initialParams = useMemo(() => {
    const map: Record<string, number | boolean | string> = {};
    if (filter) {
      for (const p of filter.params) map[p.key] = p.defaultValue;
    }
    return map;
  }, [filter]);

  const [params, setParams] = useState<Record<string, number | boolean | string>>(initialParams);
  const beforeRef = useRef<HTMLCanvasElement>(null);
  const afterRef = useRef<HTMLCanvasElement>(null);

  // Build scaled preview ImageData (max 280px wide for instant real-time scrubbing!)
  const previewSrc = useMemo(() => {
    const maxDim = 270;
    const scale = Math.min(1, maxDim / Math.max(1, sourceCanvas.width), maxDim / Math.max(1, sourceCanvas.height));
    const pw = Math.max(1, Math.round(sourceCanvas.width * scale));
    const ph = Math.max(1, Math.round(sourceCanvas.height * scale));
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    c.getContext('2d')!.drawImage(sourceCanvas, 0, 0, pw, ph);
    return c.getContext('2d')!.getImageData(0, 0, pw, ph);
  }, [sourceCanvas]);

  useEffect(() => {
    setParams(initialParams);
  }, [initialParams]);

  useEffect(() => {
    if (!filter) return;
    const bCan = beforeRef.current;
    const aCan = afterRef.current;
    if (!bCan || !aCan) return;
    bCan.width = previewSrc.width;
    bCan.height = previewSrc.height;
    aCan.width = previewSrc.width;
    aCan.height = previewSrc.height;
    bCan.getContext('2d')!.putImageData(previewSrc, 0, 0);

    const timer = window.setTimeout(() => {
      const processed = filter.apply(previewSrc, params);
      aCan.getContext('2d')!.putImageData(processed, 0, 0);
    }, 15);
    return () => window.clearTimeout(timer);
  }, [filter, previewSrc, params]);

  if (!filter) return null;

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 620 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>
            {filter.category} — {filter.name}
          </span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>{filter.description}</div>

          {/* Authentic PSP 8 Side-by-Side Before & After Preview */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontWeight: 700, textAlign: 'center' }}>Original (Before)</div>
              <div
                className="psp-inset psp-checkerboard"
                style={{
                  height: 220,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <canvas ref={beforeRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontWeight: 700, textAlign: 'center' }}>Preview (After)</div>
              <div
                className="psp-inset psp-checkerboard"
                style={{
                  height: 220,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <canvas ref={afterRef} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
              </div>
            </div>
          </div>

          {/* Parameter Controls */}
          <fieldset className="psp-fieldset">
            <legend>Parameters</legend>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {filter.params.map((p) => {
                const val = params[p.key];
                if (p.type === 'range') {
                  return (
                    <div key={p.key} style={{ display: 'grid', gridTemplateColumns: '145px 1fr 66px', alignItems: 'center', gap: 8 }}>
                      <label>{p.label}:</label>
                      <input
                        type="range"
                        className="psp-slider"
                        min={p.min}
                        max={p.max}
                        step={p.step || 1}
                        value={Number(val)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: Number(e.target.value) }))}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <NumericInput
                          min={p.min}
                          max={p.max}
                          step={p.step || 1}
                          allowDecimal={Boolean(p.step && p.step < 1)}
                          allowNegative={Boolean(p.min !== undefined && p.min < 0)}
                          fallback={Number(p.defaultValue)}
                          value={Number(val)}
                          onChange={(nextVal) => setParams((prev) => ({ ...prev, [p.key]: nextVal }))}
                          style={{ width: 52 }}
                        />
                        {p.unit && <span>{p.unit}</span>}
                      </div>
                    </div>
                  );
                }
                if (p.type === 'checkbox') {
                  return (
                    <label key={p.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                      />
                      <span>{p.label}</span>
                    </label>
                  );
                }
                if (p.type === 'select' && p.options) {
                  return (
                    <div key={p.key} style={{ display: 'grid', gridTemplateColumns: '145px 1fr', alignItems: 'center', gap: 8 }}>
                      <label>{p.label}:</label>
                      <select
                        className="psp-select"
                        value={String(val)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                      >
                        {p.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }
                if (p.type === 'color') {
                  return (
                    <div key={p.key} style={{ display: 'grid', gridTemplateColumns: '145px auto', alignItems: 'center', gap: 8 }}>
                      <label>{p.label}:</label>
                      <input
                        type="color"
                        value={String(val)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                        style={{ width: 48, height: 22 }}
                      />
                    </div>
                  );
                }
                return null;
              })}
            </div>
          </fieldset>
        </div>

        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={() => setParams(initialParams)}>
            Reset Defaults
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="psp-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            onClick={() => onApply(filter, params)}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
