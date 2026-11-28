import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AiProviderConfig,
  DetectedObjectSegment,
  EditorDocument,
  MaterialState,
  SelectionOp,
  ToolId,
  ToolSettings,
} from '../types/editor';
import { blendModeToComposite, compositeDocument, createLayer, rgbToHex } from '../engine/canvasEngine';
import { traceMaskContours } from '../services/objectSegmentationService';
import {
  blendWithSelectionMask,
  computeMarchingAntsEdges,
  createEllipseSelection,
  createMagicWandSelection,
  createPolygonSelection,
  createRectSelection,
} from '../engine/selectionEngine';
import {
  applyFloodFill,
  applyScratchRemover,
  applyWarpFieldStep,
  createWarpField,
  drawInteractiveGradient,
  drawPresetShape,
  paintAiMaskSegment,
  strokeLineSegment,
  WarpFieldState,
} from '../engine/toolEngine';
import { CropBoxRect } from './ToolOptionsBar';

export interface CursorSampleInfo {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  a: number;
  inside: boolean;
}

interface CanvasViewportProps {
  doc: EditorDocument;
  renderVersion: number;
  activeTool: ToolId;
  aiProviderConfig?: AiProviderConfig;
  settings: ToolSettings;
  materials: MaterialState;
  showRulers: boolean;
  showGrid: boolean;
  gridSize: number;
  cropBox: CropBoxRect | null;
  onCropBoxChange: (box: CropBoxRect | null) => void;
  onCursorMove: (info: CursorSampleInfo | null) => void;
  onSampleColor: (hex: string, target: 'foreground' | 'background') => void;
  onCommitCanvasEdit: (label: string) => void;
  onUpdateDocLive: (updater: (d: EditorDocument) => void, bumpRender?: boolean) => void;
  onUpdateToolSettings?: (patch: Partial<ToolSettings>) => void;
  onRequestTextInput: (x: number, y: number) => void;
  warpCommand?: { kind: 'apply' | 'cancel'; seq: number } | null;
  onWarpSessionChange?: (active: boolean) => void;
  objectOverlayEnabled?: boolean;
  objectTagsAlwaysOn?: boolean;
  onClickDetectedObject?: (seg: DetectedObjectSegment, additive: boolean, subtract: boolean) => void;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  doc,
  renderVersion,
  activeTool,
  aiProviderConfig,
  settings,
  materials,
  showRulers,
  showGrid,
  gridSize,
  cropBox,
  onCropBoxChange,
  onCursorMove,
  onSampleColor,
  onCommitCanvasEdit,
  onUpdateDocLive,
  onUpdateToolSettings,
  onRequestTextInput,
  warpCommand,
  onWarpSessionChange,
  objectOverlayEnabled = false,
  objectTagsAlwaysOn = false,
  onClickDetectedObject,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const hRulerRef = useRef<HTMLCanvasElement>(null);
  const vRulerRef = useRef<HTMLCanvasElement>(null);

  const liveCursorDocPosRef = useRef<{ x: number; y: number } | null>(null);
  const [cursorDocPos, setCursorDocPos] = useState<{ x: number; y: number } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [selModifier, setSelModifier] = useState<'none' | 'add' | 'subtract'>('none');

  // Refs for active drag gestures
  const isDrawingRef = useRef(false);
  const strokeBeforeRef = useRef<ImageData | null>(null);
  const strokeBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeBufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const holdRetouchTimerRef = useRef<number | null>(null);
  const lastPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lassoPtsRef = useRef<{ x: number; y: number }[]>([]);
  const polyPtsRef = useRef<{ x: number; y: number }[]>([]);
  const dragModeRef = useRef<
    'none' | 'pan' | 'paint' | 'warp' | 'scratch' | 'pick' | 'select' | 'shape' | 'gradient' | 'crop' | 'ai-mask'
  >('none');
  const warpFieldRef = useRef<WarpFieldState | null>(null);
  const lastWarpSeqRef = useRef<number>(0);
  const justCommittedWarpRef = useRef<boolean>(false);
  const cropDragActionRef = useRef<{
    kind: 'new' | 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';
    origBox: CropBoxRect;
  } | null>(null);
  const panStartRef = useRef<{ clientX: number; clientY: number; panX: number; panY: number }>({
    clientX: 0,
    clientY: 0,
    panX: 0,
    panY: 0,
  });
  const layerDragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const cloneDocOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const selectionDragStartRef = useRef<{
    mask: Uint8Array;
    width: number;
    height: number;
    bounds: { x: number; y: number; w: number; h: number } | null;
  } | null>(null);
  const bgEraseSampleRef = useRef<[number, number, number] | null>(null);
  const useBgBtnRef = useRef(false);
  const liveCompositeRef = useRef<HTMLCanvasElement | null>(null);
  const aiMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveAiMaskRef = useRef<Uint8Array | null>(null);
  const aiMaskStrokeBaseRef = useRef<Uint8Array | null>(null);
  const aiMaskStrokeVisitedRef = useRef<Uint8Array | null>(null);
  const aiMaskBoundsRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const lastContourComputeRef = useRef<number>(0);
  const liveAiMaskContoursRef = useRef<Float32Array[]>([]);
  const [aiMaskContours, setAiMaskContours] = useState<Float32Array[]>([]);
  const [aiMaskRev, setAiMaskRev] = useState(0);
  const [previewDragEnd, setPreviewDragEnd] = useState<{ x: number; y: number } | null>(null);
  const [polyCount, setPolyCount] = useState(0);

  // Spacebar temporary pan & Shift/Ctrl selection cursor modifier badges (+ / -)
  useEffect(() => {
    const updateSelMod = (e: KeyboardEvent) => {
      if (e.shiftKey) setSelModifier('add');
      else if (e.ctrlKey || e.metaKey) setSelModifier('subtract');
      else setSelModifier('none');
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpacePressed(true);
      }
      updateSelMod(e);
      if (e.key === 'Escape') {
        polyPtsRef.current = [];
        setPolyCount(0);
        onCropBoxChange(null);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      updateSelMod(e);
    };
    const onBlur = () => {
      setSpacePressed(false);
      setSelModifier('none');
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', onBlur);
    };
  }, [onCropBoxChange]);

  // Precompute marching ants edges whenever selection changes
  const marchingEdges = useMemo(() => {
    if (!doc.selection) return null;
    return computeMarchingAntsEdges(doc.selection);
  }, [doc.selection]);

  // Rebuild offscreen opaque white Inpaint Mask canvas + contours whenever doc.aiMask reference changes (Undo/Redo/Clear/Commit)
  useEffect(() => {
    const am = doc.aiMask;
    const w = doc.width;
    const h = doc.height;
    liveAiMaskRef.current = am;
    if (!am || am.length !== w * h) {
      aiMaskCanvasRef.current = null;
      aiMaskBoundsRef.current = null;
      liveAiMaskContoursRef.current = [];
      setAiMaskContours([]);
      setAiMaskRev((v) => v + 1);
      return;
    }

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (am[row + x] > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      aiMaskCanvasRef.current = null;
      aiMaskBoundsRef.current = null;
      liveAiMaskContoursRef.current = [];
      setAiMaskContours([]);
      setAiMaskRev((v) => v + 1);
      return;
    }

    const bounds = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    aiMaskBoundsRef.current = bounds;

    let mc = aiMaskCanvasRef.current;
    if (!mc) {
      mc = document.createElement('canvas');
      aiMaskCanvasRef.current = mc;
    }
    if (mc.width !== w || mc.height !== h) {
      mc.width = w;
      mc.height = h;
    }
    const fctx = mc.getContext('2d')!;
    fctx.clearRect(0, 0, w, h);
    const bw = bounds.w;
    const bh = bounds.h;
    const maskImg = fctx.createImageData(bw, bh);
    const md = maskImg.data;
    // Store pure OPAQUE white (alpha = 255) on offscreen buffer; translucent 0.745 opacity is applied once in drawOverlay so strokes NEVER leave crescent tracers!
    for (let y = 0; y < bh; y++) {
      const srcRow = (minY + y) * w + minX;
      const dstRow = y * bw;
      for (let x = 0; x < bw; x++) {
        const v = am[srcRow + x];
        if (v > 0) {
          const idx = (dstRow + x) * 4;
          md[idx] = 255;
          md[idx + 1] = 255;
          md[idx + 2] = 255;
          md[idx + 3] = v;
        }
      }
    }
    fctx.putImageData(maskImg, minX, minY);
    const rebuiltContours = traceMaskContours(am, w, h, bounds);
    liveAiMaskContoursRef.current = rebuiltContours;
    setAiMaskContours(rebuiltContours);
    setAiMaskRev((v) => v + 1);
  }, [doc.aiMask, doc.width, doc.height]);

