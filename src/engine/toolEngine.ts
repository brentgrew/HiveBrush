import {
  MaterialState,
  SelectionState,
  ToolId,
  ToolSettings,
} from '../types/editor';
import { blendModeToComposite, buildMaterialStyle, hexToRgb } from './canvasEngine';

export interface StrokeContext {
  targetCanvas: HTMLCanvasElement;
  compositeCanvas?: HTMLCanvasElement;
  tool: ToolId;
  settings: ToolSettings;
  materials: MaterialState;
  useBackgroundColor: boolean; // Right-click in PSP 8 paints with Background color!
  selection: SelectionState | null;
  layerOffsetX: number;
  layerOffsetY: number;
  lockedAlpha: boolean;
  cloneOffset?: { dx: number; dy: number } | null;
  smudgeBuffer?: { data: Uint8ClampedArray; size: number } | null;
  bgEraseSample?: [number, number, number] | null;
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

function drawBrushDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  hardness: number,
  opacity: number,
  shape: ToolSettings['brushShape'],
  color: string,
  isAirbrush = false
): void {
  const r = Math.max(0.5, size / 2);
  ctx.save();

  if (shape === 'square') {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.fillRect(x - r, y - r, size, size);
    ctx.restore();
    return;
  }

  if (shape === 'calligraphy') {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, Math.max(1, r * 0.28), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'star') {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.42;
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      const sx = x + Math.cos(ang) * rad;
      const sy = y + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'scatter' || isAirbrush) {
    const dots = isAirbrush ? Math.max(12, Math.round(size * 1.4)) : Math.max(8, Math.round(size * 0.6));
    ctx.fillStyle = color;
    ctx.globalAlpha = isAirbrush ? opacity * 0.14 : opacity * 0.6;
    for (let i = 0; i < dots; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * r * (shape === 'scatter' ? 1.4 : 1);
      const px = x + Math.cos(angle) * dist;
      const py = y + Math.sin(angle) * dist;
      const dotR = isAirbrush ? Math.max(0.8, r * 0.12) : Math.max(1, r * 0.18);
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Round / Soft brush with exact hardness profile:
  // hardness 50% on size 20px => center 10px diameter (radius r * 0.5) is 100% solid,
  // outer remainder tapers smoothly from 100% opacity to 0% at the edge.
  const hardRatio =
    shape === 'soft'
      ? Math.max(0, Math.min(0.3, hardness / 100))
      : Math.max(0, Math.min(1, hardness / 100));
  if (hardRatio >= 0.99 || r <= 1) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const [cr, cg, cb] = hexToRgb(color);
    const innerR = r * hardRatio;
    const grad = ctx.createRadialGradient(x, y, innerR, x, y, r);
    grad.addColorStop(0, `rgba(${cr},${cg},${cb},${opacity})`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function applyPixelBrushDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sc: StrokeContext
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const r = Math.max(2, Math.round(sc.settings.brushSize / 2));
  const x0 = Math.max(0, Math.floor(x - r));
  const y0 = Math.max(0, Math.floor(y - r));
  const x1 = Math.min(w - 1, Math.ceil(x + r));
  const y1 = Math.min(h - 1, Math.ceil(y + r));
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  if (bw <= 0 || bh <= 0) return;

  const img = ctx.getImageData(x0, y0, bw, bh);
  const d = img.data;
  const strength = (sc.settings.retouchStrength / 100) * 0.45;
  const hard = sc.settings.brushHardness / 100;

  const falloffAt = (px: number, py: number) => {
    const dist = Math.hypot(px - x, py - y) / r;
    if (dist >= 1) return 0;
    const f = dist <= hard ? 1 : (1 - dist) / Math.max(0.01, 1 - hard);
    if (sc.selection) {
      const dx = px + sc.layerOffsetX;
      const dy = py + sc.layerOffsetY;
      if (dx < 0 || dy < 0 || dx >= sc.selection.width || dy >= sc.selection.height) return 0;
      const mv = sc.selection.mask[dy * sc.selection.width + dx] / 255;
      return f * mv;
    }
    return f;
  };

  if (sc.tool === 'lighten-darken') {
    // True linear Lighten / Darken: shifts pixel RGB brightness uniformly (Left-click = mode, Right-click = opposite)
    const isLighten = sc.useBackgroundColor
      ? sc.settings.retouchMode !== 'lighten'
      : sc.settings.retouchMode === 'lighten';
    const dir = isLighten ? 1 : -1;
    const amt = dir * strength * 42;
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const f = falloffAt(x0 + px, y0 + py);
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        if (d[i + 3] === 0) continue;
        d[i] = clamp255(d[i] + amt * f);
        d[i + 1] = clamp255(d[i + 1] + amt * f);
        d[i + 2] = clamp255(d[i + 2] + amt * f);
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'dodge-burn') {
    // Photographic Dodge / Burn: proportional exposure curve preserving color contrast
    const isDodge = sc.useBackgroundColor
      ? sc.settings.retouchMode !== 'lighten'
      : sc.settings.retouchMode === 'lighten';
    const factor = strength * 0.45;
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const f = falloffAt(x0 + px, y0 + py);
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        if (d[i + 3] === 0) continue;
        const amt = factor * f;
        if (isDodge) {
          d[i] = clamp255(d[i] + (255 - d[i]) * amt + d[i] * amt * 0.35);
          d[i + 1] = clamp255(d[i + 1] + (255 - d[i + 1]) * amt + d[i + 1] * amt * 0.35);
          d[i + 2] = clamp255(d[i + 2] + (255 - d[i + 2]) * amt + d[i + 2] * amt * 0.35);
        } else {
          d[i] = clamp255(d[i] * (1 - amt * 0.85));
          d[i + 1] = clamp255(d[i + 1] * (1 - amt * 0.85));
          d[i + 2] = clamp255(d[i + 2] * (1 - amt * 0.85));
        }
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'saturation') {
    const dir = sc.settings.saturationMode === 'up' ? 1 : -1;
    const amt = dir * strength * 1.1;
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const f = falloffAt(x0 + px, y0 + py);
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        const avg = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        d[i] = clamp255(d[i] + (d[i] - avg) * amt * f);
        d[i + 1] = clamp255(d[i + 1] + (d[i + 1] - avg) * amt * f);
        d[i + 2] = clamp255(d[i + 2] + (d[i + 2] - avg) * amt * f);
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'red-eye') {
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const f = falloffAt(x0 + px, y0 + py);
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        const redIntensity = d[i] / Math.max(1, (d[i + 1] + d[i + 2]) / 2);
        if (redIntensity > 1.45 && d[i] > 55) {
          const target = Math.round((d[i + 1] + d[i + 2]) * 0.45);
          d[i] = clamp255(d[i] * (1 - f) + target * f);
        }
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'soften-sharpen') {
    const copy = new Uint8ClampedArray(d);
    const isSharpen = sc.settings.softenMode === 'sharpen';
    for (let py = 1; py < bh - 1; py++) {
      for (let px = 1; px < bw - 1; px++) {
        const f = falloffAt(x0 + px, y0 + py) * strength * 1.4;
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        for (let c = 0; c < 3; c++) {
          const avg =
            (copy[((py - 1) * bw + px) * 4 + c] +
              copy[((py + 1) * bw + px) * 4 + c] +
              copy[(py * bw + (px - 1)) * 4 + c] +
              copy[(py * bw + (px + 1)) * 4 + c] +
              copy[i + c]) /
            5;
          if (isSharpen) {
            d[i + c] = clamp255(copy[i + c] + (copy[i + c] - avg) * f * 2.2);
          } else {
            d[i + c] = clamp255(copy[i + c] * (1 - f) + avg * f);
          }
        }
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'color-replacer') {
    const [tr, tg, tb] = hexToRgb(sc.materials.background.color);
    const [nr, ng, nb] = hexToRgb(sc.materials.foreground.color);
    const tolSq = sc.settings.fillTolerance * sc.settings.fillTolerance * 4;
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const f = falloffAt(x0 + px, y0 + py);
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        const dr = d[i] - tr, dg = d[i + 1] - tg, db = d[i + 2] - tb;
        if (dr * dr + dg * dg + db * db <= tolSq) {
          const lumSrc = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
          const lumDst = Math.max(0.15, (nr * 0.299 + ng * 0.587 + nb * 0.114) / 255);
          const ratio = Math.min(1.8, lumSrc / lumDst);
          d[i] = clamp255(d[i] * (1 - f) + clamp255(nr * ratio) * f);
          d[i + 1] = clamp255(d[i + 1] * (1 - f) + clamp255(ng * ratio) * f);
          d[i + 2] = clamp255(d[i + 2] * (1 - f) + clamp255(nb * ratio) * f);
        }
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'bg-eraser' && sc.bgEraseSample) {
    const [tr, tg, tb] = sc.bgEraseSample;
    const tolSq = sc.settings.bgEraserTolerance * sc.settings.bgEraserTolerance * 4;
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        const f = falloffAt(x0 + px, y0 + py);
        if (f <= 0) continue;
        const i = (py * bw + px) * 4;
        const dr = d[i] - tr, dg = d[i + 1] - tg, db = d[i + 2] - tb;
        const distSq = dr * dr + dg * dg + db * db;
        if (distSq <= tolSq) {
          const factor = 1 - Math.sqrt(distSq / Math.max(1, tolSq)) * 0.4;
          d[i + 3] = Math.max(0, Math.round(d[i + 3] * (1 - f * factor)));
        }
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }

  if (sc.tool === 'clone' && sc.cloneOffset) {
    const srcCanvas = sc.settings.cloneSampleMerged && sc.compositeCanvas ? sc.compositeCanvas : sc.targetCanvas;
    const sctx = srcCanvas.getContext('2d')!;
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const sx0 = Math.round(x0 + sc.cloneOffset.dx);
    const sy0 = Math.round(y0 + sc.cloneOffset.dy);
    const op = sc.settings.brushOpacity / 100;

    for (let py = 0; py < bh; py++) {
      const sy = sy0 + py;
      if (sy < 0 || sy >= sh) continue;
      for (let px = 0; px < bw; px++) {
        const sx = sx0 + px;
        if (sx < 0 || sx >= sw) continue;
        const f = falloffAt(x0 + px, y0 + py) * op;
        if (f <= 0) continue;
        const sp = sctx.getImageData(sx, sy, 1, 1).data;
        const i = (py * bw + px) * 4;
        d[i] = clamp255(d[i] * (1 - f) + sp[0] * f);
        d[i + 1] = clamp255(d[i + 1] * (1 - f) + sp[1] * f);
        d[i + 2] = clamp255(d[i + 2] * (1 - f) + sp[2] * f);
        d[i + 3] = clamp255(Math.max(d[i + 3], sp[3] * f));
      }
    }
    ctx.putImageData(img, x0, y0);
    return;
  }
}

// =========================================================================
// AUTHENTIC PSP 8 WARP BRUSH (8-MODE BILINEAR DEFORMATION FIELD ENGINE)
// =========================================================================
export interface WarpFieldState {
  layerId: string;
  width: number;
  height: number;
  baseData: Uint8ClampedArray;
  dx: Float32Array;
  dy: Float32Array;
  hasDeformation: boolean;
}

export function createWarpField(canvas: HTMLCanvasElement, layerId: string): WarpFieldState {
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const count = canvas.width * canvas.height;
  return {
    layerId,
    width: canvas.width,
    height: canvas.height,
    baseData: new Uint8ClampedArray(img.data),
    dx: new Float32Array(count),
    dy: new Float32Array(count),
    hasDeformation: false,
  };
}

function warpHashNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

function sampleBilinearRGBA(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number,
  edgeMode: ToolSettings['warpEdgeMode'],
  bgRgb: [number, number, number]
): [number, number, number, number] {
  const resolveCoord = (c: number, max: number): number | null => {
    if (c >= 0 && c <= max - 1) return c;
    if (edgeMode === 'wraparound') {
      return ((c % max) + max) % max;
    }
    if (edgeMode === 'repeat') {
      return Math.max(0, Math.min(max - 1, c));
    }
    return null;
  };

  const rx = resolveCoord(sx, w);
  const ry = resolveCoord(sy, h);
  if (rx === null || ry === null) {
    return edgeMode === 'transparent' ? [0, 0, 0, 0] : [bgRgb[0], bgRgb[1], bgRgb[2], 255];
  }

  const x0 = Math.floor(rx);
  const y0 = Math.floor(ry);
  const x1 = edgeMode === 'wraparound' ? (x0 + 1) % w : Math.min(w - 1, x0 + 1);
  const y1 = edgeMode === 'wraparound' ? (y0 + 1) % h : Math.min(h - 1, y0 + 1);
  const fx = rx - x0;
  const fy = ry - y0;
  const ifx = 1 - fx;
  const ify = 1 - fy;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  const w00 = ifx * ify;
  const w10 = fx * ify;
  const w01 = ifx * fy;
  const w11 = fx * fy;

  return [
    Math.round(data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11),
    Math.round(data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11),
    Math.round(data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11),
    Math.round(data[i00 + 3] * w00 + data[i10 + 3] * w10 + data[i01 + 3] * w01 + data[i11 + 3] * w11),
  ];
}

export function applyWarpFieldStep(
  field: WarpFieldState,
  canvas: HTMLCanvasElement,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  settings: ToolSettings,
  bgColorHex = '#ffffff'
): void {
  const { width: w, height: h, dx: fieldDx, dy: fieldDy, baseData } = field;
  const r = Math.max(4, settings.warpSize / 2);
  const str = Math.max(0.02, settings.warpStrength / 100);
  const hard = Math.max(0, Math.min(1, settings.warpHardness / 100));
  const noiseAmp = (settings.warpNoise / 100) * r * 0.14;

  const distSeg = Math.hypot(toX - fromX, toY - fromY);
  const stepPx = Math.max(2, (settings.warpSize * Math.max(4, settings.warpStep)) / 200);
  const steps = Math.max(1, Math.ceil(distSeg / stepPx));

  const mdxTotal = toX - fromX;
  const mdyTotal = toY - fromY;
  const stepDx = mdxTotal / steps;
  const stepDy = mdyTotal / steps;

  let dirtyX0 = w;
  let dirtyY0 = h;
  let dirtyX1 = -1;
  let dirtyY1 = -1;

  // Compute radial falloff shaped by PSP 8 Hardness slider
  const falloffFn = (normDist: number): number => {
    if (normDist >= 1) return 0;
    const inner = hard * 0.72;
    if (normDist <= inner) return 1;
    const t = (normDist - inner) / Math.max(0.001, 1 - inner);
    return (1 - t * t) * (1 - t * t);
  };

  const seedBase = (Math.round(toX) * 73 + Math.round(toY) * 191) & 1023;

  for (let s = 0; s < steps; s++) {
    const frac = steps === 1 ? 1 : (s + 1) / steps;
    const cx = fromX + mdxTotal * frac;
    const cy = fromY + mdyTotal * frac;

    const x0 = Math.max(0, Math.floor(cx - r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y1 = Math.min(h - 1, Math.ceil(cy + r));
    if (x1 < x0 || y1 < y0) continue;

    dirtyX0 = Math.min(dirtyX0, x0);
    dirtyY0 = Math.min(dirtyY0, y0);
    dirtyX1 = Math.max(dirtyX1, x1);
    dirtyY1 = Math.max(dirtyY1, y1);

    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;

    // Copy region of deformation field so sampling stays stable within each dab
    const snapDx = new Float32Array(bw * bh);
    const snapDy = new Float32Array(bw * bh);
    for (let py = 0; py < bh; py++) {
      const srcRow = (y0 + py) * w + x0;
      snapDx.set(fieldDx.subarray(srcRow, srcRow + bw), py * bw);
      snapDy.set(fieldDy.subarray(srcRow, srcRow + bw), py * bw);
    }

    const mode = settings.warpMode;

    for (let py = 0; py < bh; py++) {
      const wy = y0 + py;
      const ry = wy - cy;
      const rowOff = wy * w;
      for (let px = 0; px < bw; px++) {
        const wx = x0 + px;
        const rx = wx - cx;
        const d = Math.hypot(rx, ry);
        if (d >= r) continue;

        const f = falloffFn(d / r);
        if (f <= 0.0001) continue;

        const idx = rowOff + wx;
        const localIdx = py * bw + px;

        if (mode === 'unwarp') {
          const decay = Math.max(0, 1 - f * str * 0.45);
          fieldDx[idx] = snapDx[localIdx] * decay;
          fieldDy[idx] = snapDy[localIdx] * decay;
        } else if (mode === 'iron-out') {
          const lx0 = Math.max(0, px - 2);
          const lx1 = Math.min(bw - 1, px + 2);
          const ly0 = Math.max(0, py - 2);
          const ly1 = Math.min(bh - 1, py + 2);
          let sumX = 0;
          let sumY = 0;
          let cnt = 0;
          for (let ny = ly0; ny <= ly1; ny++) {
            for (let nx = lx0; nx <= lx1; nx++) {
              const ni = ny * bw + nx;
              sumX += snapDx[ni];
              sumY += snapDy[ni];
              cnt++;
            }
          }
          const avgX = sumX / Math.max(1, cnt);
          const avgY = sumY / Math.max(1, cnt);
          const k = Math.min(0.85, f * str * 0.55);
          fieldDx[idx] = snapDx[localIdx] * (1 - k) + avgX * k;
          fieldDy[idx] = snapDy[localIdx] * (1 - k) + avgY * k;
        } else {
          // Incremental source-pull displacement delta
          let ddx = 0;
          let ddy = 0;
          if (mode === 'push') {
            ddx = -stepDx * f * str * 1.15;
            ddy = -stepDy * f * str * 1.15;
          } else if (mode === 'expand') {
            ddx = -rx * f * str * 0.14;
            ddy = -ry * f * str * 0.14;
          } else if (mode === 'contract') {
            ddx = rx * f * str * 0.14;
            ddy = ry * f * str * 0.14;
          } else if (mode === 'twirl-cw' || mode === 'twirl-ccw') {
            // Backward-mapping: negate angle so pixels visually rotate CW for 'twirl-cw' and CCW for 'twirl-ccw'
            const sign = mode === 'twirl-cw' ? -1 : 1;
            const ang = sign * f * str * 0.22;
            const cos = Math.cos(ang);
            const sin = Math.sin(ang);
            const nrx = rx * cos - ry * sin;
            const nry = rx * sin + ry * cos;
            ddx = nrx - rx;
            ddy = nry - ry;
          } else if (mode === 'noise') {
            const amp = Math.max(1.5, noiseAmp + r * 0.04) * f * str;
            ddx = warpHashNoise(wx, wy, seedBase + s) * amp;
            ddy = warpHashNoise(wy, wx, seedBase + s + 17) * amp;
          }

          if (mode !== 'noise' && settings.warpNoise > 0) {
            const extra = noiseAmp * 0.15 * f * str;
            ddx += warpHashNoise(wx, wy, seedBase + s) * extra;
            ddy += warpHashNoise(wy, wx, seedBase + s + 31) * extra;
          }

          // Advect the existing displacement field so repeated push/twirl drags flow organically like PSP 8!
          const samplePx = Math.max(0, Math.min(bw - 1, px + ddx));
          const samplePy = Math.max(0, Math.min(bh - 1, py + ddy));
          const sx0 = Math.floor(samplePx);
          const sy0 = Math.floor(samplePy);
          const sx1 = Math.min(bw - 1, sx0 + 1);
          const sy1 = Math.min(bh - 1, sy0 + 1);
          const fx = samplePx - sx0;
          const fy = samplePy - sy0;
          const i00 = sy0 * bw + sx0;
          const i10 = sy0 * bw + sx1;
          const i01 = sy1 * bw + sx0;
          const i11 = sy1 * bw + sx1;
          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;

          const advDx = snapDx[i00] * w00 + snapDx[i10] * w10 + snapDx[i01] * w01 + snapDx[i11] * w11;
          const advDy = snapDy[i00] * w00 + snapDy[i10] * w10 + snapDy[i01] * w01 + snapDy[i11] * w11;

          fieldDx[idx] = advDx + ddx;
          fieldDy[idx] = advDy + ddy;
        }
      }
    }
  }

  if (dirtyX1 < dirtyX0 || dirtyY1 < dirtyY0) return;
  field.hasDeformation = true;

  // Render ONLY deformed pixels inside the dirty bounding box so pixels outside the brush circle are never overwritten
  const ctx = canvas.getContext('2d')!;
  const rw = dirtyX1 - dirtyX0 + 1;
  const rh = dirtyY1 - dirtyY0 + 1;
  const outImg = ctx.getImageData(dirtyX0, dirtyY0, rw, rh);
  const od = outImg.data;
  const bgRgb = hexToRgb(bgColorHex);

  for (let py = 0; py < rh; py++) {
    const wy = dirtyY0 + py;
    const rowOff = wy * w;
    for (let px = 0; px < rw; px++) {
      const wx = dirtyX0 + px;
      const idx = rowOff + wx;
      const dxVal = fieldDx[idx];
      const dyVal = fieldDy[idx];
      if (dxVal === 0 && dyVal === 0 && settings.warpMode !== 'unwarp') continue;
      const [rVal, gVal, bVal, aVal] = sampleBilinearRGBA(
        baseData,
        w,
        h,
        wx + dxVal,
        wy + dyVal,
        settings.warpEdgeMode,
        bgRgb
      );
      const oi = (py * rw + px) * 4;
      od[oi] = rVal;
      od[oi + 1] = gVal;
      od[oi + 2] = bVal;
      od[oi + 3] = aVal;
    }
  }
  ctx.putImageData(outImg, dirtyX0, dirtyY0);
}

// Fallback single-step warp helper (used if called without persistent WarpFieldState)
export function applyWarpStep(
  canvas: HTMLCanvasElement,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  settings: ToolSettings,
  bgColorHex = '#ffffff'
): void {
  const tempField = createWarpField(canvas, 'temp');
  applyWarpFieldStep(tempField, canvas, fromX, fromY, toX, toY, settings, bgColorHex);
}

// =========================================================================
// AUTHENTIC PSP 8 SCRATCH REMOVER TOOL (TRIPLE-BAND ORIENTED INPAINT HEAL)
// =========================================================================
export function applyScratchRemover(
  canvas: HTMLCanvasElement,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  scratchWidth: number,
  boxStyle: 'rect' | 'beveled'
): boolean {
  const w = canvas.width;
  const h = canvas.height;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 2) return false;

  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty;
  const ny = tx;

  const halfW = Math.max(2, scratchWidth / 2);
  const sampleBand = Math.max(3, Math.round(halfW * 0.65));
  const outerHalf = halfW + sampleBand + 2;

  // Compute bounding box around the oriented triple-strip box
  const corners = [
    { x: x0 - nx * outerHalf - tx * 4, y: y0 - ny * outerHalf - ty * 4 },
    { x: x0 + nx * outerHalf - tx * 4, y: y0 + ny * outerHalf - ty * 4 },
    { x: x1 - nx * outerHalf + tx * 4, y: y1 - ny * outerHalf + ty * 4 },
    { x: x1 + nx * outerHalf + tx * 4, y: y1 + ny * outerHalf + ty * 4 },
  ];
  const minX = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(...corners.map((c) => c.x))));
  const minY = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(...corners.map((c) => c.y))));
  if (maxX <= minX || maxY <= minY) return false;

  const ctx = canvas.getContext('2d')!;
  const fullImg = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(fullImg.data);
  const dst = fullImg.data;

  const sampleClean = (sx: number, sy: number): [number, number, number, number] => {
    const cx = Math.max(0, Math.min(w - 1, sx));
    const cy = Math.max(0, Math.min(h - 1, sy));
    const ix0 = Math.floor(cx);
    const iy0 = Math.floor(cy);
    const ix1 = Math.min(w - 1, ix0 + 1);
    const iy1 = Math.min(h - 1, iy0 + 1);
    const fx = cx - ix0;
    const fy = cy - iy0;
    const i00 = (iy0 * w + ix0) * 4;
    const i10 = (iy0 * w + ix1) * 4;
    const i01 = (iy1 * w + ix0) * 4;
    const i11 = (iy1 * w + ix1) * 4;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    return [
      src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11,
      src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11,
      src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11,
      src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11,
    ];
  };

  const bevelLen = boxStyle === 'beveled' ? Math.min(len * 0.25, halfW * 1.4) : 0;
  let changed = false;

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const rx = px - x0;
      const ry = py - y0;
      const u = rx * tx + ry * ty; // position along scratch
      if (u < 0 || u > len) continue;

      let effHalfW = halfW;
      if (bevelLen > 1) {
        if (u < bevelLen) effHalfW = halfW * (u / bevelLen);
        else if (u > len - bevelLen) effHalfW = halfW * ((len - u) / bevelLen);
      }
      if (effHalfW < 0.75) continue;

      const v = rx * nx + ry * ny; // perpendicular distance from scratch centerline
      const absV = Math.abs(v);
      if (absV > effHalfW + 1.5) continue;

      // Mirror-offset texture sampling from left and right clean outer strips
      const tNorm = Math.max(0, Math.min(1, (v + effHalfW) / (2 * effHalfW)));
      const smoothT = tNorm * tNorm * (3 - 2 * tNorm);

      // Left outer strip sample (preserving local pattern texture via mirrored offset)
      const leftDist = effHalfW + 1.5 + (tNorm * sampleBand * 0.7);
      const rightDist = effHalfW + 1.5 + ((1 - tNorm) * sampleBand * 0.7);

      const lx1 = x0 + u * tx - leftDist * nx;
      const ly1 = y0 + u * ty - leftDist * ny;
      const lx2 = x0 + u * tx - (effHalfW + 1.5 + sampleBand * 0.35) * nx;
      const ly2 = y0 + u * ty - (effHalfW + 1.5 + sampleBand * 0.35) * ny;

      const rx1 = x0 + u * tx + rightDist * nx;
      const ry1 = y0 + u * ty + rightDist * ny;
      const rx2 = x0 + u * tx + (effHalfW + 1.5 + sampleBand * 0.35) * nx;
      const ry2 = y0 + u * ty + (effHalfW + 1.5 + sampleBand * 0.35) * ny;

      const lA = sampleClean(lx1, ly1);
      const lB = sampleClean(lx2, ly2);
      const rA = sampleClean(rx1, ry1);
      const rB = sampleClean(rx2, ry2);

      // Blend texture-preserving point with smoothed outer band (65% texture / 35% smooth)
      const leftR = lA[0] * 0.65 + lB[0] * 0.35;
      const leftG = lA[1] * 0.65 + lB[1] * 0.35;
      const leftB = lA[2] * 0.65 + lB[2] * 0.35;
      const leftA = lA[3] * 0.65 + lB[3] * 0.35;

      const rightR = rA[0] * 0.65 + rB[0] * 0.35;
      const rightG = rA[1] * 0.65 + rB[1] * 0.35;
      const rightB = rA[2] * 0.65 + rB[2] * 0.35;
      const rightA = rA[3] * 0.65 + rB[3] * 0.35;

      const healedR = leftR * (1 - smoothT) + rightR * smoothT;
      const healedG = leftG * (1 - smoothT) + rightG * smoothT;
      const healedB = leftB * (1 - smoothT) + rightB * smoothT;
      const healedA = leftA * (1 - smoothT) + rightA * smoothT;

      // Soft 1.5px feather on the outer edge of the inner box so seam is invisible
      let edgeAlpha = 1;
      if (absV > effHalfW - 0.5) {
        edgeAlpha = Math.max(0, Math.min(1, (effHalfW + 1.5 - absV) / 2));
      }
      if (u < 2) edgeAlpha *= u / 2;
      if (u > len - 2) edgeAlpha *= (len - u) / 2;

      const idx = (py * w + px) * 4;
      dst[idx] = clamp255(src[idx] * (1 - edgeAlpha) + healedR * edgeAlpha);
      dst[idx + 1] = clamp255(src[idx + 1] * (1 - edgeAlpha) + healedG * edgeAlpha);
      dst[idx + 2] = clamp255(src[idx + 2] * (1 - edgeAlpha) + healedB * edgeAlpha);
      dst[idx + 3] = clamp255(src[idx + 3] * (1 - edgeAlpha) + healedA * edgeAlpha);
      changed = true;
    }
  }

  if (changed) {
    ctx.putImageData(fullImg, 0, 0);
  }
  return changed;
}

