import { SelectionOp, SelectionState } from '../types/editor';
import { dilateOrErodeMask, featherMask } from './maskUtils';

export function computeSelectionBounds(
  mask: Uint8Array,
  width: number,
  height: number
): { x: number; y: number; w: number; h: number } | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x] > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function combineMasks(
  incoming: Uint8Array,
  width: number,
  height: number,
  op: SelectionOp,
  existing: SelectionState | null,
  feather = 0
): SelectionState | null {
  const feath = feather > 0 ? featherMask(incoming, width, height, feather) : incoming;
  const out = new Uint8Array(width * height);

  if (op === 'replace' || !existing || existing.width !== width || existing.height !== height) {
    out.set(feath);
  } else if (op === 'add') {
    const prev = existing.mask;
    for (let i = 0; i < out.length; i++) {
      out[i] = Math.min(255, prev[i] + feath[i]);
    }
  } else if (op === 'subtract') {
    const prev = existing.mask;
    for (let i = 0; i < out.length; i++) {
      out[i] = Math.max(0, prev[i] - feath[i]);
    }
  }

  const bounds = computeSelectionBounds(out, width, height);
  if (!bounds) return null;
  return { mask: out, width, height, bounds };
}

export function createRectSelection(
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  feather: number,
  op: SelectionOp,
  existing: SelectionState | null
): SelectionState | null {
  const rx1 = Math.max(0, Math.min(width, Math.round(Math.min(x1, x2))));
  const ry1 = Math.max(0, Math.min(height, Math.round(Math.min(y1, y2))));
  const rx2 = Math.max(0, Math.min(width, Math.round(Math.max(x1, x2))));
  const ry2 = Math.max(0, Math.min(height, Math.round(Math.max(y1, y2))));
  if (rx2 - rx1 < 1 || ry2 - ry1 < 1) return op === 'replace' ? null : existing;

  const mask = new Uint8Array(width * height);
  for (let y = ry1; y < ry2; y++) {
    const row = y * width;
    for (let x = rx1; x < rx2; x++) {
      mask[row + x] = 255;
    }
  }
  return combineMasks(mask, width, height, op, existing, feather);
}

export function createEllipseSelection(
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  feather: number,
  op: SelectionOp,
  existing: SelectionState | null
): SelectionState | null {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rx = Math.abs(x2 - x1) / 2;
  const ry = Math.abs(y2 - y1) / 2;
  if (rx < 1 || ry < 1) return op === 'replace' ? null : existing;

  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  const img = ctx.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = img[i * 4 + 3];
  }
  return combineMasks(mask, width, height, op, existing, feather);
}

export function createPolygonSelection(
  width: number,
  height: number,
  points: { x: number; y: number }[],
  feather: number,
  op: SelectionOp,
  existing: SelectionState | null
): SelectionState | null {
  if (points.length < 3) return op === 'replace' ? null : existing;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
  ctx.fill();

  const img = ctx.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = img[i * 4 + 3];
  }
  return combineMasks(mask, width, height, op, existing, feather);
}

export function createMagicWandSelection(
  sourceCanvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  tolerance: number,
  contiguous: boolean,
  feather: number,
  op: SelectionOp,
  existing: SelectionState | null
): SelectionState | null {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return existing;

  const data = sourceCanvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  const si = (sy * width + sx) * 4;
  const tr = data[si];
  const tg = data[si + 1];
  const tb = data[si + 2];
  const ta = data[si + 3];

  const tolSq = tolerance * tolerance * 3.5;
  const matches = (idx: number) => {
    const dr = data[idx] - tr;
    const dg = data[idx + 1] - tg;
    const db = data[idx + 2] - tb;
    const da = data[idx + 3] - ta;
    return dr * dr + dg * dg + db * db + da * da * 0.5 <= tolSq;
  };

  const mask = new Uint8Array(width * height);

  if (!contiguous) {
    for (let i = 0; i < width * height; i++) {
      if (matches(i * 4)) mask[i] = 255;
    }
  } else {
    const visited = new Uint8Array(width * height);
    const stack = new Int32Array(width * height);
    let top = 0;
    const startPos = sy * width + sx;
    stack[top++] = startPos;
    visited[startPos] = 1;

    while (top > 0) {
      const pos = stack[--top];
      if (!matches(pos * 4)) continue;
      mask[pos] = 255;
      const x = pos % width;
      const y = (pos - x) / width;

      if (x > 0) {
        const np = pos - 1;
        if (!visited[np]) {
          visited[np] = 1;
          stack[top++] = np;
        }
      }
      if (x < width - 1) {
        const np = pos + 1;
        if (!visited[np]) {
          visited[np] = 1;
          stack[top++] = np;
        }
      }
      if (y > 0) {
        const np = pos - width;
        if (!visited[np]) {
          visited[np] = 1;
          stack[top++] = np;
        }
      }
      if (y < height - 1) {
        const np = pos + width;
        if (!visited[np]) {
          visited[np] = 1;
          stack[top++] = np;
        }
      }
    }
  }

  return combineMasks(mask, width, height, op, existing, feather);
}

