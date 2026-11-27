import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  applyConvolutionMatrix,
  applyCurvesAdjustment,
  applyLevelsAdjustment,
  buildCurveLUT,
} from '../../engine/filtersEngine';
import { computeHistogram } from '../../engine/canvasEngine';
import { NumericInput } from '../NumericInput';

function makeScaledPreview(sourceCanvas: HTMLCanvasElement, maxDim = 250): ImageData {
  const scale = Math.min(1, maxDim / Math.max(1, sourceCanvas.width), maxDim / Math.max(1, sourceCanvas.height));
  const pw = Math.max(1, Math.round(sourceCanvas.width * scale));
  const ph = Math.max(1, Math.round(sourceCanvas.height * scale));
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  c.getContext('2d')!.drawImage(sourceCanvas, 0, 0, pw, ph);
  return c.getContext('2d')!.getImageData(0, 0, pw, ph);
}

// =========================================================================
// LEVELS (HISTOGRAM ADJUSTMENT) MODAL
// =========================================================================
interface LevelsModalProps {
  sourceCanvas: HTMLCanvasElement;
  onApply: (opts: {
    channel: 'rgb' | 'r' | 'g' | 'b';
    inBlack: number;
    inGamma: number;
    inWhite: number;
    outBlack: number;
    outWhite: number;
  }) => void;
  onClose: () => void;
}

export const LevelsModal: React.FC<LevelsModalProps> = ({ sourceCanvas, onApply, onClose }) => {
  const [channel, setChannel] = useState<'rgb' | 'r' | 'g' | 'b'>('rgb');
  const [inBlack, setInBlack] = useState(0);
  const [inGamma, setInGamma] = useState(1);
  const [inWhite, setInWhite] = useState(255);
  const [outBlack, setOutBlack] = useState(0);
  const [outWhite, setOutWhite] = useState(255);

  const histRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const previewSrc = useMemo(() => makeScaledPreview(sourceCanvas, 260), [sourceCanvas]);
  const hist = useMemo(() => computeHistogram(sourceCanvas), [sourceCanvas]);

  useEffect(() => {
    const c = histRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#12151a';
    ctx.fillRect(0, 0, c.width, c.height);

    const arr = channel === 'r' ? hist.r : channel === 'g' ? hist.g : channel === 'b' ? hist.b : hist.lum;
    ctx.fillStyle =
      channel === 'r' ? '#ef4444' : channel === 'g' ? '#22c55e' : channel === 'b' ? '#3b82f6' : '#d0d7e3';
    for (let i = 0; i < 256; i++) {
      const h = Math.min(c.height - 2, (arr[i] / Math.max(1, hist.maxVal)) * (c.height - 4));
      ctx.fillRect((i / 256) * c.width, c.height - h, Math.max(1, c.width / 256), h);
    }

    // Black & White markers
    ctx.strokeStyle = '#ffcc00';
    ctx.beginPath();
    ctx.moveTo((inBlack / 255) * c.width, 0);
    ctx.lineTo((inBlack / 255) * c.width, c.height);
    ctx.moveTo((inWhite / 255) * c.width, 0);
    ctx.lineTo((inWhite / 255) * c.width, c.height);
    ctx.stroke();
  }, [hist, channel, inBlack, inWhite]);

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    c.width = previewSrc.width;
    c.height = previewSrc.height;
    const out = applyLevelsAdjustment(previewSrc, { channel, inBlack, inGamma, inWhite, outBlack, outWhite });
    c.getContext('2d')!.putImageData(out, 0, 0);
  }, [previewSrc, channel, inBlack, inGamma, inWhite, outBlack, outWhite]);

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 610 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Adjust — Levels (Histogram Adjustment)</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>

        <div className="psp-modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 250px', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>Channel:</span>
              <select className="psp-select" value={channel} onChange={(e) => setChannel(e.target.value as 'rgb' | 'r' | 'g' | 'b')}>
                <option value="rgb">RGB Master</option>
                <option value="r">Red</option>
                <option value="g">Green</option>
                <option value="b">Blue</option>
              </select>
            </div>

            <canvas ref={histRef} width={310} height={110} className="psp-inset" style={{ width: '100%', height: 110 }} />

            <fieldset className="psp-fieldset">
              <legend>Input Levels</legend>
              <div style={{ display: 'grid', gridTemplateColumns: '85px 1fr 44px', gap: 6, alignItems: 'center' }}>
                <span>Black Point:</span>
                <input type="range" className="psp-slider" min={0} max={250} value={inBlack} onChange={(e) => setInBlack(Math.min(inWhite - 2, Number(e.target.value)))} />
                <span>{inBlack}</span>

                <span>Mid Gamma:</span>
                <input type="range" className="psp-slider" min={0.2} max={3.5} step={0.05} value={inGamma} onChange={(e) => setInGamma(Number(e.target.value))} />
                <span>{inGamma.toFixed(2)}</span>

                <span>White Point:</span>
                <input type="range" className="psp-slider" min={5} max={255} value={inWhite} onChange={(e) => setInWhite(Math.max(inBlack + 2, Number(e.target.value)))} />
                <span>{inWhite}</span>
              </div>
            </fieldset>

            <fieldset className="psp-fieldset">
              <legend>Output Range</legend>
              <div style={{ display: 'grid', gridTemplateColumns: '85px 1fr 44px', gap: 6, alignItems: 'center' }}>
                <span>Output Black:</span>
                <input type="range" className="psp-slider" min={0} max={255} value={outBlack} onChange={(e) => setOutBlack(Number(e.target.value))} />
                <span>{outBlack}</span>

                <span>Output White:</span>
                <input type="range" className="psp-slider" min={0} max={255} value={outWhite} onChange={(e) => setOutWhite(Number(e.target.value))} />
                <span>{outWhite}</span>
              </div>
            </fieldset>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontWeight: 700, textAlign: 'center' }}>Live Preview</div>
            <div className="psp-inset psp-checkerboard" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <canvas ref={previewRef} style={{ maxWidth: '100%', maxHeight: 270, objectFit: 'contain' }} />
            </div>
          </div>
        </div>

        <div className="psp-modal-footer">
          <button
            type="button"
            className="psp-btn"
            onClick={() => {
              setInBlack(0);
              setInGamma(1);
              setInWhite(255);
              setOutBlack(0);
              setOutWhite(255);
            }}
          >
            Reset
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            onClick={() => onApply({ channel, inBlack, inGamma, inWhite, outBlack, outWhite })}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// CURVES SPLINE EDITOR MODAL
// =========================================================================
interface CurvesModalProps {
  sourceCanvas: HTMLCanvasElement;
  onApply: (luts: { rgb: Uint8Array; r: Uint8Array; g: Uint8Array; b: Uint8Array }) => void;
  onClose: () => void;
}