export function applySmudgeStep(
  canvas: HTMLCanvasElement,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  settings: ToolSettings
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const r = Math.max(3, Math.round(settings.brushSize / 2));
  const str = Math.max(0.1, (settings.retouchStrength / 100) * 0.65);

  const sx0 = Math.max(0, Math.floor(fromX - r));
  const sy0 = Math.max(0, Math.floor(fromY - r));
  const sw = Math.min(w - sx0, r * 2);
  const sh = Math.min(h - sy0, r * 2);
  if (sw < 2 || sh < 2) return;

  const sample = document.createElement('canvas');
  sample.width = sw;
  sample.height = sh;
  const sctx = sample.getContext('2d')!;
  sctx.save();
  sctx.beginPath();
  sctx.arc(sw / 2, sh / 2, Math.min(sw, sh) / 2, 0, Math.PI * 2);
  sctx.clip();
  sctx.drawImage(canvas, sx0, sy0, sw, sh, 0, 0, sw, sh);
  sctx.restore();

  ctx.save();
  ctx.globalAlpha = str;
  ctx.drawImage(sample, Math.round(toX - sw / 2), Math.round(toY - sh / 2));
  ctx.restore();
}

export function strokeLineSegment(
  sc: StrokeContext,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  const ctx = sc.targetCanvas.getContext('2d')!;
  const dist = Math.hypot(x1 - x0, y1 - y0);

  if (sc.tool === 'warp') {
    applyWarpStep(sc.targetCanvas, x0, y0, x1, y1, sc.settings);
    return;
  }
  if (sc.tool === 'smudge') {
    applySmudgeStep(sc.targetCanvas, x0, y0, x1, y1, sc.settings);
    return;
  }

  // Crisp 1px..Npx non-antialiased pixel pencil
  if (sc.tool === 'pencil') {
    const color = sc.useBackgroundColor ? sc.materials.background.color : sc.materials.foreground.color;
    const sz = Math.max(1, Math.round(sc.settings.brushSize));
    const steps = Math.max(1, Math.ceil(dist));
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = sc.settings.brushOpacity / 100;
    if (sc.lockedAlpha) ctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.floor(x0 + (x1 - x0) * t - sz / 2);
      const py = Math.floor(y0 + (y1 - y0) * t - sz / 2);
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();
    return;
  }

  const spacing = Math.max(1, (sc.settings.brushSize * sc.settings.brushStep) / 100);
  const steps = Math.max(1, Math.ceil(dist / spacing));

  const isPixelTool =
    sc.tool === 'lighten-darken' ||
    sc.tool === 'dodge-burn' ||
    sc.tool === 'soften-sharpen' ||
    sc.tool === 'saturation' ||
    sc.tool === 'red-eye' ||
    sc.tool === 'color-replacer' ||
    sc.tool === 'bg-eraser' ||
    sc.tool === 'clone';

  if (isPixelTool) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      applyPixelBrushDab(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, sc);
    }
    return;
  }

  // Brush, Airbrush, Eraser
  const color = sc.useBackgroundColor ? sc.materials.background.color : sc.materials.foreground.color;
  const op =
    sc.tool === 'airbrush'
      ? (sc.settings.brushOpacity / 100) * (sc.settings.brushDensity / 100)
      : sc.settings.brushOpacity / 100;

  ctx.save();
  if (sc.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
  } else if (sc.lockedAlpha) {
    ctx.globalCompositeOperation = 'source-atop';
  } else {
    ctx.globalCompositeOperation = blendModeToComposite(sc.settings.brushBlendMode);
  }

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    drawBrushDab(
      ctx,
      x0 + (x1 - x0) * t,
      y0 + (y1 - y0) * t,
      sc.settings.brushSize,
      sc.settings.brushHardness,
      Math.min(1, op),
      sc.settings.brushShape,
      sc.tool === 'eraser' ? '#000000' : color,
      sc.tool === 'airbrush'
    );
  }
  ctx.restore();
}

