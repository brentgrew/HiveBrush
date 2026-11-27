import { DetectedObjectSegment } from '../types/editor';

const SEGMENT_PALETTE = [
  '#00e5ff',
  '#ff4dff',
  '#39ff88',
  '#ffbe0b',
  '#ff5c77',
  '#7c6bff',
  '#00f5d4',
  '#ff9f1c',
  '#64dfdf',
  '#c77dff',
  '#80ed99',
  '#ff70a6',
];

/**
 * Extracts clean, ordered closed boundary polylines from a binary mask.
 * Uses marching-grid directed unit boundary edges stitched into closed loops
 * and lightly smoothed for crisp visual contour tracing.
 */
export function traceMaskContours(
  mask: Uint8Array,
  width: number,
  height: number,
  bounds: { x: number; y: number; w: number; h: number }
): Float32Array[] {
  const maxDim = Math.max(bounds.w, bounds.h);
  const step = maxDim > 1400 ? 3 : maxDim > 700 ? 2 : 1;

  const gx0 = Math.max(0, Math.floor(bounds.x / step) - 1);
  const gy0 = Math.max(0, Math.floor(bounds.y / step) - 1);
  const gx1 = Math.min(Math.ceil(width / step), Math.ceil((bounds.x + bounds.w) / step) + 1);
  const gy1 = Math.min(Math.ceil(height / step), Math.ceil((bounds.y + bounds.h) / step) + 1);
  const gw = gx1 - gx0;
  const gh = gy1 - gy0;
  if (gw <= 0 || gh <= 0) return [];

  const grid = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    const py = Math.min(height - 1, (gy + gy0) * step);
    const mRow = py * width;
    const gRow = gy * gw;
    for (let gx = 0; gx < gw; gx++) {
      const px = Math.min(width - 1, (gx + gx0) * step);
      grid[gRow + gx] = mask[mRow + px] >= 128 ? 1 : 0;
    }
  }

  const vw = gw + 1;
  const outEdges = new Map<number, number[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const u = y1 * vw + x1;
    const v = y2 * vw + x2;
    const arr = outEdges.get(u);
    if (arr) arr.push(v);
    else outEdges.set(u, [v]);
  };

  for (let gy = 0; gy < gh; gy++) {
    const gRow = gy * gw;
    for (let gx = 0; gx < gw; gx++) {
      if (grid[gRow + gx] === 0) continue;
      if (gy === 0 || grid[(gy - 1) * gw + gx] === 0) {
        addEdge(gx, gy, gx + 1, gy);
      }
      if (gx === gw - 1 || grid[gRow + gx + 1] === 0) {
        addEdge(gx + 1, gy, gx + 1, gy + 1);
      }
      if (gy === gh - 1 || grid[(gy + 1) * gw + gx] === 0) {
        addEdge(gx + 1, gy + 1, gx, gy + 1);
      }
      if (gx === 0 || grid[gRow + gx - 1] === 0) {
        addEdge(gx, gy + 1, gx, gy);
      }
    }
  }

  const contours: Float32Array[] = [];

  for (const [startU, edges] of outEdges.entries()) {
    while (edges.length > 0) {
      const ptsX: number[] = [];
      const ptsY: number[] = [];
      let curr = startU;
      let safety = 0;
      const maxIter = gw * gh * 4 + 16;

      while (safety++ < maxIter) {
        const cx = ((curr % vw) + gx0) * step;
        const cy = (Math.floor(curr / vw) + gy0) * step;
        ptsX.push(Math.min(width, Math.max(0, cx)));
        ptsY.push(Math.min(height, Math.max(0, cy)));

        const nextList = outEdges.get(curr);
        if (!nextList || nextList.length === 0) break;
        const nextV = nextList.pop()!;
        curr = nextV;
        if (curr === startU) break;
      }

      if (ptsX.length >= 8) {
        const simpX: number[] = [ptsX[0]];
        const simpY: number[] = [ptsY[0]];
        for (let i = 1; i < ptsX.length; i++) {
          const dx = ptsX[i] - simpX[simpX.length - 1];
          const dy = ptsY[i] - simpY[simpY.length - 1];
          if (dx * dx + dy * dy >= 4) {
            simpX.push(ptsX[i]);
            simpY.push(ptsY[i]);
          }
        }
        const n = simpX.length;
        if (n >= 4) {
          const flat = new Float32Array(n * 2);
          for (let i = 0; i < n; i++) {
            const prev = (i - 1 + n) % n;
            const next = (i + 1) % n;
            flat[i * 2] = simpX[prev] * 0.2 + simpX[i] * 0.6 + simpX[next] * 0.2;
            flat[i * 2 + 1] = simpY[prev] * 0.2 + simpY[i] * 0.6 + simpY[next] * 0.2;
          }
          contours.push(flat);
        }
      }
    }
  }

  return contours;
}

