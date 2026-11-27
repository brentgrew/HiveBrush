import {
  BLEND_MODES,
  BlendMode,
  EditorDocument,
  HistoryEntry,
  HistoryLayerSnapshot,
  Layer,
  MaterialSlot,
  TextLayerMeta,
} from '../types/editor';

let idCounter = 1;
export function genId(prefix = 'id'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export function createCanvas(width: number, height: number, fill?: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  if (fill && fill !== 'transparent') {
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

export function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = createCanvas(src.width, src.height);
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

export function createLayer(
  width: number,
  height: number,
  name: string,
  fill?: string,
  type: 'raster' | 'text' = 'raster'
): Layer {
  return {
    id: genId('layer'),
    name,
    type,
    visible: true,
    opacity: 100,
    blendMode: 'normal',
    lockedAlpha: false,
    x: 0,
    y: 0,
    canvas: createCanvas(width, height, fill),
    mask: null,
    maskEnabled: true,
    editingMask: false,
  };
}

export function createMaskCanvas(width: number, height: number, showAll = true): HTMLCanvasElement {
  return createCanvas(width, height, showAll ? '#ffffff' : '#000000');
}

export function cloneLayer(layer: Layer, newName?: string): Layer {
  return {
    ...layer,
    id: genId('layer'),
    name: newName || `${layer.name} Copy`,
    canvas: cloneCanvas(layer.canvas),
    mask: layer.mask ? cloneCanvas(layer.mask) : null,
    textMeta: layer.textMeta ? { ...layer.textMeta } : undefined,
  };
}

export function blendModeToComposite(mode: BlendMode): GlobalCompositeOperation {
  return BLEND_MODES.find((b) => b.value === mode)?.composite || 'source-over';
}

export function renderTextMetaToCanvas(canvas: HTMLCanvasElement, meta: TextLayerMeta): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  const weight = meta.bold ? 'bold' : 'normal';
  const style = meta.italic ? 'italic' : 'normal';
  ctx.font = `${style} ${weight} ${meta.size}px "${meta.font}", sans-serif`;
  ctx.textAlign = meta.align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';

  const lines = meta.text.split('\n');
  const lineHeight = Math.round(meta.size * 1.24);

  lines.forEach((line, idx) => {
    const ly = meta.y + idx * lineHeight;
    if (meta.strokeWidth > 0 && meta.strokeColor !== 'transparent') {
      ctx.strokeStyle = meta.strokeColor;
      ctx.lineWidth = meta.strokeWidth * 2;
      ctx.strokeText(line, meta.x, ly);
    }
    if (meta.fillColor !== 'transparent') {
      ctx.fillStyle = meta.fillColor;
      ctx.fillText(line, meta.x, ly);
    }
    if (meta.underline && line.length > 0) {
      const m = ctx.measureText(line);
      let ux = meta.x;
      if (meta.align === 'center') ux -= m.width / 2;
      else if (meta.align === 'right') ux -= m.width;
      const uy = ly + meta.size * 0.96;
      ctx.fillStyle = meta.fillColor !== 'transparent' ? meta.fillColor : meta.strokeColor;
      ctx.fillRect(ux, uy, m.width, Math.max(1, Math.round(meta.size / 14)));
    }
  });
  ctx.restore();
}

let scratchMaskCanvas: HTMLCanvasElement | null = null;
let scratchAlphaCanvas: HTMLCanvasElement | null = null;

function applyLayerMaskToScratch(layer: Layer, docW: number, docH: number): HTMLCanvasElement {
  if (!scratchMaskCanvas) scratchMaskCanvas = document.createElement('canvas');
  if (!scratchAlphaCanvas) scratchAlphaCanvas = document.createElement('canvas');
  if (scratchMaskCanvas.width !== docW || scratchMaskCanvas.height !== docH) {
    scratchMaskCanvas.width = docW;
    scratchMaskCanvas.height = docH;
    scratchAlphaCanvas.width = docW;
    scratchAlphaCanvas.height = docH;
  }

  const sctx = scratchMaskCanvas.getContext('2d')!;
  sctx.clearRect(0, 0, docW, docH);
  sctx.drawImage(layer.canvas, layer.x, layer.y);

  if (layer.mask && layer.maskEnabled) {
    const mctx = layer.mask.getContext('2d')!;
    const maskImg = mctx.getImageData(0, 0, layer.mask.width, layer.mask.height);
    const layerImg = sctx.getImageData(0, 0, docW, docH);
    const md = maskImg.data;
    const ld = layerImg.data;
    const mw = layer.mask.width;
    const mh = layer.mask.height;
    const limY = Math.min(docH, mh);
    const limX = Math.min(docW, mw);
    for (let y = 0; y < limY; y++) {
      for (let x = 0; x < limX; x++) {
        const mi = (y * mw + x) * 4;
        const li = (y * docW + x) * 4;
        const lum = (md[mi] * 0.299 + md[mi + 1] * 0.587 + md[mi + 2] * 0.114) / 255;
        ld[li + 3] = Math.round(ld[li + 3] * lum);
      }
    }
    sctx.putImageData(layerImg, 0, 0);
  }
  return scratchMaskCanvas;
}

export function compositeDocument(
  doc: Pick<EditorDocument, 'width' | 'height' | 'layers'>,
  target?: HTMLCanvasElement
): HTMLCanvasElement {
  const out = target || createCanvas(doc.width, doc.height);
  if (out.width !== doc.width || out.height !== doc.height) {
    out.width = doc.width;
    out.height = doc.height;
  }
  const ctx = out.getContext('2d')!;
  ctx.clearRect(0, 0, out.width, out.height);

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    ctx.globalCompositeOperation = blendModeToComposite(layer.blendMode);
    if (layer.mask && layer.maskEnabled) {
      const masked = applyLayerMaskToScratch(layer, doc.width, doc.height);
      ctx.drawImage(masked, 0, 0);
    } else {
      ctx.drawImage(layer.canvas, layer.x, layer.y);
    }
    ctx.restore();
  }
  return out;
}

export function createHistoryEntry(doc: EditorDocument, label: string): HistoryEntry {
  const layers: HistoryLayerSnapshot[] = doc.layers.map((l) => {
    const lctx = l.canvas.getContext('2d')!;
    const imageData = lctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
    let maskData: ImageData | null = null;
    if (l.mask) {
      maskData = l.mask.getContext('2d')!.getImageData(0, 0, l.mask.width, l.mask.height);
    }
    return {
      id: l.id,
      name: l.name,
      type: l.type,
      visible: l.visible,
      opacity: l.opacity,
      blendMode: l.blendMode,
      lockedAlpha: l.lockedAlpha,
      x: l.x,
      y: l.y,
      imageData,
      maskData,
      maskEnabled: l.maskEnabled,
      editingMask: l.editingMask,
      textMeta: l.textMeta ? { ...l.textMeta } : undefined,
    };
  });

  return {
    id: genId('hist'),
    label,
    timestamp: Date.now(),
    width: doc.width,
    height: doc.height,
    activeLayerId: doc.activeLayerId,
    layers,
    selectionMask: doc.selection ? new Uint8Array(doc.selection.mask) : null,
    aiMask: doc.aiMask ? new Uint8Array(doc.aiMask) : null,
  };
}

export function restoreFromHistoryEntry(entry: HistoryEntry): {
  width: number;
  height: number;
  activeLayerId: string;
  layers: Layer[];
  selectionMask: Uint8Array | null;
  aiMask: Uint8Array | null;
} {
  const layers: Layer[] = entry.layers.map((snap) => {
    const c = createCanvas(snap.imageData.width, snap.imageData.height);
    c.getContext('2d')!.putImageData(snap.imageData, 0, 0);
    let mask: HTMLCanvasElement | null = null;
    if (snap.maskData) {
      mask = createCanvas(snap.maskData.width, snap.maskData.height);
      mask.getContext('2d')!.putImageData(snap.maskData, 0, 0);
    }
    return {
      id: snap.id,
      name: snap.name,
      type: snap.type,
      visible: snap.visible,
      opacity: snap.opacity,
      blendMode: snap.blendMode,
      lockedAlpha: snap.lockedAlpha,
      x: snap.x,
      y: snap.y,
      canvas: c,
      mask,
      maskEnabled: snap.maskEnabled,
      editingMask: snap.editingMask,
      textMeta: snap.textMeta ? { ...snap.textMeta } : undefined,
    };
  });

  return {
    width: entry.width,
    height: entry.height,
    activeLayerId: entry.activeLayerId,
    layers,
    selectionMask: entry.selectionMask ? new Uint8Array(entry.selectionMask) : null,
    aiMask: entry.aiMask ? new Uint8Array(entry.aiMask) : null,
  };
}

export interface HistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  lum: Uint32Array;
  maxVal: number;
  pixelCount: number;
}