export function paintAiMaskSegment(
  mask: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  brushSize: number,
  erase: boolean,
  opacityPct = 100,
  baseMask?: Uint8Array | null,
  strokeVisited?: Uint8Array | null
): void {
  const r = Math.max(2, brushSize / 2);
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, r * 0.35)));
  const rSq = r * r;
  const deltaVal = Math.max(1, Math.min(255, Math.round((opacityPct / 100) * 255)));

  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(w - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= rSq) {
          const idx = row + x;
          if (erase) {
            mask[idx] = 0;
          } else if (baseMask && strokeVisited) {
            if (!strokeVisited[idx]) {
              strokeVisited[idx] = 1;
              mask[idx] = Math.min(255, baseMask[idx] + deltaVal);
            }
          } else {
            mask[idx] = Math.min(255, mask[idx] + deltaVal);
          }
        }
      }
    }
  }
}

export function applyFloodFill(
  targetCanvas: HTMLCanvasElement,
  sampleCanvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  materials: MaterialState,
  settings: ToolSettings,
  useBackground: boolean,
  selection: SelectionState | null,
  layerOffsetX: number,
  layerOffsetY: number
): boolean {
  const w = targetCanvas.width;
  const h = targetCanvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;

  const sctx = sampleCanvas.getContext('2d')!;
  const sData = sctx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
  const sw = sampleCanvas.width;
  const sh = sampleCanvas.height;
  const sampleX = Math.min(sw - 1, Math.max(0, sx + layerOffsetX));
  const sampleY = Math.min(sh - 1, Math.max(0, sy + layerOffsetY));
  const si = (sampleY * sw + sampleX) * 4;
  const tr = sData[si], tg = sData[si + 1], tb = sData[si + 2], ta = sData[si + 3];

  const tolSq = settings.fillTolerance * settings.fillTolerance * 3.8;
  const visited = new Uint8Array(w * h);
  const region = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let top = 0;
  stack[top++] = sy * w + sx;
  visited[sy * w + sx] = 1;

  while (top > 0) {
    const pos = stack[--top];
    const x = pos % w;
    const y = (pos - x) / w;

    if (selection) {
      const dx = x + layerOffsetX;
      const dy = y + layerOffsetY;
      if (dx < 0 || dy < 0 || dx >= selection.width || dy >= selection.height) continue;
      if (selection.mask[dy * selection.width + dx] < 16) continue;
    }

    const qx = Math.min(sw - 1, Math.max(0, x + layerOffsetX));
    const qy = Math.min(sh - 1, Math.max(0, y + layerOffsetY));
    const qi = (qy * sw + qx) * 4;
    const dr = sData[qi] - tr;
    const dg = sData[qi + 1] - tg;
    const db = sData[qi + 2] - tb;
    const da = sData[qi + 3] - ta;
    if (dr * dr + dg * dg + db * db + da * da * 0.5 > tolSq) continue;

    region[pos] = 1;
    if (x > 0 && !visited[pos - 1]) { visited[pos - 1] = 1; stack[top++] = pos - 1; }
    if (x < w - 1 && !visited[pos + 1]) { visited[pos + 1] = 1; stack[top++] = pos + 1; }
    if (y > 0 && !visited[pos - w]) { visited[pos - w] = 1; stack[top++] = pos - w; }
    if (y < h - 1 && !visited[pos + w]) { visited[pos + w] = 1; stack[top++] = pos + w; }
  }

  // Render desired fill style onto a scratch buffer
  const fillCanvas = document.createElement('canvas');
  fillCanvas.width = w;
  fillCanvas.height = h;
  const fctx = fillCanvas.getContext('2d')!;
  const slot = useBackground ? materials.background : materials.foreground;
  const other = useBackground ? materials.foreground.color : materials.background.color;

  if (settings.fillType === 'linear') {
    const g = fctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, slot.color);
    g.addColorStop(1, other);
    fctx.fillStyle = g;
  } else if (settings.fillType === 'radial') {
    const g = fctx.createRadialGradient(sx, sy, 2, sx, sy, Math.hypot(w, h) * 0.55);
    g.addColorStop(0, slot.color);
    g.addColorStop(1, other);
    fctx.fillStyle = g;
  } else {
    fctx.fillStyle = buildMaterialStyle(fctx, slot, w, h, other);
  }
  fctx.fillRect(0, 0, w, h);

  const fillImg = fctx.getImageData(0, 0, w, h).data;
  const tctx = targetCanvas.getContext('2d')!;
  const tImg = tctx.getImageData(0, 0, w, h);
  const td = tImg.data;
  const op = settings.fillOpacity / 100;

  for (let i = 0; i < w * h; i++) {
    if (!region[i]) continue;
    const idx = i * 4;
    let a = op * (fillImg[idx + 3] / 255);
    if (selection) {
      const x = i % w;
      const y = (i - x) / w;
      const dx = x + layerOffsetX;
      const dy = y + layerOffsetY;
      a *= selection.mask[dy * selection.width + dx] / 255;
    }
    const inv = 1 - a;
    td[idx] = clamp255(td[idx] * inv + fillImg[idx] * a);
    td[idx + 1] = clamp255(td[idx + 1] * inv + fillImg[idx + 1] * a);
    td[idx + 2] = clamp255(td[idx + 2] * inv + fillImg[idx + 2] * a);
    td[idx + 3] = clamp255(Math.max(td[idx + 3], a * 255));
  }
  tctx.putImageData(tImg, 0, 0);
  return true;
}

