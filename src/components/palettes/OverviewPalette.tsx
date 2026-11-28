import React, { useEffect, useRef, useState } from 'react';
import { EditorDocument } from '../../types/editor';
import { compositeDocument, computeHistogram } from '../../engine/canvasEngine';

interface OverviewPaletteProps {
  doc: EditorDocument | null;
  renderVersion: number;
}

export const OverviewPalette: React.FC<OverviewPaletteProps> = ({
  doc,
  renderVersion,
}) => {
  const [tab, setTab] = useState<'overview' | 'histogram'>('overview');
  // Independent preview zoom & pan INSIDE the Navigator preview box (never zooms the main workspace image!)
  const [previewZoom, setPreviewZoom] = useState<number>(100); // 50%..800% relative to fit-in-box
  const [previewPan, setPreviewPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const thumbRef = useRef<HTMLCanvasElement>(null);
  const histRef = useRef<HTMLCanvasElement>(null);

  // Reset preview pan when switching documents
  useEffect(() => {
    setPreviewPan({ x: 0, y: 0 });
  }, [doc?.id]);

  useEffect(() => {
    if (!doc) {
      if (thumbRef.current) {
        const ctx = thumbRef.current.getContext('2d');
        ctx?.clearRect(0, 0, thumbRef.current.width, thumbRef.current.height);
      }
      if (histRef.current) {
        const ctx = histRef.current.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#14161a';
          ctx.fillRect(0, 0, histRef.current.width, histRef.current.height);
        }
      }
      return;
    }
    const flat = compositeDocument(doc);

    if (tab === 'overview' && thumbRef.current) {
      const c = thumbRef.current;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, c.width, c.height);

      const fitScale = Math.min((c.width - 6) / doc.width, (c.height - 6) / doc.height);
      const scale = fitScale * (previewZoom / 100);
      const dw = doc.width * scale;
      const dh = doc.height * scale;

      const maxPanX = Math.max(0, (dw - (c.width - 6)) / 2);
      const maxPanY = Math.max(0, (dh - (c.height - 6)) / 2);
      const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, previewPan.x));
      const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, previewPan.y));

      const dx = (c.width - dw) / 2 + clampedPanX;
      const dy = (c.height - dh) / 2 + clampedPanY;

      ctx.imageSmoothingEnabled = scale < 2.5;
      ctx.drawImage(flat, dx, dy, dw, dh);
      ctx.strokeStyle = '#ff2222';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        Math.max(0.75, dx + 0.75),
        Math.max(0.75, dy + 0.75),
        Math.min(c.width - 1.5, dw - 1.5),
        Math.min(c.height - 1.5, dh - 1.5)
      );
    }

    if (tab === 'histogram' && histRef.current) {
      const c = histRef.current;
      const ctx = c.getContext('2d')!;
      const hist = computeHistogram(flat);
      ctx.fillStyle = '#14161a';
      ctx.fillRect(0, 0, c.width, c.height);

      const drawChannel = (arr: Uint32Array, color: string) => {
        ctx.fillStyle = color;
        for (let i = 0; i < 256; i++) {
          const barH = Math.min(c.height - 2, (arr[i] / Math.max(1, hist.maxVal)) * (c.height - 4));
          const x = (i / 256) * c.width;
          ctx.fillRect(x, c.height - barH, Math.max(1, c.width / 256), barH);
        }
      };

      ctx.globalCompositeOperation = 'screen';
      drawChannel(hist.r, 'rgba(230, 55, 55, 0.72)');
      drawChannel(hist.g, 'rgba(55, 220, 95, 0.72)');
      drawChannel(hist.b, 'rgba(70, 130, 255, 0.72)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      for (let i = 0; i < 256; i++) {
        const y = c.height - Math.min(c.height - 2, (hist.lum[i] / Math.max(1, hist.maxVal)) * (c.height - 4));
        const x = (i / 256) * c.width;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [doc, renderVersion, tab, previewZoom, previewPan]);

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', gap: 2 }}>
        <button
          type="button"
          className={`psp-btn ${tab === 'overview' ? 'active' : ''}`}
          title="Show Navigator preview box with independent preview zoom slider"
          style={{ flex: 1, padding: '1px 4px', fontSize: 10 }}
          onClick={() => setTab('overview')}
        >
          Navigator
        </button>
        <button
          type="button"
          className={`psp-btn ${tab === 'histogram' ? 'active' : ''}`}
          title="Show live Red, Green, Blue, and Luminance distribution histogram"
          style={{ flex: 1, padding: '1px 4px', fontSize: 10 }}
          onClick={() => setTab('histogram')}
        >
          RGB Histogram
        </button>
      </div>

      {tab === 'overview' ? (
        <>
          <canvas
            ref={thumbRef}
            width={240}
            height={104}
            className="psp-inset psp-checkerboard"
            title={
              previewZoom > 100
                ? `Navigator Preview (${previewZoom}%) — drag inside preview to pan around`
                : 'Navigator Preview — use slider below to zoom this preview thumbnail'
            }
            style={{
              width: '100%',
              height: 104,
              display: 'block',
              cursor: previewZoom > 100 ? 'grab' : 'default',
            }}
            onWheel={(e) => {
              e.preventDefault();
              setPreviewZoom((z) => Math.max(50, Math.min(800, Math.round(z + (e.deltaY < 0 ? 25 : -25)))));
            }}
            onPointerDown={(e) => {
              if (previewZoom <= 100) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: previewPan.x,
                origY: previewPan.y,
              };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current) return;
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              setPreviewPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
          />
          {doc && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                type="range"
                className="psp-slider"
                min={50}
                max={800}
                value={previewZoom}
                title={`Preview Thumbnail Zoom (${previewZoom}%) — zooms ONLY this preview box, leaving main canvas untouched`}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setPreviewZoom(next);
                  if (next <= 100) setPreviewPan({ x: 0, y: 0 });
                }}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="psp-btn"
                title="Zoom preview thumbnail to 200% (1:1 detail inspection)"
                style={{ padding: '1px 5px', fontSize: 10 }}
                onClick={() => setPreviewZoom(200)}
              >
                2×
              </button>
              <button
                type="button"
                className="psp-btn"
                title="Fit preview thumbnail inside Navigator box (100%)"
                style={{ padding: '1px 5px', fontSize: 10 }}
                onClick={() => {
                  setPreviewZoom(100);
                  setPreviewPan({ x: 0, y: 0 });
                }}
              >
                Fit
              </button>
            </div>
          )}
        </>
      ) : (
        <canvas
          ref={histRef}
          width={240}
          height={104}
          className="psp-inset"
          title="RGB & Luminance tonal histogram (left = shadows, center = midtones, right = highlights)"
          style={{ width: '100%', height: 104, display: 'block' }}
        />
      )}
    </div>
  );
};