type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

export const CurvesModal: React.FC<CurvesModalProps> = ({ sourceCanvas, onApply, onClose }) => {
  const [channel, setChannel] = useState<CurveChannel>('rgb');
  const [curves, setCurves] = useState<Record<CurveChannel, { x: number; y: number }[]>>({
    rgb: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
    r: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
    g: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
    b: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
  });
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const curveCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const previewSrc = useMemo(() => makeScaledPreview(sourceCanvas, 260), [sourceCanvas]);

  const luts = useMemo(
    () => ({
      rgb: buildCurveLUT(curves.rgb),
      r: buildCurveLUT(curves.r),
      g: buildCurveLUT(curves.g),
      b: buildCurveLUT(curves.b),
    }),
    [curves]
  );

  // Draw interactive spline graph
  useEffect(() => {
    const c = curveCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const s = c.width;
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 0, s, s);

    // 4x4 grid
    ctx.strokeStyle = '#333944';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const p = (s / 4) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.moveTo(0, p);
      ctx.lineTo(s, p);
      ctx.stroke();
    }
    // Reference diagonal
    ctx.strokeStyle = '#4a5260';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.lineTo(s, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Evaluated curve
    const lut = luts[channel];
    ctx.strokeStyle =
      channel === 'r' ? '#ff5555' : channel === 'g' ? '#44dd66' : channel === 'b' ? '#5599ff' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < 256; x++) {
      const gx = (x / 255) * s;
      const gy = s - (lut[x] / 255) * s;
      if (x === 0) ctx.moveTo(gx, gy);
      else ctx.lineTo(gx, gy);
    }
    ctx.stroke();

    // Control points
    for (const pt of curves[channel]) {
      const gx = (pt.x / 255) * s;
      const gy = s - (pt.y / 255) * s;
      ctx.fillStyle = '#ffff00';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [curves, channel, luts]);

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    c.width = previewSrc.width;
    c.height = previewSrc.height;
    const out = applyCurvesAdjustment(previewSrc, luts);
    c.getContext('2d')!.putImageData(out, 0, 0);
  }, [previewSrc, luts]);

  const toVal = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(255, ((e.clientX - rect.left) / rect.width) * 255)));
    const y = Math.round(Math.max(0, Math.min(255, (1 - (e.clientY - rect.top) / rect.height) * 255)));
    return { x, y };
  };

  const applyPreset = (name: string) => {
    if (name === 'linear') {
      setCurves((c) => ({ ...c, [channel]: [{ x: 0, y: 0 }, { x: 255, y: 255 }] }));
    } else if (name === 's-curve') {
      setCurves((c) => ({ ...c, [channel]: [{ x: 0, y: 0 }, { x: 64, y: 44 }, { x: 192, y: 214 }, { x: 255, y: 255 }] }));
    } else if (name === 'matte') {
      setCurves((c) => ({ ...c, [channel]: [{ x: 0, y: 28 }, { x: 72, y: 64 }, { x: 192, y: 205 }, { x: 255, y: 242 }] }));
    } else if (name === 'lighten') {
      setCurves((c) => ({ ...c, [channel]: [{ x: 0, y: 0 }, { x: 110, y: 150 }, { x: 255, y: 255 }] }));
    } else if (name === 'darken') {
      setCurves((c) => ({ ...c, [channel]: [{ x: 0, y: 0 }, { x: 145, y: 105 }, { x: 255, y: 255 }] }));
    }
  };

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 590 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Adjust — Tone Curves</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>

        <div className="psp-modal-body" style={{ display: 'grid', gridTemplateColumns: '265px 1fr', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span>Channel:</span>
              <select className="psp-select" value={channel} onChange={(e) => setChannel(e.target.value as CurveChannel)}>
                <option value="rgb">RGB Master</option>
                <option value="r">Red</option>
                <option value="g">Green</option>
                <option value="b">Blue</option>
              </select>
            </div>

            <canvas
              ref={curveCanvasRef}
              width={256}
              height={256}
              className="psp-inset"
              style={{ width: 256, height: 256, cursor: 'crosshair' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const pt = toVal(e);
                const pts = curves[channel];
                const existingIdx = pts.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 16);
                if (e.button === 2 && existingIdx > 0 && existingIdx < pts.length - 1) {
                  setCurves((c) => ({ ...c, [channel]: pts.filter((_, i) => i !== existingIdx) }));
                  return;
                }
                if (existingIdx >= 0) {
                  setDragIdx(existingIdx);
                } else {
                  const next = [...pts, pt].sort((a, b) => a.x - b.x);
                  const newIdx = next.findIndex((p) => p === pt);
                  setCurves((c) => ({ ...c, [channel]: next }));
                  setDragIdx(newIdx);
                }
              }}
              onPointerMove={(e) => {
                if (dragIdx === null) return;
                const pt = toVal(e);
                setCurves((c) => {
                  const arr = [...c[channel]];
                  if (dragIdx === 0) arr[0] = { x: 0, y: pt.y };
                  else if (dragIdx === arr.length - 1) arr[arr.length - 1] = { x: 255, y: pt.y };
                  else arr[dragIdx] = { x: Math.max(arr[dragIdx - 1].x + 2, Math.min(arr[dragIdx + 1].x - 2, pt.x)), y: pt.y };
                  return { ...c, [channel]: arr };
                });
              }}
              onPointerUp={() => setDragIdx(null)}
              onContextMenu={(e) => e.preventDefault()}
            />

            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              Click curve to add point · Drag to bend · Right-click point to remove
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
              <button type="button" className="psp-btn" style={{ fontSize: 10 }} onClick={() => applyPreset('s-curve')}>S-Curve</button>
              <button type="button" className="psp-btn" style={{ fontSize: 10 }} onClick={() => applyPreset('matte')}>Film Matte</button>
              <button type="button" className="psp-btn" style={{ fontSize: 10 }} onClick={() => applyPreset('lighten')}>Lift</button>
              <button type="button" className="psp-btn" style={{ fontSize: 10 }} onClick={() => applyPreset('darken')}>Deepen</button>
              <button type="button" className="psp-btn" style={{ fontSize: 10 }} onClick={() => applyPreset('linear')}>Linear</button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontWeight: 700, textAlign: 'center' }}>Live Preview</div>
            <div className="psp-inset psp-checkerboard" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <canvas ref={previewRef} style={{ maxWidth: '100%', maxHeight: 280, objectFit: 'contain' }} />
            </div>
          </div>
        </div>

        <div className="psp-modal-footer">
          <button
            type="button"
            className="psp-btn"
            onClick={() =>
              setCurves({
                rgb: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
                r: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
                g: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
                b: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
              })
            }
          >
            Reset All
          </button>
          <div style={{ flex: 1 }} />
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={() => onApply(luts)}>OK</button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// USER DEFINED FILTER (CONVOLUTION MATRIX) MODAL — Iconic PSP 8 Feature!
// =========================================================================
interface ConvolutionModalProps {
  sourceCanvas: HTMLCanvasElement;
  onApply: (matrix: number[], divisor: number, bias: number) => void;
  onClose: () => void;
}