export function drawInteractiveGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  materials: MaterialState,
  settings: ToolSettings
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const c1 = settings.gradientReverse ? materials.background.color : materials.foreground.color;
  const c2 = settings.gradientReverse ? materials.foreground.color : materials.background.color;

  ctx.save();
  ctx.globalAlpha = settings.fillOpacity / 100;

  if (settings.gradientKind === 'radial') {
    const r = Math.max(2, Math.hypot(x1 - x0, y1 - y0));
    const g = ctx.createRadialGradient(x0, y0, 0, x0, y0, r);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
  } else if (settings.gradientKind === 'conic' && typeof ctx.createConicGradient === 'function') {
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const g = ctx.createConicGradient(ang, x0, y0);
    g.addColorStop(0, c1);
    g.addColorStop(0.5, c2);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function drawPresetShape(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  materials: MaterialState,
  settings: ToolSettings
): void {
  ctx.save();
  ctx.lineWidth = settings.shapeStrokeWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (settings.shapeDash === 'dashed') ctx.setLineDash([10, 6]);
  else if (settings.shapeDash === 'dotted') ctx.setLineDash([2, 6]);

  const rx = Math.min(x0, x1);
  const ry = Math.min(y0, y1);
  const rw = Math.abs(x1 - x0);
  const rh = Math.abs(y1 - y0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;

  ctx.beginPath();
  switch (settings.shapeKind) {
    case 'rect':
      ctx.rect(rx, ry, rw, rh);
      break;
    case 'round-rect': {
      const r = Math.min(18, rw / 4, rh / 4);
      ctx.moveTo(rx + r, ry);
      ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, r);
      ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
      ctx.arcTo(rx, ry + rh, rx, ry, r);
      ctx.arcTo(rx, ry, rx + rw, ry, r);
      ctx.closePath();
      break;
    }
    case 'ellipse':
      ctx.ellipse(cx, cy, Math.max(1, rw / 2), Math.max(1, rh / 2), 0, 0, Math.PI * 2);
      break;
    case 'line':
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      break;
    case 'arrow': {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const head = Math.max(12, settings.shapeStrokeWidth * 3.5);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(ang - Math.PI / 6), y1 - head * Math.sin(ang - Math.PI / 6));
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(ang + Math.PI / 6), y1 - head * Math.sin(ang + Math.PI / 6));
      break;
    }
    case 'polygon': {
      const sides = Math.max(3, Math.min(12, settings.shapeSides));
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * (rw / 2);
        const py = cy + Math.sin(a) * (rh / 2);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'star': {
      const pts = Math.max(4, Math.min(12, settings.shapeSides));
      for (let i = 0; i < pts * 2; i++) {
        const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
        const factor = i % 2 === 0 ? 1 : 0.42;
        const px = cx + Math.cos(a) * (rw / 2) * factor;
        const py = cy + Math.sin(a) * (rh / 2) * factor;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
  }

  if (
    settings.shapeFill &&
    settings.shapeKind !== 'line' &&
    settings.shapeKind !== 'arrow' &&
    materials.background.type !== 'none'
  ) {
    ctx.fillStyle = buildMaterialStyle(ctx, materials.background, ctx.canvas.width, ctx.canvas.height, materials.foreground.color);
    ctx.fill();
  }
  if (settings.shapeStroke && materials.foreground.type !== 'none') {
    ctx.strokeStyle = buildMaterialStyle(ctx, materials.foreground, ctx.canvas.width, ctx.canvas.height, materials.background.color);
    ctx.stroke();
  }
  ctx.restore();
}