export function selectAllMask(width: number, height: number): SelectionState {
  const mask = new Uint8Array(width * height);
  mask.fill(255);
  return { mask, width, height, bounds: { x: 0, y: 0, w: width, h: height } };
}

export function invertSelectionMask(sel: SelectionState | null, width: number, height: number): SelectionState | null {
  if (!sel) return selectAllMask(width, height);
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = 255 - sel.mask[i];
  }
  const bounds = computeSelectionBounds(out, width, height);
  return bounds ? { mask: out, width, height, bounds } : null;
}

export function modifySelectionMask(
  sel: SelectionState,
  action: 'expand' | 'contract' | 'feather' | 'border',
  amount: number
): SelectionState | null {
  let next: Uint8Array;
  if (action === 'expand') {
    next = dilateOrErodeMask(sel.mask, sel.width, sel.height, Math.abs(amount));
  } else if (action === 'contract') {
    next = dilateOrErodeMask(sel.mask, sel.width, sel.height, -Math.abs(amount));
  } else if (action === 'feather') {
    next = featherMask(sel.mask, sel.width, sel.height, Math.abs(amount));
  } else {
    // border
    const half = Math.max(1, Math.round(amount / 2));
    const outer = dilateOrErodeMask(sel.mask, sel.width, sel.height, half);
    const inner = dilateOrErodeMask(sel.mask, sel.width, sel.height, -half);
    next = new Uint8Array(sel.mask.length);
    for (let i = 0; i < next.length; i++) {
      next[i] = Math.max(0, outer[i] - inner[i]);
    }
  }
  const bounds = computeSelectionBounds(next, sel.width, sel.height);
  return bounds ? { mask: next, width: sel.width, height: sel.height, bounds } : null;
}

/**
 * Clips modified pixel buffer against original buffer using the active selection mask
 * (so filters, brushes, and fills respect feathered selections accurately).
 */
export function blendWithSelectionMask(
  original: ImageData,
  modified: ImageData,
  selection: SelectionState | null,
  layerOffsetX = 0,
  layerOffsetY = 0
): ImageData {
  if (!selection) return modified;
  const w = original.width;
  const h = original.height;
  const out = new ImageData(new Uint8ClampedArray(original.data), w, h);
  const od = out.data;
  const md = modified.data;
  const sm = selection.mask;
  const sw = selection.width;
  const sh = selection.height;

  for (let y = 0; y < h; y++) {
    const docY = y + layerOffsetY;
    if (docY < 0 || docY >= sh) continue;
    const sRow = docY * sw;
    const lRow = y * w;
    for (let x = 0; x < w; x++) {
      const docX = x + layerOffsetX;
      if (docX < 0 || docX >= sw) continue;
      const mv = sm[sRow + docX];
      if (mv === 0) continue;
      const idx = (lRow + x) * 4;
      if (mv === 255) {
        od[idx] = md[idx];
        od[idx + 1] = md[idx + 1];
        od[idx + 2] = md[idx + 2];
        od[idx + 3] = md[idx + 3];
      } else {
        const t = mv / 255;
        const inv = 1 - t;
        od[idx] = Math.round(od[idx] * inv + md[idx] * t);
        od[idx + 1] = Math.round(od[idx + 1] * inv + md[idx + 1] * t);
        od[idx + 2] = Math.round(od[idx + 2] * inv + md[idx + 2] * t);
        od[idx + 3] = Math.round(od[idx + 3] * inv + md[idx + 3] * t);
      }
    }
  }
  return out;
}

/**
 * Precomputes boundary pixels for marching ants rendering.
 */
export function computeMarchingAntsEdges(sel: SelectionState): Int32Array {
  const { mask, width, height, bounds } = sel;
  if (!bounds) return new Int32Array(0);
  const coords: number[] = [];
  const x0 = Math.max(0, bounds.x);
  const y0 = Math.max(0, bounds.y);
  const x1 = Math.min(width - 1, bounds.x + bounds.w - 1);
  const y1 = Math.min(height - 1, bounds.y + bounds.h - 1);

  for (let y = y0; y <= y1; y++) {
    const row = y * width;
    for (let x = x0; x <= x1; x++) {
      if (mask[row + x] < 128) continue;
      const left = x === 0 ? 0 : mask[row + x - 1];
      const right = x === width - 1 ? 0 : mask[row + x + 1];
      const top = y === 0 ? 0 : mask[row - width + x];
      const bottom = y === height - 1 ? 0 : mask[row + width + x];
      if (left < 128 || right < 128 || top < 128 || bottom < 128) {
        coords.push(x, y);
      }
    }
  }
  return new Int32Array(coords);
}