const MATRIX_PRESETS: Record<string, { label: string; m: number[]; div: number; bias: number }> = {
  sharpen: { label: 'Classic Sharpen', m: [0, -1, 0, -1, 5, -1, 0, -1, 0], div: 1, bias: 0 },
  edge: { label: 'Edge Detect (Laplacian)', m: [-1, -1, -1, -1, 8, -1, -1, -1, -1], div: 1, bias: 0 },
  emboss: { label: 'Classic Relief Emboss', m: [-2, -1, 0, -1, 1, 1, 0, 1, 2], div: 1, bias: 128 },
  blur: { label: 'Box Soften', m: [1, 1, 1, 1, 1, 1, 1, 1, 1], div: 9, bias: 0 },
  highpass: { label: 'High Pass Detail', m: [-1, -2, -1, -2, 13, -2, -1, -2, -1], div: 1, bias: 0 },
};

export const ConvolutionModal: React.FC<ConvolutionModalProps> = ({ sourceCanvas, onApply, onClose }) => {
  const [matrix, setMatrix] = useState<number[]>(MATRIX_PRESETS.sharpen.m);
  const [divisor, setDivisor] = useState(1);
  const [bias, setBias] = useState(0);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const previewSrc = useMemo(() => makeScaledPreview(sourceCanvas, 240), [sourceCanvas]);

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    c.width = previewSrc.width;
    c.height = previewSrc.height;
    const out = applyConvolutionMatrix(previewSrc, matrix, 3, divisor || 1, bias, true);
    c.getContext('2d')!.putImageData(out, 0, 0);
  }, [previewSrc, matrix, divisor, bias]);

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 540 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Effects — User Defined Filter (3×3 Convolution Matrix)</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>

        <div className="psp-modal-body" style={{ display: 'grid', gridTemplateColumns: '230px 1fr', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span>Preset:</span>
              <select
                className="psp-select"
                style={{ flex: 1 }}
                onChange={(e) => {
                  const p = MATRIX_PRESETS[e.target.value];
                  if (p) {
                    setMatrix([...p.m]);
                    setDivisor(p.div);
                    setBias(p.bias);
                  }
                }}
              >
                {Object.entries(MATRIX_PRESETS).map(([k, p]) => (
                  <option key={k} value={k}>{p.label}</option>
                ))}
              </select>
            </label>

            <fieldset className="psp-fieldset">
              <legend>3×3 Kernel Weights</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                {matrix.map((val, idx) => (
                  <NumericInput
                    key={idx}
                    value={val}
                    allowDecimal
                    allowNegative
                    fallback={0}
                    onChange={(nextVal) => {
                      const next = [...matrix];
                      next[idx] = nextVal;
                      setMatrix(next);
                    }}
                    style={{ width: '100%', textAlign: 'center' }}
                  />
                ))}
              </div>
            </fieldset>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Division Factor:</span>
                <NumericInput value={divisor} allowDecimal allowNegative fallback={1} onChange={setDivisor} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Bias (Offset):</span>
                <NumericInput value={bias} allowDecimal allowNegative fallback={0} onChange={setBias} />
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontWeight: 700, textAlign: 'center' }}>Live Preview</div>
            <div className="psp-inset psp-checkerboard" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <canvas ref={previewRef} style={{ maxWidth: '100%', maxHeight: 240, objectFit: 'contain' }} />
            </div>
          </div>
        </div>

        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={() => onApply(matrix, divisor || 1, bias)}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