class DisjointSet {
  parent: Int32Array;
  size: Int32Array;
  threshold: Float32Array;

  constructor(n: number, k: number) {
    this.parent = new Int32Array(n);
    this.size = new Int32Array(n);
    this.threshold = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.parent[i] = i;
      this.size[i] = 1;
      this.threshold[i] = k;
    }
  }

  find(x: number): number {
    let r = x;
    while (this.parent[r] !== r) r = this.parent[r];
    let c = x;
    while (c !== r) {
      const nxt = this.parent[c];
      this.parent[c] = r;
      c = nxt;
    }
    return r;
  }

  union(a: number, b: number, weight: number, k: number): void {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return;
    if (weight <= this.threshold[ra] && weight <= this.threshold[rb]) {
      if (this.size[ra] < this.size[rb]) {
        const t = ra;
        ra = rb;
        rb = t;
      }
      this.parent[rb] = ra;
      this.size[ra] += this.size[rb];
      this.threshold[ra] = weight + k / this.size[ra];
    }
  }

  forceMerge(a: number, b: number): void {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return;
    if (this.size[ra] < this.size[rb]) {
      const t = ra;
      ra = rb;
      rb = t;
    }
    this.parent[rb] = ra;
    this.size[ra] += this.size[rb];
  }
}

function describeRegionColorAndKind(
  avgR: number,
  avgG: number,
  avgB: number,
  touchesTop: boolean,
  touchesBorder: boolean,
  relArea: number,
  aspect: number
): string {
  const r = avgR / 255;
  const g = avgG / 255;
  const b = avgB / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }

  // Helpful natural-scene heuristics + descriptive color-region naming
  if (touchesTop && relArea > 0.08 && h >= 185 && h <= 250 && s > 0.14 && l > 0.25) {
    return 'Sky';
  }
  if (!touchesBorder && h >= 8 && h <= 36 && s >= 0.18 && s <= 0.68 && l >= 0.28 && l <= 0.82 && relArea < 0.35) {
    return 'Skin / Subject';
  }
  if (h >= 75 && h <= 155 && s > 0.2 && l > 0.14 && l < 0.72 && relArea > 0.02) {
    return 'Foliage / Green';
  }

  let tone = '';
  if (s < 0.11) {
    if (l > 0.86) tone = 'Bright White';
    else if (l > 0.62) tone = 'Light Gray';
    else if (l > 0.32) tone = 'Mid Gray';
    else if (l > 0.12) tone = 'Charcoal';
    else tone = 'Dark Shadow';
  } else {
    const adj = l > 0.74 ? 'Light ' : l < 0.24 ? 'Dark ' : '';
    let hueName = 'Red';
    if (h >= 16 && h < 42) hueName = l < 0.42 ? 'Brown' : 'Orange';
    else if (h >= 42 && h < 70) hueName = 'Gold';
    else if (h >= 70 && h < 160) hueName = 'Green';
    else if (h >= 160 && h < 198) hueName = 'Teal';
    else if (h >= 198 && h < 252) hueName = 'Blue';
    else if (h >= 252 && h < 292) hueName = 'Purple';
    else if (h >= 292 && h < 338) hueName = 'Pink';
    tone = `${adj}${hueName}`;
  }

  const role = touchesBorder && relArea > 0.22 ? 'Backdrop' : aspect > 2.6 || aspect < 0.38 ? 'Feature' : 'Object';
  return `${tone} ${role}`;
}