export function computeHistogram(canvas: HTMLCanvasElement): HistogramData {
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const lum = new Uint32Array(256);
  let pixelCount = 0;

  // Stride slightly on huge canvases to stay snappy
  const total = canvas.width * canvas.height;
  const step = total > 600000 ? 2 : 1;

  for (let i = 0; i < total; i += step) {
    const idx = i * 4;
    if (d[idx + 3] < 8) continue;
    const rv = d[idx];
    const gv = d[idx + 1];
    const bv = d[idx + 2];
    const lv = Math.min(255, Math.round(rv * 0.299 + gv * 0.587 + bv * 0.114));
    r[rv]++;
    g[gv]++;
    b[bv]++;
    lum[lv]++;
    pixelCount++;
  }

  let maxVal = 1;
  for (let i = 1; i < 255; i++) {
    if (lum[i] > maxVal) maxVal = lum[i];
    if (r[i] > maxVal) maxVal = r[i];
    if (g[i] > maxVal) maxVal = g[i];
    if (b[i] > maxVal) maxVal = b[i];
  }

  return { r, g, b, lum, maxVal, pixelCount };
}

export interface PatternPreset {
  id: string;
  label: string;
}

export const PATTERN_PRESETS: PatternPreset[] = [
  { id: 'checker', label: 'Checkerboard' },
  { id: 'diagonal', label: 'Diagonal Stripes' },
  { id: 'dots', label: 'Polka Dots' },
  { id: 'crosshatch', label: 'Crosshatch' },
  { id: 'brick', label: 'Classic Brick' },
  { id: 'weave', label: 'Basket Weave' },
  { id: 'carbon', label: 'Carbon Mesh' },
  { id: 'stars', label: 'Retro Stars' },
];