  // Sync the affected bounding box of workingMask directly onto aiMaskCanvasRef so per-stroke opacities render accurately
  const stampLiveMaskCanvasSegment = useCallback(
    (x0: number, y0: number, x1: number, y1: number, brushSize: number, erase: boolean) => {
      const w = doc.width;
      const h = doc.height;
      const mask = liveAiMaskRef.current;
      if (!mask || mask.length !== w * h) return;

      let mc = aiMaskCanvasRef.current;
      if (!mc) {
        if (erase) return;
        mc = document.createElement('canvas');
        mc.width = w;
        mc.height = h;
        aiMaskCanvasRef.current = mc;
      } else if (mc.width !== w || mc.height !== h) {
        mc.width = w;
        mc.height = h;
      }
      const mctx = mc.getContext('2d')!;
      const r = Math.max(2, brushSize / 2);

      // Update only the dirty bounding box around the stroke segment from workingMask
      const pad = Math.ceil(r) + 2;
      const segMinX = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
      const segMinY = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
      const segMaxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + pad));
      const segMaxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + pad));
      const bw = segMaxX - segMinX + 1;
      const bh = segMaxY - segMinY + 1;
      if (bw > 0 && bh > 0) {
        const img = mctx.createImageData(bw, bh);
        const md = img.data;
        for (let y = 0; y < bh; y++) {
          const srcRow = (segMinY + y) * w + segMinX;
          const dstRow = y * bw;
          for (let x = 0; x < bw; x++) {
            const v = mask[srcRow + x];
            if (v > 0) {
              const idx = (dstRow + x) * 4;
              md[idx] = 255;
              md[idx + 1] = 255;
              md[idx + 2] = 255;
              md[idx + 3] = v;
            }
          }
        }
        mctx.putImageData(img, segMinX, segMinY);
      }

      // Expand tracked mask bounding box for live purple contour updates while dragging
      const prevB = aiMaskBoundsRef.current;
      if (!prevB) {
        if (!erase) {
          aiMaskBoundsRef.current = {
            x: segMinX,
            y: segMinY,
            w: Math.max(1, bw),
            h: Math.max(1, bh),
          };
        }
      } else {
        const nx0 = Math.min(prevB.x, segMinX);
        const ny0 = Math.min(prevB.y, segMinY);
        const nx1 = Math.max(prevB.x + prevB.w - 1, segMaxX);
        const ny1 = Math.max(prevB.y + prevB.h - 1, segMaxY);
        aiMaskBoundsRef.current = { x: nx0, y: ny0, w: nx1 - nx0 + 1, h: ny1 - ny0 + 1 };
      }
    },
    [doc.width, doc.height]
  );

    // Compute live rainbow contours immediately in ref (zero React state lag!)
    const updateLiveRainbowContours = useCallback(
    (force = false) => {
      const now = performance.now();
      if (!force && now - lastContourComputeRef.current < 16) return;
      lastContourComputeRef.current = now;
      const mask = liveAiMaskRef.current;
      const bounds = aiMaskBoundsRef.current;
      if (!mask || !bounds || mask.length !== doc.width * doc.height) {
        liveAiMaskContoursRef.current = [];
        setAiMaskContours([]);
        return;
      }
      const nextContours = traceMaskContours(mask, doc.width, doc.height, bounds);
      liveAiMaskContoursRef.current = nextContours;
      if (force || nextContours.length === 0) {
        setAiMaskContours(nextContours);
      }
    },
    [doc.width, doc.height]
  );

  // Feature toggle — Object Outlines UI/overlay disabled while keeping code intact
  const OBJECT_OUTLINES_ENABLED = false;

  // Determine which detected object segment (if any) is currently hovered by the mouse cursor
  const hoveredSegment = useMemo(() => {
    if (!OBJECT_OUTLINES_ENABLED || !objectOverlayEnabled || !cursorDocPos || !doc.detectedObjects?.length) return null;
    const ix = Math.floor(cursorDocPos.x);
    const iy = Math.floor(cursorDocPos.y);
    if (ix < 0 || iy < 0 || ix >= doc.width || iy >= doc.height) return null;
    const idx = iy * doc.width + ix;
    // Segments are sorted smallest-area first so foreground objects win over background regions
    for (const seg of doc.detectedObjects) {
      if (
        ix >= seg.bounds.x &&
        ix < seg.bounds.x + seg.bounds.w &&
        iy >= seg.bounds.y &&
        iy < seg.bounds.y + seg.bounds.h &&
        seg.mask[idx] >= 128
      ) {
        return seg;
      }
    }
    return null;
  }, [objectOverlayEnabled, cursorDocPos, doc.detectedObjects, doc.width, doc.height]);

  // Composite document onto display canvas whenever doc or renderVersion changes
  const redrawComposite = useCallback(() => {
    const display = displayCanvasRef.current;
    if (!display) return;
    if (display.width !== doc.width || display.height !== doc.height) {
      display.width = doc.width;
      display.height = doc.height;
    }
    compositeDocument(doc, display);
    liveCompositeRef.current = display;
  }, [doc]);

  useEffect(() => {
    redrawComposite();
  }, [redrawComposite, renderVersion]);

  // Reset warp deformation field whenever switching away from warp tool, changing layer/doc, or jumping history (Undo/Redo)
  const lastHistoryIndexRef = useRef(doc.historyIndex);
  useEffect(() => {
    const prevIdx = lastHistoryIndexRef.current;
    lastHistoryIndexRef.current = doc.historyIndex;
    if (activeTool !== 'warp' && warpFieldRef.current) {
      warpFieldRef.current = null;
      onWarpSessionChange?.(false);
    } else if (doc.historyIndex !== prevIdx && !isDrawingRef.current && warpFieldRef.current) {
      if (justCommittedWarpRef.current) {
        justCommittedWarpRef.current = false;
      } else {
        // Any Undo / Redo / History jump invalidates the cached warp deformation field
        warpFieldRef.current = null;
        onWarpSessionChange?.(false);
      }
    }
  }, [activeTool, doc.id, doc.activeLayerId, doc.width, doc.height, doc.historyIndex, doc.history, onWarpSessionChange]);

  // Handle Apply / Cancel commands from Warp Tool Options bar
  useEffect(() => {
    if (!warpCommand || warpCommand.seq === lastWarpSeqRef.current) return;
    lastWarpSeqRef.current = warpCommand.seq;
    const field = warpFieldRef.current;
    if (!field) return;

    if (warpCommand.kind === 'cancel') {
      const layer = doc.layers.find((l) => l.id === field.layerId);
      if (layer && layer.canvas.width === field.width && layer.canvas.height === field.height) {
        const ctx = layer.canvas.getContext('2d')!;
        const img = new ImageData(new Uint8ClampedArray(field.baseData), field.width, field.height);
        ctx.putImageData(img, 0, 0);
        redrawComposite();
        onCommitCanvasEdit('Cancel Warp Session');
      }
    }
    warpFieldRef.current = null;
    onWarpSessionChange?.(false);
  }, [warpCommand, doc.layers, redrawComposite, onCommitCanvasEdit, onWarpSessionChange]);

  // Draw overlay (Grid, Marching Ants, AI Mask + Oscillating Rainbow Glow, Object Outlines & Tags, Rubber-band Shapes/Selections, Crop Box, Clone Crosshair, Brush Ring)
  const drawOverlay = useCallback(
    (antsPhase: number, timeSec = 0) => {
      const ov = overlayCanvasRef.current;
      if (!ov) return;
      if (ov.width !== doc.width || ov.height !== doc.height) {
        ov.width = doc.width;
        ov.height = doc.height;
      }
      const ctx = ov.getContext('2d')!;
      ctx.clearRect(0, 0, ov.width, ov.height);

      // 1. Pixel Grid
      if (showGrid && gridSize >= 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 140, 255, 0.28)';
        ctx.lineWidth = Math.max(0.5, 1 / doc.zoom);
        ctx.beginPath();
        for (let x = gridSize; x < doc.width; x += gridSize) {
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, doc.height);
        }
        for (let y = gridSize; y < doc.height; y += gridSize) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(doc.width, y + 0.5);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 2. SwarmUI Inpaint Mask Overlay (capped at 90% viewed opacity so underlying image is always visible + purple titlebar-gradient outline)
      const maskLayer = doc.layers.find((l) => l.name === 'Mask');
      const isMaskLayerVisible = maskLayer ? maskLayer.visible : true;
      const maskLayerOpacity = maskLayer ? Math.min(0.9, Math.max(0, maskLayer.opacity)) : 0.9;
      if (aiMaskCanvasRef.current && isMaskLayerVisible) {
        ctx.save();
        ctx.globalAlpha = maskLayerOpacity;
        ctx.drawImage(aiMaskCanvasRef.current, 0, 0);
        ctx.restore();

        const activeContours = liveAiMaskContoursRef.current;
        if (activeContours.length > 0) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const baseLw = Math.max(0.8, 2.2 / doc.zoom);
          const zoomClamp = Math.max(0.35, Math.min(2, doc.zoom));
          // Smooth 0..1 breathing wave for a clear glowing pulse
          const wave = 0.5 + 0.5 * Math.sin(timeSec * 3.2);
          const gradShift = Math.sin(timeSec * 1.4) * 0.5 + 0.5;

          const cStart = aiProviderConfig?.gradStart || '#4b1a8a';
          const cMid = aiProviderConfig?.gradMid || '#7a28cb';
          const cEnd = aiProviderConfig?.gradEnd || '#9d5df0';
          const cGlow = aiProviderConfig?.glowColor || '#b77dff';
          const cCore = aiProviderConfig?.coreColor || '#e2c4ff';

          const grad = ctx.createLinearGradient(
            0,
            0,
            doc.width * (0.6 + gradShift * 0.4),
            doc.height * (0.4 + (1 - gradShift) * 0.6)
          );
          grad.addColorStop(0, cStart);
          grad.addColorStop(0.5, cMid);
          grad.addColorStop(1, cEnd);

          for (const poly of activeContours) {
            const n = poly.length >> 1;
            if (n < 3) continue;
            // Smooth closed quadratic Bezier path through midpoints so pixel-grid stair-stepping disappears
            const lastX = poly[(n - 1) * 2];
            const lastY = poly[(n - 1) * 2 + 1];
            ctx.beginPath();
            ctx.moveTo((lastX + poly[0]) * 0.5, (lastY + poly[1]) * 0.5);
            for (let i = 0; i < n; i++) {
              const cx = poly[i * 2];
              const cy = poly[i * 2 + 1];
              const next = (i + 1) % n;
              const nx = poly[next * 2];
              const ny = poly[next * 2 + 1];
              ctx.quadraticCurveTo(cx, cy, (cx + nx) * 0.5, (cy + ny) * 0.5);
            }
            ctx.closePath();

            // Wide pulsing outer bloom matching active AI provider theme
            ctx.globalAlpha = 0.35 + 0.65 * wave;
            ctx.shadowColor = cGlow;
            ctx.shadowBlur = (4 + 20 * wave) / zoomClamp;
            ctx.strokeStyle = grad;
            ctx.lineWidth = baseLw * (1.1 + 0.85 * wave);
            ctx.stroke();

            // Solid gradient body
            ctx.globalAlpha = 0.85 + 0.15 * wave;
            ctx.shadowColor = cEnd;
            ctx.shadowBlur = (3 + 10 * wave) / zoomClamp;
            ctx.strokeStyle = grad;
            ctx.lineWidth = baseLw * (1.05 + 0.25 * wave);
            ctx.stroke();

            // Glowing bright inner core pulsing in brightness
            ctx.globalAlpha = 0.45 + 0.55 * wave;
            ctx.shadowColor = cCore;
            ctx.shadowBlur = (2 + 8 * wave) / zoomClamp;
            ctx.strokeStyle = cCore;
            ctx.lineWidth = baseLw * (0.35 + 0.25 * wave);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 2b. Detected Object Contours & Labels (disabled in UI; underlying code preserved for future use)
      if (OBJECT_OUTLINES_ENABLED && objectOverlayEnabled && doc.detectedObjects && doc.detectedObjects.length > 0) {
        const segmentsToDraw = objectTagsAlwaysOn
          ? doc.detectedObjects
          : hoveredSegment
            ? [hoveredSegment]
            : [];

        if (segmentsToDraw.length > 0) {
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          const fontPx = Math.max(9, Math.round(11.5 / doc.zoom));
          ctx.font = `bold ${fontPx}px Tahoma, sans-serif`;
          ctx.textBaseline = 'middle';

          for (const seg of segmentsToDraw) {
            const isHovered = hoveredSegment?.id === seg.id;
            const strokeW = (isHovered ? 2.6 : 1.75) / doc.zoom;

            // Trace object outline with dark contrast backing + glowing accent line
            for (const poly of seg.contours) {
              const n = poly.length >> 1;
              if (n < 3) continue;
              ctx.beginPath();
              ctx.moveTo(poly[0], poly[1]);
              for (let i = 1; i < n; i++) {
                ctx.lineTo(poly[i * 2], poly[i * 2 + 1]);
              }
              ctx.closePath();

              if (isHovered) {
                ctx.fillStyle = `${seg.color}26`;
                ctx.fill();
              }

              ctx.shadowBlur = 0;
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
              ctx.lineWidth = strokeW * 1.9;
              ctx.stroke();

              ctx.shadowColor = seg.color;
              ctx.shadowBlur = (isHovered ? 8 : 4) / Math.max(0.4, doc.zoom);
              ctx.strokeStyle = seg.color;
              ctx.lineWidth = strokeW;
              ctx.stroke();
            }

            // Draw crisp floating label pill for the detected object
            const pct = Math.round(seg.score * 100);
            const tagText = seg.score < 0.999 ? `${seg.label} ${pct}%` : seg.label;
            const padX = 5 / doc.zoom;
            const padY = 3 / doc.zoom;
            const textW = ctx.measureText(tagText).width;
            const boxW = textW + padX * 2;
            const boxH = fontPx + padY * 2;
            const bx = Math.max(2 / doc.zoom, Math.min(doc.width - boxW - 2 / doc.zoom, seg.labelAnchor.x - boxW / 2));
            const by = Math.max(2 / doc.zoom, Math.min(doc.height - boxH - 2 / doc.zoom, seg.labelAnchor.y - boxH / 2));

            ctx.shadowColor = 'rgba(0,0,0,0.65)';
            ctx.shadowBlur = 4 / Math.max(0.4, doc.zoom);
            ctx.fillStyle = isHovered ? 'rgba(18, 12, 32, 0.94)' : 'rgba(15, 16, 22, 0.84)';
            ctx.fillRect(bx, by, boxW, boxH);

            ctx.shadowBlur = 0;
            ctx.strokeStyle = seg.color;
            ctx.lineWidth = (isHovered ? 1.8 : 1.2) / doc.zoom;
            ctx.strokeRect(bx, by, boxW, boxH);

            ctx.fillStyle = '#ffffff';
            ctx.fillText(tagText, bx + padX, by + boxH / 2);
          }
          ctx.restore();
        }
      }

      // 3. Marching Ants Selection Edges
      if (marchingEdges && marchingEdges.length > 0) {
        const step = Math.max(1, Math.round(1 / Math.max(0.25, doc.zoom)));
        const pxSize = Math.max(1, 1 / doc.zoom);
        for (let i = 0; i < marchingEdges.length; i += 2) {
          const x = marchingEdges[i];
          const y = marchingEdges[i + 1];
          const on = ((x + y + antsPhase) & 7) < 4;
          ctx.fillStyle = on ? '#ffffff' : '#000000';
          ctx.fillRect(x, y, Math.max(pxSize, step), Math.max(pxSize, step));
        }
      }

      // 4. Live drag previews (Rect/Ellipse/Lasso/Poly, Shape, Gradient)
      if (isDrawingRef.current && previewDragEnd) {
        const s = startPtRef.current;
        const e = previewDragEnd;
        ctx.save();
        if (dragModeRef.current === 'select') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1, 1.5 / doc.zoom);
          ctx.setLineDash([4 / doc.zoom, 4 / doc.zoom]);
          if (activeTool === 'select-rect') {
            ctx.strokeRect(Math.min(s.x, e.x), Math.min(s.y, e.y), Math.abs(e.x - s.x), Math.abs(e.y - s.y));
            ctx.strokeStyle = '#000000';
            ctx.lineDashOffset = 4 / doc.zoom;
            ctx.strokeRect(Math.min(s.x, e.x), Math.min(s.y, e.y), Math.abs(e.x - s.x), Math.abs(e.y - s.y));
          } else if (activeTool === 'select-ellipse') {
            ctx.beginPath();
            ctx.ellipse((s.x + e.x) / 2, (s.y + e.y) / 2, Math.abs(e.x - s.x) / 2, Math.abs(e.y - s.y) / 2, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (activeTool === 'select-lasso' && lassoPtsRef.current.length > 1) {
            ctx.beginPath();
            ctx.moveTo(lassoPtsRef.current[0].x, lassoPtsRef.current[0].y);
            for (const pt of lassoPtsRef.current) ctx.lineTo(pt.x, pt.y);
            ctx.stroke();
          }
        } else if (dragModeRef.current === 'shape') {
          drawPresetShape(ctx, s.x, s.y, e.x, e.y, materials, settings);
        } else if (dragModeRef.current === 'scratch') {
          // Authentic PSP 8 red 3-strip Scratch Remover selection box (Square or Beveled)
          const dx = e.x - s.x;
          const dy = e.y - s.y;
          const len = Math.hypot(dx, dy);
          if (len > 2) {
            const tx = dx / len;
            const ty = dy / len;
            const nx = -ty;
            const ny = tx;
            const innerHalf = Math.max(2, settings.scratchWidth / 2);
            const outerHalf = innerHalf * 2;
            const bevel = settings.scratchBoxStyle === 'beveled' ? Math.min(len * 0.25, innerHalf * 1.4) : 0;

            const traceStripPoly = (half: number, bevelAmt: number) => {
              ctx.beginPath();
              if (bevelAmt > 1) {
                ctx.moveTo(s.x, s.y);
                ctx.lineTo(s.x + tx * bevelAmt - nx * half, s.y + ty * bevelAmt - ny * half);
                ctx.lineTo(e.x - tx * bevelAmt - nx * half, e.y - ty * bevelAmt - ny * half);
                ctx.lineTo(e.x, e.y);
                ctx.lineTo(e.x - tx * bevelAmt + nx * half, e.y - ty * bevelAmt + ny * half);
                ctx.lineTo(s.x + tx * bevelAmt + nx * half, s.y + ty * bevelAmt + ny * half);
                ctx.closePath();
              } else {
                ctx.moveTo(s.x - nx * half, s.y - ny * half);
                ctx.lineTo(e.x - nx * half, e.y - ny * half);
                ctx.lineTo(e.x + nx * half, e.y + ny * half);
                ctx.lineTo(s.x + nx * half, s.y + ny * half);
                ctx.closePath();
              }
            };

            // Subtle white halo for visibility on dark photos + classic PSP 8 red outline
            const lw = Math.max(1, 1.25 / doc.zoom);
            ctx.strokeStyle = 'rgba(255,255,255,0.65)';
            ctx.lineWidth = lw * 2.2;
            traceStripPoly(outerHalf, bevel);
            ctx.stroke();
            traceStripPoly(innerHalf, bevel);
            ctx.stroke();

            ctx.strokeStyle = '#d41c1c';
            ctx.lineWidth = lw;
            traceStripPoly(outerHalf, bevel);
            ctx.stroke();
            traceStripPoly(innerHalf, bevel);
            ctx.stroke();
          }
        } else if (dragModeRef.current === 'gradient') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.5, 2 / doc.zoom);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(e.x, e.y);
          ctx.stroke();
          ctx.fillStyle = materials.foreground.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 4 / doc.zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = materials.background.color;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 4 / doc.zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Polygonal Lasso points in progress
      if (activeTool === 'select-poly' && polyPtsRef.current.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#00ffff';
        ctx.lineWidth = Math.max(1, 1.5 / doc.zoom);
        ctx.setLineDash([4 / doc.zoom, 3 / doc.zoom]);
        ctx.beginPath();
        ctx.moveTo(polyPtsRef.current[0].x, polyPtsRef.current[0].y);
        for (let i = 1; i < polyPtsRef.current.length; i++) {
          ctx.lineTo(polyPtsRef.current[i].x, polyPtsRef.current[i].y);
        }
        if (cursorDocPos) ctx.lineTo(cursorDocPos.x, cursorDocPos.y);
        ctx.stroke();
        ctx.fillStyle = '#ffff00';
        for (const p of polyPtsRef.current) {
          ctx.fillRect(p.x - 2.5 / doc.zoom, p.y - 2.5 / doc.zoom, 5 / doc.zoom, 5 / doc.zoom);
        }
        ctx.restore();
      }

      // 5. Interactive Crop Box with Rule-of-Thirds Overlay
      if (activeTool === 'crop' && cropBox && cropBox.w > 1 && cropBox.h > 1) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
        ctx.fillRect(0, 0, doc.width, cropBox.y);
        ctx.fillRect(0, cropBox.y + cropBox.h, doc.width, doc.height - (cropBox.y + cropBox.h));
        ctx.fillRect(0, cropBox.y, cropBox.x, cropBox.h);
        ctx.fillRect(cropBox.x + cropBox.w, cropBox.y, doc.width - (cropBox.x + cropBox.w), cropBox.h);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, 1.5 / doc.zoom);
        ctx.strokeRect(cropBox.x, cropBox.y, cropBox.w, cropBox.h);

        // Rule of thirds
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = Math.max(0.7, 1 / doc.zoom);
        ctx.beginPath();
        ctx.moveTo(cropBox.x + cropBox.w / 3, cropBox.y);
        ctx.lineTo(cropBox.x + cropBox.w / 3, cropBox.y + cropBox.h);
        ctx.moveTo(cropBox.x + (cropBox.w * 2) / 3, cropBox.y);
        ctx.lineTo(cropBox.x + (cropBox.w * 2) / 3, cropBox.y + cropBox.h);
        ctx.moveTo(cropBox.x, cropBox.y + cropBox.h / 3);
        ctx.lineTo(cropBox.x + cropBox.w, cropBox.y + cropBox.h / 3);
        ctx.moveTo(cropBox.x, cropBox.y + (cropBox.h * 2) / 3);
        ctx.lineTo(cropBox.x + cropBox.w, cropBox.y + (cropBox.h * 2) / 3);
        ctx.stroke();

        // 8 Interactive Crop Resize Handles (4 corners + 4 edge midpoints)
        const hs = Math.max(5, 8 / doc.zoom);
        const halfH = hs / 2;
        const cx = cropBox.x + cropBox.w / 2;
        const cy = cropBox.y + cropBox.h / 2;
        const handles = [
          [cropBox.x, cropBox.y],
          [cx, cropBox.y],
          [cropBox.x + cropBox.w, cropBox.y],
          [cropBox.x + cropBox.w, cy],
          [cropBox.x + cropBox.w, cropBox.y + cropBox.h],
          [cx, cropBox.y + cropBox.h],
          [cropBox.x, cropBox.y + cropBox.h],
          [cropBox.x, cy],
        ];
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(1, 1.2 / doc.zoom);
        for (const [hx, hy] of handles) {
          ctx.fillRect(hx - halfH, hy - halfH, hs, hs);
          ctx.strokeRect(hx - halfH, hy - halfH, hs, hs);
        }
        ctx.restore();
      }

      // 6. Pick Tool Active Layer Bounds Outline
      if (activeTool === 'pick') {
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (layer) {
          ctx.save();
          ctx.strokeStyle = '#00aaff';
          ctx.lineWidth = Math.max(1, 1.2 / doc.zoom);
          ctx.setLineDash([5 / doc.zoom, 3 / doc.zoom]);
          ctx.strokeRect(layer.x, layer.y, layer.canvas.width, layer.canvas.height);
          ctx.restore();
        }
      }

      // 7. Clone Source Crosshair (moves in real time with the brush once locked/used!)
      if (activeTool === 'clone' && doc.cloneSource) {
        const livePos =
          cloneDocOffsetRef.current && cursorDocPos
            ? { x: cursorDocPos.x + cloneDocOffsetRef.current.dx, y: cursorDocPos.y + cloneDocOffsetRef.current.dy }
            : doc.cloneSource;
        const { x, y } = livePos;
        const r = 7 / doc.zoom;
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.5 / doc.zoom;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.moveTo(x - r * 1.5, y);
        ctx.lineTo(x + r * 1.5, y);
        ctx.moveTo(x, y - r * 1.5);
        ctx.lineTo(x, y + r * 1.5);
        ctx.stroke();
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = 1.2 / doc.zoom;
        ctx.stroke();
        ctx.restore();
      }

      // 8. Live Brush / AI Mask Size Cursor Ring (uses liveCursorDocPosRef so ring stays locked to pointer with 0 frame lag)
      const liveCursor = liveCursorDocPosRef.current || cursorDocPos;
      const showRing =
        liveCursor &&
        !spacePressed &&
        [
          'brush',
          'airbrush',
          'pencil',
          'color-replacer',
          'clone',
          'eraser',
          'bg-eraser',
          'lighten-darken',
          'dodge-burn',
          'soften-sharpen',
          'smudge',
          'saturation',
          'red-eye',
          'warp',
          'ai-mask',
        ].includes(activeTool);

      if (showRing && liveCursor) {
        const rad = Math.max(
          1,
          (activeTool === 'ai-mask'
            ? settings.aiMaskSize
            : activeTool === 'warp'
              ? settings.warpSize
              : settings.brushSize) / 2
        );
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(1, 1.6 / doc.zoom);
        ctx.beginPath();
        ctx.arc(liveCursor.x, liveCursor.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.7, 1.0 / doc.zoom);
        ctx.setLineDash([3 / doc.zoom, 3 / doc.zoom]);
        ctx.stroke();
        ctx.restore();
      }
    },
    [
      doc.width,
      doc.height,
      doc.zoom,
      aiMaskRev,
      aiMaskContours,
      doc.detectedObjects,
      objectOverlayEnabled,
      objectTagsAlwaysOn,
      hoveredSegment,
      doc.layers,
      doc.activeLayerId,
      doc.cloneSource,
      renderVersion,
      showGrid,
      gridSize,
      marchingEdges,
      previewDragEnd,
      activeTool,
      materials,
      settings,
      cropBox,
      cursorDocPos,
      spacePressed,
      polyCount,
    ]
  );

  // Smooth animation loop when rainbow Inpaint Mask or Marching Ants selection is active
  const hasAnimatedOverlay = Boolean(
    (marchingEdges && marchingEdges.length > 0) || aiMaskContours.length > 0
  );
  useEffect(() => {
    if (!hasAnimatedOverlay) {
      drawOverlay(0, performance.now() / 1000);
      return;
    }
    let phase = 0;
    let raf = 0;
    let lastAnts = 0;
    let lastFrame = 0;
    const tick = (ts: number) => {
      if (ts - lastAnts > 110) {
        phase = (phase + 1) & 7;
        lastAnts = ts;
      }
      if (ts - lastFrame >= 32) {
        drawOverlay(phase, ts / 1000);
        lastFrame = ts;
      }
      raf = requestAnimationFrame(tick);
    };
    drawOverlay(0, performance.now() / 1000);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [drawOverlay, hasAnimatedOverlay]);

  // Draw crisp PSP 8 Pixel Rulers
  useEffect(() => {
    if (!showRulers) return;
    const drawRulers = () => {
      const container = containerRef.current;
      const hCan = hRulerRef.current;
      const vCan = vRulerRef.current;
      const disp = displayCanvasRef.current;
      if (!container || !hCan || !vCan || !disp) return;

      const cRect = container.getBoundingClientRect();
      const dRect = disp.getBoundingClientRect();
      const rulerTick = getComputedStyle(document.documentElement).getPropertyValue('--ruler-tick').trim() || '#333';
      const rulerBg = getComputedStyle(document.documentElement).getPropertyValue('--ruler-bg').trim() || '#f0eee6';

      const w = Math.max(10, Math.floor(cRect.width - 18));
      const h = Math.max(10, Math.floor(cRect.height - 18));
      hCan.width = w;
      hCan.height = 18;
      vCan.width = 18;
      vCan.height = h;

      const hctx = hCan.getContext('2d')!;
      hctx.fillStyle = rulerBg;
      hctx.fillRect(0, 0, w, 18);
      hctx.strokeStyle = rulerTick;
      hctx.fillStyle = rulerTick;
      hctx.font = '9px Tahoma, sans-serif';

      const originX = dRect.left - (cRect.left + 18);
      const originY = dRect.top - (cRect.top + 18);
      const majorStep = doc.zoom >= 2 ? 25 : doc.zoom >= 0.7 ? 50 : 100;
      const minorStep = majorStep / 5;

      const startDocX = Math.floor(-originX / doc.zoom / minorStep) * minorStep;
      const endDocX = Math.ceil((w - originX) / doc.zoom);
      for (let dx = startDocX; dx <= endDocX; dx += minorStep) {
        const sx = Math.round(originX + dx * doc.zoom) + 0.5;
        if (sx < 0 || sx > w) continue;
        const isMajor = dx % majorStep === 0;
        hctx.beginPath();
        hctx.moveTo(sx, isMajor ? 2 : 11);
        hctx.lineTo(sx, 18);
        hctx.stroke();
        if (isMajor) {
          hctx.fillText(String(dx), sx + 2, 10);
        }
      }
      if (cursorDocPos) {
        const cx = Math.round(originX + cursorDocPos.x * doc.zoom) + 0.5;
        hctx.strokeStyle = '#e02020';
        hctx.beginPath();
        hctx.moveTo(cx, 0);
        hctx.lineTo(cx, 18);
        hctx.stroke();
      }

      const vctx = vCan.getContext('2d')!;
      vctx.fillStyle = rulerBg;
      vctx.fillRect(0, 0, 18, h);
      vctx.strokeStyle = rulerTick;
      vctx.fillStyle = rulerTick;
      vctx.font = '9px Tahoma, sans-serif';

      const startDocY = Math.floor(-originY / doc.zoom / minorStep) * minorStep;
      const endDocY = Math.ceil((h - originY) / doc.zoom);
      for (let dy = startDocY; dy <= endDocY; dy += minorStep) {
        const sy = Math.round(originY + dy * doc.zoom) + 0.5;
        if (sy < 0 || sy > h) continue;
        const isMajor = dy % majorStep === 0;
        vctx.beginPath();
        vctx.moveTo(isMajor ? 2 : 11, sy);
        vctx.lineTo(18, sy);
        vctx.stroke();
        if (isMajor) {
          vctx.save();
          vctx.translate(10, sy + 2);
          vctx.rotate(-Math.PI / 2);
          vctx.fillText(String(dy), 0, 0);
          vctx.restore();
        }
      }
      if (cursorDocPos) {
        const cy = Math.round(originY + cursorDocPos.y * doc.zoom) + 0.5;
        vctx.strokeStyle = '#e02020';
        vctx.beginPath();
        vctx.moveTo(0, cy);
        vctx.lineTo(18, cy);
        vctx.stroke();
      }
    };

    drawRulers();
    const ro = new ResizeObserver(drawRulers);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [showRulers, doc.zoom, doc.panX, doc.panY, doc.width, doc.height, cursorDocPos]);

  const clientToDocCoords = (clientX: number, clientY: number) => {
    const disp = displayCanvasRef.current;
    if (!disp) return { x: 0, y: 0 };
    const rect = disp.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * doc.width;
    const y = ((clientY - rect.top) / rect.height) * doc.height;
    return { x, y };
  };

  const getActiveLayerAndTarget = () => {
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId) || doc.layers[doc.layers.length - 1];
    if (!layer) return null;
    const targetCanvas = layer.editingMask && layer.mask ? layer.mask : layer.canvas;
    return { layer, targetCanvas };
  };

  const handleWheel = (e: React.WheelEvent) => {
    const rawDelta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    if (rawDelta === 0) return;
    e.preventDefault();
    const dir = rawDelta < 0 ? 1 : -1;

    // Shift + Mouse Wheel = change brush / active tool size
    if (e.shiftKey && onUpdateToolSettings) {
      if (activeTool === 'ai-mask') {
        const step = settings.aiMaskSize >= 120 ? 12 : settings.aiMaskSize >= 40 ? 6 : 2;
        onUpdateToolSettings({ aiMaskSize: Math.max(4, Math.min(512, settings.aiMaskSize + dir * step)) });
      } else if (activeTool === 'warp') {
        const step = settings.warpSize >= 120 ? 16 : settings.warpSize >= 60 ? 10 : 4;
        onUpdateToolSettings({ warpSize: Math.max(4, Math.min(512, settings.warpSize + dir * step)) });
      } else if (activeTool === 'scratch-remover') {
        const step = settings.scratchWidth >= 120 ? 12 : settings.scratchWidth >= 40 ? 6 : 2;
        onUpdateToolSettings({ scratchWidth: Math.max(4, Math.min(512, settings.scratchWidth + dir * step)) });
      } else {
        const step = settings.brushSize >= 120 ? 12 : settings.brushSize >= 40 ? 6 : settings.brushSize >= 15 ? 3 : 1;
        onUpdateToolSettings({ brushSize: Math.max(1, Math.min(512, settings.brushSize + dir * step)) });
      }
      return;
    }

    // Ctrl + Mouse Wheel = change opacity
    if (e.ctrlKey && onUpdateToolSettings) {
      if (activeTool === 'ai-mask') {
        onUpdateToolSettings({ aiMaskOpacity: Math.max(10, Math.min(100, (settings.aiMaskOpacity ?? 75) + dir * 5)) });
      } else if (activeTool === 'fill' || activeTool === 'gradient') {
        onUpdateToolSettings({ fillOpacity: Math.max(1, Math.min(100, settings.fillOpacity + dir * 5)) });
      } else {
        onUpdateToolSettings({ brushOpacity: Math.max(1, Math.min(100, settings.brushOpacity + dir * 5)) });
      }
      return;
    }

    // Alt + Mouse Wheel = change hardness
    if (e.altKey && onUpdateToolSettings) {
      if (activeTool === 'warp') {
        onUpdateToolSettings({ warpHardness: Math.max(0, Math.min(100, settings.warpHardness + dir * 5)) });
      } else {
        onUpdateToolSettings({ brushHardness: Math.max(0, Math.min(100, settings.brushHardness + dir * 5)) });
      }
      return;
    }

    const wellRect = e.currentTarget.getBoundingClientRect();
    const wellCenterX = wellRect.left + wellRect.width / 2;
    const wellCenterY = wellRect.top + wellRect.height / 2;
    const dx = e.clientX - wellCenterX;
    const dy = e.clientY - wellCenterY;

    const factor = rawDelta < 0 ? 1.15 : 1 / 1.15;
    onUpdateDocLive((d) => {
      const oldZoom = d.zoom;
      const newZoom = Math.max(0.1, Math.min(16, Number((oldZoom * factor).toFixed(3))));
      if (newZoom === oldZoom) return;
      const ratio = newZoom / oldZoom;
      // Anchor zoom smoothly at the mouse cursor position over the image!
      d.panX = Math.round(dx - (dx - d.panX) * ratio);
      d.panY = Math.round(dy - (dy - d.panY) * ratio);
      d.zoom = newZoom;
    }, false);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    // Blur any previously focused input/dropdown so Ctrl+Z / Ctrl+Y always target the canvas
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = clientToDocCoords(e.clientX, e.clientY);
    const isRight = e.button === 2;
    const isMiddle = e.button === 1;
    useBgBtnRef.current = isRight;

    // Middle mouse or Spacebar or Pan tool
    if (isMiddle || spacePressed || activeTool === 'pan') {
      dragModeRef.current = 'pan';
      isDrawingRef.current = true;
      panStartRef.current = { clientX: e.clientX, clientY: e.clientY, panX: doc.panX, panY: doc.panY };
      return;
    }

    // Zoom tool
    if (activeTool === 'zoom') {
      onUpdateDocLive((d) => {
        const factor = isRight ? 1 / 1.35 : 1.35;
        d.zoom = Math.max(0.1, Math.min(16, Number((d.zoom * factor).toFixed(3))));
      }, false);
      return;
    }

    // Dropper tool
    if (activeTool === 'dropper') {
      const disp = displayCanvasRef.current;
      if (disp) {
        const px = Math.min(doc.width - 1, Math.max(0, Math.floor(pt.x)));
        const py = Math.min(doc.height - 1, Math.max(0, Math.floor(pt.y)));
        const data = disp.getContext('2d')!.getImageData(px, py, 1, 1).data;
        onSampleColor(rgbToHex(data[0], data[1], data[2]), isRight ? 'background' : 'foreground');
      }
      return;
    }

    // The Mask layer is reserved strictly for the Inpaint Mask Brush tool;
    // block all other painting/editing tools from modifying it.
    const activeLayerObj = doc.layers.find((l) => l.id === doc.activeLayerId);
    const isMaskLayerActive = activeLayerObj?.name === 'Mask';
    const isAllowedOnMaskLayer =
      activeTool === 'ai-mask' ||
      activeTool === 'select-rect' ||
      activeTool === 'select-ellipse' ||
      activeTool === 'select-lasso' ||
      activeTool === 'select-poly' ||
      activeTool === 'magic-wand' ||
      activeTool === 'crop';
    if (isMaskLayerActive && !isAllowedOnMaskLayer) {
      return;
    }

    // Clone brush right-click sets clone source (authentic PSP 8 behavior!)
    if (activeTool === 'clone' && isRight) {
      cloneDocOffsetRef.current = null;
      onUpdateDocLive((d) => {
        d.cloneSource = { x: pt.x, y: pt.y, layerId: d.activeLayerId };
      }, false);
      return;
    }

    // Text Tool
    if (activeTool === 'text' && !isRight) {
      onRequestTextInput(Math.round(pt.x), Math.round(pt.y));
      return;
    }

    // Right-click with any Selection tool clears the active selection (authentic PSP 8 behavior!)
    if (
      isRight &&
      (activeTool === 'select-rect' ||
        activeTool === 'select-ellipse' ||
        activeTool === 'select-lasso' ||
        activeTool === 'select-poly' ||
        activeTool === 'magic-wand')
    ) {
      polyPtsRef.current = [];
      setPolyCount(0);
      if (doc.selection) {
        onUpdateDocLive((d) => {
          d.selection = null;
        }, false);
      }
      return;
    }

    // Magic Wand Selection
    if (activeTool === 'magic-wand' && !isRight) {
      const target = getActiveLayerAndTarget();
      if (!target) return;
      const sampleSrc = settings.wandSampleMerged && liveCompositeRef.current ? liveCompositeRef.current : target.layer.canvas;
      const op: SelectionOp = e.shiftKey ? 'add' : e.ctrlKey ? 'subtract' : settings.selectionOp;
      const nextSel = createMagicWandSelection(
        sampleSrc,
        settings.wandSampleMerged ? pt.x : pt.x - target.layer.x,
        settings.wandSampleMerged ? pt.y : pt.y - target.layer.y,
        settings.wandTolerance,
        settings.wandContiguous,
        settings.selectionFeather,
        op,
        doc.selection
      );
      onUpdateDocLive((d) => {
        d.selection = nextSel;
      }, false);
      return;
    }

    // Point-to-Point Polygonal Lasso
    if (activeTool === 'select-poly' && !isRight) {
      if (e.detail >= 2 && polyPtsRef.current.length >= 3) {
        const op: SelectionOp = e.shiftKey ? 'add' : e.ctrlKey ? 'subtract' : settings.selectionOp;
        const nextSel = createPolygonSelection(
          doc.width,
          doc.height,
          polyPtsRef.current,
          settings.selectionFeather,
          op,
          doc.selection
        );
        polyPtsRef.current = [];
        setPolyCount(0);
        onUpdateDocLive((d) => {
          d.selection = nextSel;
        }, false);
      } else {
        polyPtsRef.current.push(pt);
        setPolyCount(polyPtsRef.current.length);
      }
      return;
    }

    // Flood Fill
    if (activeTool === 'fill') {
      const target = getActiveLayerAndTarget();
      if (!target) return;
      const sampleSrc = settings.fillSampleMerged && liveCompositeRef.current ? liveCompositeRef.current : target.targetCanvas;
      const changed = applyFloodFill(
        target.targetCanvas,
        sampleSrc,
        pt.x - target.layer.x,
        pt.y - target.layer.y,
        materials,
        settings,
        isRight,
        doc.selection,
        target.layer.x,
        target.layer.y
      );
      if (changed) {
        redrawComposite();
        onCommitCanvasEdit('Flood Fill');
      }
      return;
    }

    // Pick / Move Layer (also moves active selection marching ants together with the layer!)
    if (activeTool === 'pick') {
      if (isRight) return;
      const target = getActiveLayerAndTarget();
      if (!target) return;
      dragModeRef.current = 'pick';
      isDrawingRef.current = true;
      startPtRef.current = pt;
      layerDragStartRef.current = { x: target.layer.x, y: target.layer.y };
      selectionDragStartRef.current = doc.selection
        ? {
            mask: new Uint8Array(doc.selection.mask),
            width: doc.selection.width,
            height: doc.selection.height,
            bounds: doc.selection.bounds ? { ...doc.selection.bounds } : null,
          }
        : null;
      return;
    }

    // Crop Tool (supports dragging 8 handles, moving inside the box, or drawing a new crop box)
    if (activeTool === 'crop') {
      if (isRight) return;
      dragModeRef.current = 'crop';
      isDrawingRef.current = true;
      startPtRef.current = pt;

      if (cropBox && cropBox.w > 2 && cropBox.h > 2) {
        const hitTol = Math.max(8, 12 / doc.zoom);
        const x1 = cropBox.x;
        const y1 = cropBox.y;
        const x2 = cropBox.x + cropBox.w;
        const y2 = cropBox.y + cropBox.h;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const near = (ax: number, ay: number) => Math.abs(pt.x - ax) <= hitTol && Math.abs(pt.y - ay) <= hitTol;

        let kind: 'new' | 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se' = 'new';
        if (near(x1, y1)) kind = 'nw';
        else if (near(x2, y1)) kind = 'ne';
        else if (near(x1, y2)) kind = 'sw';
        else if (near(x2, y2)) kind = 'se';
        else if (near(mx, y1) || (Math.abs(pt.y - y1) <= hitTol && pt.x >= x1 && pt.x <= x2)) kind = 'n';
        else if (near(mx, y2) || (Math.abs(pt.y - y2) <= hitTol && pt.x >= x1 && pt.x <= x2)) kind = 's';
        else if (near(x1, my) || (Math.abs(pt.x - x1) <= hitTol && pt.y >= y1 && pt.y <= y2)) kind = 'w';
        else if (near(x2, my) || (Math.abs(pt.x - x2) <= hitTol && pt.y >= y1 && pt.y <= y2)) kind = 'e';
        else if (pt.x > x1 && pt.x < x2 && pt.y > y1 && pt.y < y2) kind = 'move';

        if (kind !== 'new') {
          cropDragActionRef.current = { kind, origBox: { ...cropBox } };
          return;
        }
      }

      const clampedStart = {
        x: Math.max(0, Math.min(doc.width, pt.x)),
        y: Math.max(0, Math.min(doc.height, pt.y)),
      };
      startPtRef.current = clampedStart;
      cropDragActionRef.current = { kind: 'new', origBox: { x: clampedStart.x, y: clampedStart.y, w: 1, h: 1 } };
      onCropBoxChange({ x: Math.round(clampedStart.x), y: Math.round(clampedStart.y), w: 1, h: 1 });
      return;
    }

    // Rect / Ellipse / Lasso selection drag
    if (['select-rect', 'select-ellipse', 'select-lasso'].includes(activeTool) && !isRight) {
      dragModeRef.current = 'select';
      isDrawingRef.current = true;
      startPtRef.current = pt;
      lassoPtsRef.current = [pt];
      setPreviewDragEnd(pt);
      return;
    }

    // Preset Shapes or Interactive Gradient
    if (activeTool === 'shape' || activeTool === 'gradient') {
      const target = getActiveLayerAndTarget();
      if (!target) return;
      strokeBeforeRef.current = target.targetCanvas
        .getContext('2d')!
        .getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
      dragModeRef.current = activeTool;
      isDrawingRef.current = true;
      startPtRef.current = pt;
      setPreviewDragEnd(pt);
      return;
    }

    // Scratch Remover drag box (PSP 8)
    if (activeTool === 'scratch-remover' && !isRight) {
      const target = getActiveLayerAndTarget();
      if (!target) return;
      strokeBeforeRef.current = target.targetCanvas
        .getContext('2d')!
        .getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
      dragModeRef.current = 'scratch';
      isDrawingRef.current = true;
      startPtRef.current = pt;
      setPreviewDragEnd(pt);
      return;
    }

    // Authentic PSP 8 Warp Brush (persistent deformation field for razor-sharp resampling + Unwarp/Iron Out)
    if (activeTool === 'warp' && !isRight) {
      const target = getActiveLayerAndTarget();
      if (!target) return;
      const tctx = target.targetCanvas.getContext('2d')!;
      strokeBeforeRef.current = tctx.getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
      // Always snapshot fresh base pixels on stroke start (except when Unwarping an active session)
      // so stale pre-undo/pre-edit pixels can never bleed through.
      if (
        settings.warpMode !== 'unwarp' ||
        !warpFieldRef.current ||
        warpFieldRef.current.layerId !== target.layer.id ||
        warpFieldRef.current.width !== target.targetCanvas.width ||
        warpFieldRef.current.height !== target.targetCanvas.height
      ) {
        warpFieldRef.current = createWarpField(target.targetCanvas, target.layer.id);
      }
      dragModeRef.current = 'warp';
      isDrawingRef.current = true;
      const lx = pt.x - target.layer.x;
      const ly = pt.y - target.layer.y;
      startPtRef.current = { x: lx, y: ly };
      lastPtRef.current = { x: lx, y: ly };
      if (settings.warpMode !== 'push') {
        applyWarpFieldStep(
          warpFieldRef.current,
          target.targetCanvas,
          lx,
          ly,
          lx,
          ly,
          settings,
          materials.background.color
        );
        onWarpSessionChange?.(true);
        redrawComposite();
      }
      return;
    }

    // SwarmUI Inpaint Mask Brush (creates a "Mask" layer in Layers on first click + zero-lag contour drawing)
    if (activeTool === 'ai-mask') {
      if (e.altKey && hoveredSegment && onClickDetectedObject) {
        onClickDetectedObject(hoveredSegment, !isRight, isRight);
        return;
      }
      dragModeRef.current = 'ai-mask';
      isDrawingRef.current = true;
      lastPtRef.current = pt;
      liveCursorDocPosRef.current = pt;
      const erase = isRight || settings.aiMaskMode === 'erase';
      const workingMask =
        doc.aiMask && doc.aiMask.length === doc.width * doc.height
          ? new Uint8Array(doc.aiMask)
          : new Uint8Array(doc.width * doc.height);
      const baseMask = new Uint8Array(workingMask);
      const visited = new Uint8Array(doc.width * doc.height);
      aiMaskStrokeBaseRef.current = baseMask;
      aiMaskStrokeVisitedRef.current = visited;
      paintAiMaskSegment(
        workingMask,
        doc.width,
        doc.height,
        pt.x,
        pt.y,
        pt.x,
        pt.y,
        settings.aiMaskSize,
        erase,
        settings.aiMaskOpacity ?? 75,
        baseMask,
        visited
      );
      liveAiMaskRef.current = workingMask;
      stampLiveMaskCanvasSegment(pt.x, pt.y, pt.x, pt.y, settings.aiMaskSize, erase);
      updateLiveRainbowContours(true);
      onUpdateDocLive((d) => {
        d.aiMask = workingMask;
        if (!erase && !d.layers.some((l) => l.name.toLowerCase() === 'mask')) {
          const maskLayer = createLayer(d.width, d.height, 'Mask');
          d.layers.push(maskLayer);
          d.activeLayerId = maskLayer.id;
        }
      }, false);
      drawOverlay(0, performance.now() / 1000);
      return;
    }

    // Brush / Paint / Retouch / Clone / Eraser / Warp
    const target = getActiveLayerAndTarget();
    if (!target) return;
    if (activeTool === 'clone' && !doc.cloneSource) {
      return;
    }

    const tctx = target.targetCanvas.getContext('2d')!;
    const tw = target.targetCanvas.width;
    const th = target.targetCanvas.height;
    strokeBeforeRef.current = tctx.getImageData(0, 0, tw, th);
    dragModeRef.current = 'paint';
    isDrawingRef.current = true;
    const lx = pt.x - target.layer.x;
    const ly = pt.y - target.layer.y;
    startPtRef.current = { x: lx, y: ly };
    lastPtRef.current = { x: lx, y: ly };

    const useStrokeOpacityBuffer =
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'eraser' ||
      activeTool === 'lighten-darken';
    if (useStrokeOpacityBuffer) {
      if (!strokeBaseCanvasRef.current) strokeBaseCanvasRef.current = document.createElement('canvas');
      if (!strokeBufferCanvasRef.current) strokeBufferCanvasRef.current = document.createElement('canvas');
      const baseC = strokeBaseCanvasRef.current;
      const bufC = strokeBufferCanvasRef.current;
      if (baseC.width !== tw || baseC.height !== th) {
        baseC.width = tw;
        baseC.height = th;
      }
      if (bufC.width !== tw || bufC.height !== th) {
        bufC.width = tw;
        bufC.height = th;
      }
      const bctx = baseC.getContext('2d')!;
      bctx.clearRect(0, 0, tw, th);
      bctx.drawImage(target.targetCanvas, 0, 0);
      bufC.getContext('2d')!.clearRect(0, 0, tw, th);
    }

    if (activeTool === 'bg-eraser') {
      const sx = Math.min(tw - 1, Math.max(0, Math.floor(lx)));
      const sy = Math.min(th - 1, Math.max(0, Math.floor(ly)));
      const sp = tctx.getImageData(sx, sy, 1, 1).data;
      bgEraseSampleRef.current = [sp[0], sp[1], sp[2]];
    }

    if (activeTool === 'clone' && doc.cloneSource) {
      if (!cloneDocOffsetRef.current || !settings.cloneAligned) {
        cloneDocOffsetRef.current = {
          dx: doc.cloneSource.x - pt.x,
          dy: doc.cloneSource.y - pt.y,
        };
      }
    }
    const cloneOffset =
      activeTool === 'clone' && cloneDocOffsetRef.current
        ? {
            dx: cloneDocOffsetRef.current.dx + target.layer.x,
            dy: cloneDocOffsetRef.current.dy + target.layer.y,
          }
        : null;

    if (useStrokeOpacityBuffer && strokeBaseCanvasRef.current && strokeBufferCanvasRef.current) {
      const strokeSettings = { ...settings, brushOpacity: 100 };
      const isLightenDarken = activeTool === 'lighten-darken';
      const isLightenDir = isRight
        ? settings.retouchMode !== 'lighten'
        : settings.retouchMode === 'lighten';
      const bufferColor =
        activeTool === 'eraser' ? '#000000' : isLightenDarken ? (isLightenDir ? '#ffffff' : '#000000') : undefined;
      strokeLineSegment(
        {
          targetCanvas: strokeBufferCanvasRef.current,
          compositeCanvas: liveCompositeRef.current || undefined,
          tool: activeTool === 'eraser' || isLightenDarken ? 'brush' : activeTool,
          settings: strokeSettings,
          materials: bufferColor
            ? {
                ...materials,
                foreground: { ...materials.foreground, type: 'color', color: bufferColor },
                background: { ...materials.background, type: 'color', color: bufferColor },
              }
            : materials,
          useBackgroundColor: isRight,
          selection: null,
          layerOffsetX: target.layer.x,
          layerOffsetY: target.layer.y,
          lockedAlpha: false,
          cloneOffset: null,
          bgEraseSample: null,
        },
        lx,
        ly,
        lx,
        ly
      );
      tctx.clearRect(0, 0, tw, th);
      tctx.drawImage(strokeBaseCanvasRef.current, 0, 0);
      tctx.save();
      tctx.globalAlpha = isLightenDarken
        ? Math.max(0.02, Math.min(0.85, (settings.retouchStrength / 100) * 0.5))
        : Math.max(0, Math.min(1, settings.brushOpacity / 100));
      if (activeTool === 'eraser') {
        tctx.globalCompositeOperation = 'destination-out';
      } else if (isLightenDarken || target.layer.lockedAlpha) {
        tctx.globalCompositeOperation = 'source-atop';
      } else {
        tctx.globalCompositeOperation =
          activeTool === 'brush' ? blendModeToComposite(settings.brushBlendMode) : 'source-over';
      }
      tctx.drawImage(strokeBufferCanvasRef.current, 0, 0);
      tctx.restore();
      if (doc.selection && strokeBeforeRef.current) {
        const after = tctx.getImageData(0, 0, tw, th);
        tctx.putImageData(
          blendWithSelectionMask(strokeBeforeRef.current, after, doc.selection, target.layer.x, target.layer.y),
          0,
          0
        );
      }
    } else {
      strokeLineSegment(
        {
          targetCanvas: target.targetCanvas,
          compositeCanvas: liveCompositeRef.current || undefined,
          tool: activeTool,
          settings,
          materials,
          useBackgroundColor: isRight,
          selection: doc.selection,
          layerOffsetX: target.layer.x,
          layerOffsetY: target.layer.y,
          lockedAlpha: target.layer.lockedAlpha,
          cloneOffset,
          bgEraseSample: bgEraseSampleRef.current,
        },
        lx,
        ly,
        lx,
        ly
      );

      // Continuous Dodge/Burn while holding the mouse button down
      if (activeTool === 'dodge-burn') {
        if (holdRetouchTimerRef.current !== null) {
          window.clearInterval(holdRetouchTimerRef.current);
        }
        holdRetouchTimerRef.current = window.setInterval(() => {
          if (!isDrawingRef.current || dragModeRef.current !== 'paint') return;
          const tNow = getActiveLayerAndTarget();
          if (!tNow) return;
          const cx = lastPtRef.current.x;
          const cy = lastPtRef.current.y;
          strokeLineSegment(
            {
              targetCanvas: tNow.targetCanvas,
              compositeCanvas: liveCompositeRef.current || undefined,
              tool: activeTool,
              settings,
              materials,
              useBackgroundColor: useBgBtnRef.current,
              selection: doc.selection,
              layerOffsetX: tNow.layer.x,
              layerOffsetY: tNow.layer.y,
              lockedAlpha: tNow.layer.lockedAlpha,
              cloneOffset: null,
              bgEraseSample: null,
            },
            cx,
            cy,
            cx,
            cy
          );
          redrawComposite();
        }, 65);
      }
    }
    redrawComposite();
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const pt = clientToDocCoords(e.clientX, e.clientY);
    liveCursorDocPosRef.current = pt;
    if (dragModeRef.current !== 'ai-mask') {
      setCursorDocPos(pt);
    }

    // Update status bar pixel readout
    const disp = displayCanvasRef.current;
    if (disp) {
      const ix = Math.floor(pt.x);
      const iy = Math.floor(pt.y);
      const inside = ix >= 0 && iy >= 0 && ix < doc.width && iy < doc.height;
      if (inside) {
        const px = disp.getContext('2d')!.getImageData(ix, iy, 1, 1).data;
        onCursorMove({ x: ix, y: iy, r: px[0], g: px[1], b: px[2], a: px[3], inside: true });
      } else {
        onCursorMove({ x: ix, y: iy, r: 0, g: 0, b: 0, a: 0, inside: false });
      }
    }

    if (!isDrawingRef.current) return;

    if (dragModeRef.current === 'pan') {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      onUpdateDocLive((d) => {
        d.panX = panStartRef.current.panX + dx;
        d.panY = panStartRef.current.panY + dy;
      }, false);
      return;
    }

    if (dragModeRef.current === 'pick') {
      const dx = Math.round(pt.x - startPtRef.current.x);
      const dy = Math.round(pt.y - startPtRef.current.y);
      const startSel = selectionDragStartRef.current;
      onUpdateDocLive((d) => {
        const layer = d.layers.find((l) => l.id === d.activeLayerId);
        if (layer) {
          layer.x = layerDragStartRef.current.x + dx;
          layer.y = layerDragStartRef.current.y + dy;
        }
        if (startSel && startSel.bounds) {
          const sw = startSel.width;
          const sh = startSel.height;
          const shifted = new Uint8Array(sw * sh);
          const sb = startSel.bounds;
          let minX = sw,
            minY = sh,
            maxX = -1,
            maxY = -1;
          for (let y = sb.y; y < sb.y + sb.h; y++) {
            const ny = y + dy;
            if (ny < 0 || ny >= sh) continue;
            const srcRow = y * sw;
            const dstRow = ny * sw;
            for (let x = sb.x; x < sb.x + sb.w; x++) {
              const nx = x + dx;
              if (nx < 0 || nx >= sw) continue;
              const v = startSel.mask[srcRow + x];
              if (v > 0) {
                shifted[dstRow + nx] = v;
                if (nx < minX) minX = nx;
                if (ny < minY) minY = ny;
                if (nx > maxX) maxX = nx;
                if (ny > maxY) maxY = ny;
              }
            }
          }
          d.selection =
            maxX >= minX
              ? {
                  mask: shifted,
                  width: sw,
                  height: sh,
                  bounds: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
                }
              : null;
        }
      }, true);
      return;
    }

    if (dragModeRef.current === 'crop') {
      const action = cropDragActionRef.current;
      if (action && action.kind !== 'new') {
        const ob = action.origBox;
        const dx = Math.round(pt.x - startPtRef.current.x);
        const dy = Math.round(pt.y - startPtRef.current.y);
        let nx = ob.x;
        let ny = ob.y;
        let nw = ob.w;
        let nh = ob.h;
        if (action.kind === 'move') {
          nx = Math.max(0, Math.min(doc.width - ob.w, ob.x + dx));
          ny = Math.max(0, Math.min(doc.height - ob.h, ob.y + dy));
        } else {
          let x1 = ob.x;
          let y1 = ob.y;
          let x2 = ob.x + ob.w;
          let y2 = ob.y + ob.h;
          if (action.kind.includes('w')) x1 = Math.max(0, Math.min(x2 - 4, ob.x + dx));
          if (action.kind.includes('e')) x2 = Math.min(doc.width, Math.max(x1 + 4, ob.x + ob.w + dx));
          if (action.kind.includes('n')) y1 = Math.max(0, Math.min(y2 - 4, ob.y + dy));
          if (action.kind.includes('s')) y2 = Math.min(doc.height, Math.max(y1 + 4, ob.y + ob.h + dy));
          nx = Math.round(x1);
          ny = Math.round(y1);
          nw = Math.max(4, Math.round(x2 - x1));
          nh = Math.max(4, Math.round(y2 - y1));
        }
        onCropBoxChange({ x: nx, y: ny, w: nw, h: nh });
        return;
      }

      const sx = startPtRef.current.x;
      const sy = startPtRef.current.y;
      let ex = Math.max(0, Math.min(doc.width, pt.x));
      let ey = Math.max(0, Math.min(doc.height, pt.y));
      if (settings.cropAspect !== 'free') {
        const [aw, ah] = settings.cropAspect.split(':').map(Number);
        const ratio = aw / ah;
        const w = Math.abs(ex - sx);
        const h = w / ratio;
        ey = sy + (ey >= sy ? h : -h);
        ey = Math.max(0, Math.min(doc.height, ey));
      }
      onCropBoxChange({
        x: Math.round(Math.min(sx, ex)),
        y: Math.round(Math.min(sy, ey)),
        w: Math.max(1, Math.round(Math.abs(ex - sx))),
        h: Math.max(1, Math.round(Math.abs(ey - sy))),
      });
      return;
    }

    if (
      dragModeRef.current === 'select' ||
      dragModeRef.current === 'shape' ||
      dragModeRef.current === 'gradient' ||
      dragModeRef.current === 'scratch'
    ) {
      if (activeTool === 'select-lasso') {
        lassoPtsRef.current.push(pt);
      }
      setPreviewDragEnd(pt);
      return;
    }

    if (dragModeRef.current === 'warp') {
      const target = getActiveLayerAndTarget();
      if (!target || !warpFieldRef.current) return;
      const lx = pt.x - target.layer.x;
      const ly = pt.y - target.layer.y;
      applyWarpFieldStep(
        warpFieldRef.current,
        target.targetCanvas,
        lastPtRef.current.x,
        lastPtRef.current.y,
        lx,
        ly,
        settings,
        materials.background.color
      );
      lastPtRef.current = { x: lx, y: ly };
      onWarpSessionChange?.(true);
      redrawComposite();
      return;
    }

    if (dragModeRef.current === 'ai-mask') {
      const erase = useBgBtnRef.current || settings.aiMaskMode === 'erase';
      const lp = lastPtRef.current;
      let workingMask = liveAiMaskRef.current;
      if (!workingMask || workingMask.length !== doc.width * doc.height) {
        workingMask = new Uint8Array(doc.width * doc.height);
        liveAiMaskRef.current = workingMask;
      }
      paintAiMaskSegment(
        workingMask,
        doc.width,
        doc.height,
        lp.x,
        lp.y,
        pt.x,
        pt.y,
        settings.aiMaskSize,
        erase,
        settings.aiMaskOpacity ?? 75,
        aiMaskStrokeBaseRef.current,
        aiMaskStrokeVisitedRef.current
      );
      stampLiveMaskCanvasSegment(lp.x, lp.y, pt.x, pt.y, settings.aiMaskSize, erase);
      updateLiveRainbowContours(false);
      lastPtRef.current = pt;
      drawOverlay(0, performance.now() / 1000);
      return;
    }

    if (dragModeRef.current === 'paint') {
      const target = getActiveLayerAndTarget();
      if (!target) return;
      const lx = pt.x - target.layer.x;
      const ly = pt.y - target.layer.y;
      const tw = target.targetCanvas.width;
      const th = target.targetCanvas.height;
      const useStrokeOpacityBuffer =
        (activeTool === 'brush' ||
          activeTool === 'pencil' ||
          activeTool === 'eraser' ||
          activeTool === 'lighten-darken') &&
        strokeBaseCanvasRef.current &&
        strokeBufferCanvasRef.current;

      if (useStrokeOpacityBuffer) {
        const strokeSettings = { ...settings, brushOpacity: 100 };
        const isLightenDarken = activeTool === 'lighten-darken';
        const isLightenDir = useBgBtnRef.current
          ? settings.retouchMode !== 'lighten'
          : settings.retouchMode === 'lighten';
        const bufferColor =
          activeTool === 'eraser' ? '#000000' : isLightenDarken ? (isLightenDir ? '#ffffff' : '#000000') : undefined;
        strokeLineSegment(
          {
            targetCanvas: strokeBufferCanvasRef.current!,
            compositeCanvas: liveCompositeRef.current || undefined,
            tool: activeTool === 'eraser' || isLightenDarken ? 'brush' : activeTool,
            settings: strokeSettings,
            materials: bufferColor
              ? {
                  ...materials,
                  foreground: { ...materials.foreground, type: 'color', color: bufferColor },
                  background: { ...materials.background, type: 'color', color: bufferColor },
                }
              : materials,
            useBackgroundColor: useBgBtnRef.current,
            selection: null,
            layerOffsetX: target.layer.x,
            layerOffsetY: target.layer.y,
            lockedAlpha: false,
            cloneOffset: null,
            bgEraseSample: null,
          },
          lastPtRef.current.x,
          lastPtRef.current.y,
          lx,
          ly
        );
        const tctx = target.targetCanvas.getContext('2d')!;
        tctx.clearRect(0, 0, tw, th);
        tctx.drawImage(strokeBaseCanvasRef.current!, 0, 0);
        tctx.save();
        tctx.globalAlpha = isLightenDarken
          ? Math.max(0.02, Math.min(0.85, (settings.retouchStrength / 100) * 0.5))
          : Math.max(0, Math.min(1, settings.brushOpacity / 100));
        if (activeTool === 'eraser') {
          tctx.globalCompositeOperation = 'destination-out';
        } else if (isLightenDarken || target.layer.lockedAlpha) {
          tctx.globalCompositeOperation = 'source-atop';
        } else {
          tctx.globalCompositeOperation =
            activeTool === 'brush' ? blendModeToComposite(settings.brushBlendMode) : 'source-over';
        }
        tctx.drawImage(strokeBufferCanvasRef.current!, 0, 0);
        tctx.restore();
        if (doc.selection && strokeBeforeRef.current) {
          const after = tctx.getImageData(0, 0, tw, th);
          tctx.putImageData(
            blendWithSelectionMask(strokeBeforeRef.current, after, doc.selection, target.layer.x, target.layer.y),
            0,
            0
          );
        }
      } else {
        const cloneOffset =
          activeTool === 'clone' && cloneDocOffsetRef.current
            ? {
                dx: cloneDocOffsetRef.current.dx + target.layer.x,
                dy: cloneDocOffsetRef.current.dy + target.layer.y,
              }
            : null;

        strokeLineSegment(
          {
            targetCanvas: target.targetCanvas,
            compositeCanvas: liveCompositeRef.current || undefined,
            tool: activeTool,
            settings,
            materials,
            useBackgroundColor: useBgBtnRef.current,
            selection: doc.selection,
            layerOffsetX: target.layer.x,
            layerOffsetY: target.layer.y,
            lockedAlpha: target.layer.lockedAlpha,
            cloneOffset,
            bgEraseSample: bgEraseSampleRef.current,
          },
          lastPtRef.current.x,
          lastPtRef.current.y,
          lx,
          ly
        );
      }
      lastPtRef.current = { x: lx, y: ly };
      redrawComposite();
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (holdRetouchTimerRef.current !== null) {
      window.clearInterval(holdRetouchTimerRef.current);
      holdRetouchTimerRef.current = null;
    }
    if (!isDrawingRef.current) return;
    const pt = clientToDocCoords(e.clientX, e.clientY);
    const mode = dragModeRef.current;
    isDrawingRef.current = false;
    dragModeRef.current = 'none';
    setPreviewDragEnd(null);

    if (mode === 'pick') {
      selectionDragStartRef.current = null;
      onCommitCanvasEdit('Move Layer');
      return;
    }

    if (mode === 'ai-mask') {
      aiMaskStrokeBaseRef.current = null;
      aiMaskStrokeVisitedRef.current = null;
      const erase = useBgBtnRef.current || settings.aiMaskMode === 'erase';
      const finalMask = liveAiMaskRef.current ? new Uint8Array(liveAiMaskRef.current) : null;
      onUpdateDocLive((d) => {
        d.aiMask = finalMask && finalMask.some((v) => v > 0) ? finalMask : null;
      }, false);
      updateLiveRainbowContours(true);
      setAiMaskRev((v) => v + 1);
      onCommitCanvasEdit(erase ? 'Erase Inpaint Mask' : 'Paint Inpaint Mask');
      return;
    }

    if (mode === 'select') {
      const op: SelectionOp = e.shiftKey ? 'add' : e.ctrlKey ? 'subtract' : settings.selectionOp;
      const s = startPtRef.current;
      let nextSel = doc.selection;
      if (activeTool === 'select-rect') {
        nextSel = createRectSelection(doc.width, doc.height, s.x, s.y, pt.x, pt.y, settings.selectionFeather, op, doc.selection);
      } else if (activeTool === 'select-ellipse') {
        nextSel = createEllipseSelection(doc.width, doc.height, s.x, s.y, pt.x, pt.y, settings.selectionFeather, op, doc.selection);
      } else if (activeTool === 'select-lasso') {
        nextSel = createPolygonSelection(doc.width, doc.height, lassoPtsRef.current, settings.selectionFeather, op, doc.selection);
      }
      onUpdateDocLive((d) => {
        d.selection = nextSel;
      }, false);
      return;
    }

    if (mode === 'shape' || mode === 'gradient') {
      const target = getActiveLayerAndTarget();
      if (!target || !strokeBeforeRef.current) return;
      const ctx = target.targetCanvas.getContext('2d')!;
      const s = startPtRef.current;
      if (mode === 'shape') {
        drawPresetShape(
          ctx,
          s.x - target.layer.x,
          s.y - target.layer.y,
          pt.x - target.layer.x,
          pt.y - target.layer.y,
          materials,
          settings
        );
      } else {
        drawInteractiveGradient(
          ctx,
          s.x - target.layer.x,
          s.y - target.layer.y,
          pt.x - target.layer.x,
          pt.y - target.layer.y,
          materials,
          settings
        );
      }
      if (doc.selection) {
        const after = ctx.getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
        const clipped = blendWithSelectionMask(strokeBeforeRef.current, after, doc.selection, target.layer.x, target.layer.y);
        ctx.putImageData(clipped, 0, 0);
      }
      strokeBeforeRef.current = null;
      redrawComposite();
      onCommitCanvasEdit(mode === 'shape' ? 'Draw Shape' : 'Gradient Fill');
      return;
    }

    if (mode === 'scratch') {
      const target = getActiveLayerAndTarget();
      if (!target || !strokeBeforeRef.current) return;
      const s = startPtRef.current;
      const changed = applyScratchRemover(
        target.targetCanvas,
        s.x - target.layer.x,
        s.y - target.layer.y,
        pt.x - target.layer.x,
        pt.y - target.layer.y,
        settings.scratchWidth,
        settings.scratchBoxStyle
      );
      if (changed) {
        if (doc.selection) {
          const ctx = target.targetCanvas.getContext('2d')!;
          const after = ctx.getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
          const clipped = blendWithSelectionMask(
            strokeBeforeRef.current,
            after,
            doc.selection,
            target.layer.x,
            target.layer.y
          );
          ctx.putImageData(clipped, 0, 0);
        }
        redrawComposite();
        onCommitCanvasEdit('Scratch Remover');
      }
      strokeBeforeRef.current = null;
      return;
    }

    if (mode === 'warp') {
      const target = getActiveLayerAndTarget();
      if (target && strokeBeforeRef.current && doc.selection) {
        const ctx = target.targetCanvas.getContext('2d')!;
        const after = ctx.getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
        const clipped = blendWithSelectionMask(
          strokeBeforeRef.current,
          after,
          doc.selection,
          target.layer.x,
          target.layer.y
        );
        ctx.putImageData(clipped, 0, 0);
        redrawComposite();
      }
      strokeBeforeRef.current = null;
      justCommittedWarpRef.current = true;
      onCommitCanvasEdit(`Warp Brush (${settings.warpMode})`);
      return;
    }

    if (mode === 'paint') {
      const target = getActiveLayerAndTarget();
      if (target && strokeBeforeRef.current && doc.selection) {
        const ctx = target.targetCanvas.getContext('2d')!;
        const after = ctx.getImageData(0, 0, target.targetCanvas.width, target.targetCanvas.height);
        const clipped = blendWithSelectionMask(strokeBeforeRef.current, after, doc.selection, target.layer.x, target.layer.y);
        ctx.putImageData(clipped, 0, 0);
        redrawComposite();
      }
      strokeBeforeRef.current = null;
      onCommitCanvasEdit(`Paint (${activeTool})`);
    }
  };

  const isSelectionActive =
    activeTool === 'select-rect' ||
    activeTool === 'select-ellipse' ||
    activeTool === 'select-lasso' ||
    activeTool === 'select-poly' ||
    activeTool === 'magic-wand';

  const cursorClass =
    spacePressed || activeTool === 'pan'
      ? ''
      : activeTool === 'zoom'
        ? 'psp-cursor-zoom'
        : activeTool === 'pick'
          ? 'psp-cursor-move'
          : activeTool === 'text'
            ? 'psp-cursor-text'
            : activeTool === 'dropper'
              ? 'psp-cursor-dropper'
              : isSelectionActive && selModifier === 'add'
                ? 'psp-cursor-crosshair-add'
                : isSelectionActive && selModifier === 'subtract'
                  ? 'psp-cursor-crosshair-sub'
                  : 'psp-cursor-crosshair';

  const cursorInlineStyle =
    spacePressed || activeTool === 'pan'
      ? isDrawingRef.current
        ? 'grabbing'
        : 'grab'
      : undefined;

  return (
    <div
      ref={containerRef}
      style={{
        flex: 1,
        position: 'relative',
        overflow: 'hidden',
        background: 'var(--bg-workspace)',
        display: 'grid',
        gridTemplateColumns: showRulers ? '18px 1fr' : '1fr',
        gridTemplateRows: showRulers ? '18px 1fr' : '1fr',
      }}
    >
      {showRulers && (
        <>
          <div
            style={{
              background: 'var(--bg-chrome)',
              borderRight: '1px solid var(--bevel-dark)',
              borderBottom: '1px solid var(--bevel-dark)',
              fontSize: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
            }}
            title="Pixels"
          >
            px
          </div>
          <canvas
            ref={hRulerRef}
            style={{
              display: 'block',
              borderBottom: '1px solid var(--bevel-dark)',
              width: '100%',
              height: 18,
            }}
          />
          <canvas
            ref={vRulerRef}
            style={{
              display: 'block',
              borderRight: '1px solid var(--bevel-dark)',
              width: 18,
              height: '100%',
            }}
          />
        </>
      )}

      {/* Scrollable / Pannable Canvas Well */}
      <div
        className={cursorClass}
        style={{
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: cursorInlineStyle,
        }}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          liveCursorDocPosRef.current = null;
          setCursorDocPos(null);
          onCursorMove(null);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div
          className="psp-checkerboard"
          style={{
            position: 'relative',
            width: Math.round(doc.width * doc.zoom),
            height: Math.round(doc.height * doc.zoom),
            transform: `translate(${Math.round(doc.panX)}px, ${Math.round(doc.panY)}px)`,
            boxShadow: '0 2px 14px rgba(0,0,0,0.55)',
            outline: '1px solid rgba(0,0,0,0.6)',
            flexShrink: 0,
          }}
        >
          <canvas
            ref={displayCanvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              imageRendering: doc.zoom >= 2.5 ? 'pixelated' : 'auto',
              pointerEvents: 'none',
            }}
          />
          <canvas
            ref={overlayCanvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          />
        </div>
      </div>
    </div>
  );
};