/**
 * 100% Pure TypeScript Edge-Preserving Graph Segmentation (Felzenszwalb-Huttenlocher):
 * - Runs in ~15–40 ms on CPU
 * - Uses ZERO GPU / VRAM, ZERO network downloads, and NEVER touches SwarmUI!
 * - Traces crisp closed contours around distinct objects & regions for hover reveal and 1-click masking.
 */
export async function detectObjectsInCanvas(
  compositeCanvas: HTMLCanvasElement,
  options?: {
    onStatus?: (msg: string) => void;
  }
): Promise<DetectedObjectSegment[]> {
  const docW = compositeCanvas.width;
  const docH = compositeCanvas.height;
  if (docW < 4 || docH < 4) return [];

  const t0 = performance.now();
  options?.onStatus?.('Tracing objects locally (0 VRAM, no AI model needed)...');

  // Work on a crisp ~340px analysis grid for sub-35ms graph segmentation + smooth edge boundaries
  const maxWorkDim = 340;
  const scale = Math.min(1, maxWorkDim / Math.max(docW, docH));
  const sw = Math.max(16, Math.round(docW * scale));
  const sh = Math.max(16, Math.round(docH * scale));
  const n = sw * sh;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = sw;
  workCanvas.height = sh;
  const wctx = workCanvas.getContext('2d')!;
  wctx.drawImage(compositeCanvas, 0, 0, sw, sh);
  const raw = wctx.getImageData(0, 0, sw, sh).data;

  // Light 3x3 bilateral-like edge-preserving smooth so texture noise merges while object edges stay razor sharp
  const smR = new Float32Array(n);
  const smG = new Float32Array(n);
  const smB = new Float32Array(n);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const ci = (y * sw + x) * 4;
      const cr = raw[ci];
      const cg = raw[ci + 1];
      const cb = raw[ci + 2];
      let wr = cr * 2;
      let wg = cg * 2;
      let wb = cb * 2;
      let wSum = 2;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= sh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= sw) continue;
          const ni = (ny * sw + nx) * 4;
          const dr = raw[ni] - cr;
          const dg = raw[ni + 1] - cg;
          const db = raw[ni + 2] - cb;
          const distSq = dr * dr + dg * dg + db * db;
          if (distSq < 1800) {
            const w = distSq < 400 ? 1.0 : 0.45;
            wr += raw[ni] * w;
            wg += raw[ni + 1] * w;
            wb += raw[ni + 2] * w;
            wSum += w;
          }
        }
      }
      const p = y * sw + x;
      smR[p] = wr / wSum;
      smG[p] = wg / wSum;
      smB[p] = wb / wSum;
    }
  }

  // Build 8-connected pixel graph edges and bucket-sort by perceptual color difference (O(N) linear time!)
  const maxEdges = n * 4;
  const edgeA = new Int32Array(maxEdges);
  const edgeB = new Int32Array(maxEdges);
  const edgeW = new Uint16Array(maxEdges);
  let edgeCount = 0;
  const MAX_BUCKET = 512;
  const bucketCounts = new Int32Array(MAX_BUCKET);

  const colorDiff = (p1: number, p2: number): number => {
    const dr = smR[p1] - smR[p2];
    const dg = smG[p1] - smG[p2];
    const db = smB[p1] - smB[p2];
    // Perceptually weighted Euclidean RGB distance
    const dist = Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11) * 2;
    return Math.min(MAX_BUCKET - 1, Math.max(0, Math.round(dist)));
  };

  for (let y = 0; y < sh; y++) {
    const row = y * sw;
    for (let x = 0; x < sw; x++) {
      const p = row + x;
      if (x + 1 < sw) {
        const q = p + 1;
        const w = colorDiff(p, q);
        edgeA[edgeCount] = p;
        edgeB[edgeCount] = q;
        edgeW[edgeCount] = w;
        bucketCounts[w]++;
        edgeCount++;
      }
      if (y + 1 < sh) {
        const q = p + sw;
        const w = colorDiff(p, q);
        edgeA[edgeCount] = p;
        edgeB[edgeCount] = q;
        edgeW[edgeCount] = w;
        bucketCounts[w]++;
        edgeCount++;
      }
      if (x + 1 < sw && y + 1 < sh) {
        const q = p + sw + 1;
        const w = colorDiff(p, q);
        edgeA[edgeCount] = p;
        edgeB[edgeCount] = q;
        edgeW[edgeCount] = w;
        bucketCounts[w]++;
        edgeCount++;
      }
      if (x > 0 && y + 1 < sh) {
        const q = p + sw - 1;
        const w = colorDiff(p, q);
        edgeA[edgeCount] = p;
        edgeB[edgeCount] = q;
        edgeW[edgeCount] = w;
        bucketCounts[w]++;
        edgeCount++;
      }
    }
  }

  const bucketOffsets = new Int32Array(MAX_BUCKET);
  let running = 0;
  for (let b = 0; b < MAX_BUCKET; b++) {
    bucketOffsets[b] = running;
    running += bucketCounts[b];
  }
  const sortedIdx = new Int32Array(edgeCount);
  for (let i = 0; i < edgeCount; i++) {
    const w = edgeW[i];
    sortedIdx[bucketOffsets[w]++] = i;
  }

  // Felzenszwalb-Huttenlocher adaptive region merging
  const kParam = Math.max(140, Math.round(n * 0.0042));
  const minRegionSize = Math.max(48, Math.round(n * 0.0045));
  const ds = new DisjointSet(n, kParam);

  for (let i = 0; i < edgeCount; i++) {
    const e = sortedIdx[i];
    ds.union(edgeA[e], edgeB[e], edgeW[e], kParam);
  }

  // Merge tiny sub-fragments into their closest color neighbor
  for (let i = 0; i < edgeCount; i++) {
    const e = sortedIdx[i];
    const ra = ds.find(edgeA[e]);
    const rb = ds.find(edgeB[e]);
    if (ra !== rb && (ds.size[ra] < minRegionSize || ds.size[rb] < minRegionSize)) {
      ds.forceMerge(ra, rb);
    }
  }

  // Collect distinct connected regions and compute statistics
  interface RegionStats {
    root: number;
    count: number;
    sumR: number;
    sumG: number;
    sumB: number;
    sumX: number;
    sumY: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    touchesTop: boolean;
    touchesBorder: boolean;
  }

  const regionMap = new Map<number, RegionStats>();
  const pixelRoot = new Int32Array(n);

  for (let y = 0; y < sh; y++) {
    const row = y * sw;
    for (let x = 0; x < sw; x++) {
      const p = row + x;
      const r = ds.find(p);
      pixelRoot[p] = r;
      let st = regionMap.get(r);
      if (!st) {
        st = {
          root: r,
          count: 0,
          sumR: 0,
          sumG: 0,
          sumB: 0,
          sumX: 0,
          sumY: 0,
          minX: sw,
          minY: sh,
          maxX: -1,
          maxY: -1,
          touchesTop: false,
          touchesBorder: false,
        };
        regionMap.set(r, st);
      }
      st.count++;
      st.sumR += smR[p];
      st.sumG += smG[p];
      st.sumB += smB[p];
      st.sumX += x;
      st.sumY += y;
      if (x < st.minX) st.minX = x;
      if (y < st.minY) st.minY = y;
      if (x > st.maxX) st.maxX = x;
      if (y > st.maxY) st.maxY = y;
      if (y === 0) st.touchesTop = true;
      if (x === 0 || y === 0 || x === sw - 1 || y === sh - 1) st.touchesBorder = true;
    }
  }

  // Rank top segments (foreground / salient objects prioritized, capped to 18 clean regions)
  const candidates = Array.from(regionMap.values())
    .filter((st) => st.count >= minRegionSize && st.count < n * 0.94)
    .sort((a, b) => {
      const scoreA = a.count * (a.touchesBorder ? 0.55 : 1.35);
      const scoreB = b.count * (b.touchesBorder ? 0.55 : 1.35);
      return scoreB - scoreA;
    })
    .slice(0, 18);

  const usedNames = new Map<string, number>();
  const results: DetectedObjectSegment[] = [];
  const totalDocPixels = docW * docH;

  candidates.forEach((st, idx) => {
    const fullMask = new Uint8Array(totalDocPixels);
    let minX = docW;
    let minY = docH;
    let maxX = -1;
    let maxY = -1;
    let area = 0;

    const docX0 = Math.max(0, Math.floor((st.minX * docW) / sw) - 1);
    const docY0 = Math.max(0, Math.floor((st.minY * docH) / sh) - 1);
    const docX1 = Math.min(docW - 1, Math.ceil(((st.maxX + 1) * docW) / sw) + 1);
    const docY1 = Math.min(docH - 1, Math.ceil(((st.maxY + 1) * docH) / sh) + 1);

    for (let y = docY0; y <= docY1; y++) {
      const sy = Math.min(sh - 1, Math.floor((y * sh) / docH));
      const sRow = sy * sw;
      const dRow = y * docW;
      for (let x = docX0; x <= docX1; x++) {
        const sx = Math.min(sw - 1, Math.floor((x * sw) / docW));
        if (pixelRoot[sRow + sx] === st.root) {
          fullMask[dRow + x] = 255;
          area++;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (area < 36 || maxX < minX || maxY < minY) return;
    const bounds = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    const contours = traceMaskContours(fullMask, docW, docH, bounds);
    if (contours.length === 0) return;

    const avgR = st.sumR / st.count;
    const avgG = st.sumG / st.count;
    const avgB = st.sumB / st.count;
    const baseName = describeRegionColorAndKind(
      avgR,
      avgG,
      avgB,
      st.touchesTop,
      st.touchesBorder,
      st.count / n,
      bounds.w / Math.max(1, bounds.h)
    );
    const prevCount = usedNames.get(baseName) || 0;
    usedNames.set(baseName, prevCount + 1);
    const label = prevCount === 0 ? baseName : `${baseName} #${prevCount + 1}`;

    let anchorX = Math.round(((st.sumX / st.count) * docW) / sw);
    let anchorY = Math.round(((st.sumY / st.count) * docH) / sh);
    anchorX = Math.max(minX, Math.min(maxX, anchorX));
    anchorY = Math.max(minY, Math.min(maxY, anchorY));
    if (fullMask[anchorY * docW + anchorX] === 0) {
      // Snap label anchor onto an interior pixel near the center row of the region
      const midY = Math.round((minY + maxY) / 2);
      for (let x = minX; x <= maxX; x++) {
        if (fullMask[midY * docW + x] > 0) {
          anchorX = x;
          anchorY = midY;
          break;
        }
      }
    }

    results.push({
      id: `obj_${Date.now()}_${idx}`,
      label,
      score: 1,
      color: SEGMENT_PALETTE[results.length % SEGMENT_PALETTE.length],
      mask: fullMask,
      bounds,
      labelAnchor: { x: anchorX, y: anchorY },
      contours,
      area,
    });
  });

  // Smallest-area first so hovering inner foreground details always wins over broad backgrounds!
  results.sort((a, b) => a.area - b.area);

  const ms = Math.max(1, Math.round(performance.now() - t0));
  options?.onStatus?.(
    `Traced ${results.length} region(s) in ${ms}ms (0 VRAM — SwarmUI model stays loaded).`
  );

  return results;
}