export function createPatternTile(
  patternId: string,
  fgColor: string,
  bgColor: string
): HTMLCanvasElement {
  const size = 24;
  const c = createCanvas(size, size, bgColor);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = fgColor;
  ctx.strokeStyle = fgColor;

  switch (patternId) {
    case 'checker':
      ctx.fillRect(0, 0, size / 2, size / 2);
      ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
      break;
    case 'diagonal':
      ctx.lineWidth = 4;
      for (let i = -size; i <= size * 2; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + size, size);
        ctx.stroke();
      }
      break;
    case 'dots':
      ctx.beginPath();
      ctx.arc(6, 6, 3.2, 0, Math.PI * 2);
      ctx.arc(18, 18, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'crosshatch':
      ctx.lineWidth = 1.5;
      for (let i = 0; i <= size; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      break;
    case 'brick':
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, 0, size, size / 2);
      ctx.strokeRect(-size / 2, size / 2, size, size / 2);
      ctx.strokeRect(size / 2, size / 2, size, size / 2);
      break;
    case 'weave':
      ctx.fillRect(0, 2, 10, 4);
      ctx.fillRect(0, 8, 10, 4);
      ctx.fillRect(14, 0, 4, 10);
      ctx.fillRect(20, 0, 4, 10);
      ctx.fillRect(12, 14, 10, 4);
      ctx.fillRect(12, 20, 10, 4);
      ctx.fillRect(2, 12, 4, 10);
      ctx.fillRect(8, 12, 4, 10);
      break;
    case 'carbon':
      ctx.fillRect(0, 0, 6, 6);
      ctx.fillRect(6, 6, 6, 6);
      ctx.fillRect(12, 12, 6, 6);
      ctx.fillRect(18, 18, 6, 6);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(12, 0, 6, 6);
      ctx.fillRect(0, 12, 6, 6);
      break;
    case 'stars': {
      const drawStar = (cx: number, cy: number, r: number) => {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? r : r * 0.42;
          const ang = (Math.PI / 5) * i - Math.PI / 2;
          const sx = cx + Math.cos(ang) * rad;
          const sy = cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      };
      drawStar(7, 7, 5);
      drawStar(19, 19, 4.5);
      break;
    }
    default:
      ctx.fillRect(0, 0, size / 2, size / 2);
      break;
  }
  return c;
}

export function buildMaterialStyle(
  ctx: CanvasRenderingContext2D,
  slot: MaterialSlot,
  w: number,
  h: number,
  secondaryColor = '#ffffff'
): string | CanvasGradient | CanvasPattern {
  if (slot.type === 'none') return 'rgba(0,0,0,0)';
  if (slot.type === 'color') return slot.color;
  if (slot.type === 'gradient') {
    const rad = (slot.gradientAngle * Math.PI) / 180;
    const cx = w / 2;
    const cy = h / 2;
    const len = Math.hypot(w, h) / 2;
    const g = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len
    );
    g.addColorStop(0, slot.gradientColors[0]);
    g.addColorStop(1, slot.gradientColors[1]);
    return g;
  }
  if (slot.type === 'pattern') {
    const tile = createPatternTile(slot.patternId, slot.color, secondaryColor);
    return ctx.createPattern(tile, 'repeat') || slot.color;
  }
  return slot.color;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toH = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0,
    g1 = 0,
    b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [Math.round((r1 + m) * 255), Math.round((g1 + m) * 255), Math.round((b1 + m) * 255)];
}
