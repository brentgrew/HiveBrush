import { hexToRgb } from './canvasEngine';

export interface FilterParamDef {
  key: string;
  label: string;
  type: 'range' | 'checkbox' | 'select' | 'color';
  min?: number;
  max?: number;
  step?: number;
  defaultValue: number | boolean | string;
  options?: { value: string; label: string }[];
  unit?: string;
}

export interface FilterDefinition {
  id: string;
  name: string;
  category: 'Adjust' | '3D Effects' | 'Artistic' | 'Blur & Sharpen' | 'Edge' | 'Geometric' | 'Photo & Texture';
  description: string;
  params: FilterParamDef[];
  apply: (src: ImageData, params: Record<string, number | boolean | string>) => ImageData;
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

function cloneImageData(src: ImageData): ImageData {
  return new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function gaussianBlurImageData(src: ImageData, radius: number): ImageData {
  const r = Math.min(40, Math.max(1, Math.round(radius)));
  const w = src.width;
  const h = src.height;
  const sigma = Math.max(0.5, radius / 2.2);
  const kSize = r * 2 + 1;
  const kernel = new Float32Array(kSize);
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = v;
    sum += v;
  }
  for (let i = 0; i < kSize; i++) kernel[i] /= sum;

  const d = src.data;
  const tmp = new Float32Array(w * h * 4);
  const out = new ImageData(w, h);
  const od = out.data;

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let rA = 0, gA = 0, bA = 0, aA = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.min(w - 1, Math.max(0, x + k));
        const idx = (y * w + sx) * 4;
        const wt = kernel[k + r];
        rA += d[idx] * wt;
        gA += d[idx + 1] * wt;
        bA += d[idx + 2] * wt;
        aA += d[idx + 3] * wt;
      }
      const oi = (y * w + x) * 4;
      tmp[oi] = rA;
      tmp[oi + 1] = gA;
      tmp[oi + 2] = bA;
      tmp[oi + 3] = aA;
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let rA = 0, gA = 0, bA = 0, aA = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.min(h - 1, Math.max(0, y + k));
        const idx = (sy * w + x) * 4;
        const wt = kernel[k + r];
        rA += tmp[idx] * wt;
        gA += tmp[idx + 1] * wt;
        bA += tmp[idx + 2] * wt;
        aA += tmp[idx + 3] * wt;
      }
      const oi = (y * w + x) * 4;
      od[oi] = clamp255(rA);
      od[oi + 1] = clamp255(gA);
      od[oi + 2] = clamp255(bA);
      od[oi + 3] = clamp255(aA);
    }
  }
  return out;
}

export function applyConvolutionMatrix(
  src: ImageData,
  matrix: number[],
  size: 3 | 5,
  divisor = 1,
  bias = 0,
  preserveAlpha = true
): ImageData {
  const w = src.width;
  const h = src.height;
  const half = Math.floor(size / 2);
  const d = src.data;
  const out = new ImageData(w, h);
  const od = out.data;
  const div = divisor === 0 ? 1 : divisor;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let ky = -half; ky <= half; ky++) {
        const sy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -half; kx <= half; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx));
          const wt = matrix[(ky + half) * size + (kx + half)];
          if (wt === 0) continue;
          const idx = (sy * w + sx) * 4;
          r += d[idx] * wt;
          g += d[idx + 1] * wt;
          b += d[idx + 2] * wt;
          if (!preserveAlpha) a += d[idx + 3] * wt;
        }
      }
      const oi = (y * w + x) * 4;
      od[oi] = clamp255(r / div + bias);
      od[oi + 1] = clamp255(g / div + bias);
      od[oi + 2] = clamp255(b / div + bias);
      od[oi + 3] = preserveAlpha ? d[oi + 3] : clamp255(a / div + bias);
    }
  }
  return out;
}

export function applyLevelsAdjustment(
  src: ImageData,
  opts: {
    channel: 'rgb' | 'r' | 'g' | 'b';
    inBlack: number;
    inGamma: number;
    inWhite: number;
    outBlack: number;
    outWhite: number;
  }
): ImageData {
  const lut = new Uint8Array(256);
  const inRange = Math.max(1, opts.inWhite - opts.inBlack);
  const outRange = opts.outWhite - opts.outBlack;
  const invGamma = 1 / Math.max(0.1, opts.inGamma);

  for (let i = 0; i < 256; i++) {
    const norm = Math.max(0, Math.min(1, (i - opts.inBlack) / inRange));
    const curved = Math.pow(norm, invGamma);
    lut[i] = clamp255(opts.outBlack + curved * outRange);
  }

  const out = cloneImageData(src);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    if (opts.channel === 'rgb' || opts.channel === 'r') d[i] = lut[d[i]];
    if (opts.channel === 'rgb' || opts.channel === 'g') d[i + 1] = lut[d[i + 1]];
    if (opts.channel === 'rgb' || opts.channel === 'b') d[i + 2] = lut[d[i + 2]];
  }
  return out;
}

/**
 * Evaluates a smooth monotone cubic spline LUT from control points [(0..255, 0..255)].
 */
export function buildCurveLUT(points: { x: number; y: number }[]): Uint8Array {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const lut = new Uint8Array(256);
  if (sorted.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  const n = sorted.length;
  const xs = sorted.map((p) => p.x);
  const ys = sorted.map((p) => p.y);
  const dxs: number[] = [];
  const dys: number[] = [];
  const ms: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-4, xs[i + 1] - xs[i]);
    const dy = ys[i + 1] - ys[i];
    dxs.push(dx);
    dys.push(dy);
    ms.push(dy / dx);
  }
  const c1s = [ms[0]];
  for (let i = 0; i < dxs.length - 1; i++) {
    const m = ms[i];
    const mNext = ms[i + 1];
    if (m * mNext <= 0) {
      c1s.push(0);
    } else {
      const dx = dxs[i];
      const dxNext = dxs[i + 1];
      const common = dx + dxNext;
      c1s.push((3 * common) / ((common + dxNext) / m + (common + dx) / mNext));
    }
  }
  c1s.push(ms[ms.length - 1]);

  const c2s: number[] = [];
  const c3s: number[] = [];
  for (let i = 0; i < c1s.length - 1; i++) {
    const c1 = c1s[i];
    const m = ms[i];
    const invDx = 1 / dxs[i];
    const common = c1 + c1s[i + 1] - m - m;
    c2s.push((m - c1 - common) * invDx);
    c3s.push(common * invDx * invDx);
  }

  for (let x = 0; x < 256; x++) {
    if (x <= xs[0]) {
      lut[x] = clamp255(ys[0]);
      continue;
    }
    if (x >= xs[n - 1]) {
      lut[x] = clamp255(ys[n - 1]);
      continue;
    }
    let idx = 0;
    for (let i = 0; i < n - 1; i++) {
      if (x >= xs[i] && x <= xs[i + 1]) {
        idx = i;
        break;
      }
    }
    const diff = x - xs[idx];
    const val = ys[idx] + c1s[idx] * diff + c2s[idx] * diff * diff + c3s[idx] * diff * diff * diff;
    lut[x] = clamp255(val);
  }
  return lut;
}

export function applyCurvesAdjustment(
  src: ImageData,
  luts: { rgb: Uint8Array; r: Uint8Array; g: Uint8Array; b: Uint8Array }
): ImageData {
  const out = cloneImageData(src);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = luts.rgb[luts.r[d[i]]];
    d[i + 1] = luts.rgb[luts.g[d[i + 1]]];
    d[i + 2] = luts.rgb[luts.b[d[i + 2]]];
  }
  return out;
}

export function applyOneStepPhotoFix(src: ImageData): ImageData {
  // 1) Auto levels with 0.5% black/white clip
  const d = src.data;
  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 16) continue;
    histR[d[i]]++;
    histG[d[i + 1]]++;
    histB[d[i + 2]]++;
    count++;
  }
  const findClip = (h: Uint32Array) => {
    const cut = Math.max(1, Math.floor(count * 0.005));
    let lo = 0, hi = 255, acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += h[i];
      if (acc >= cut) {
        lo = i;
        break;
      }
    }
    acc = 0;
    for (let i = 255; i >= 0; i--) {
      acc += h[i];
      if (acc >= cut) {
        hi = i;
        break;
      }
    }
    return [lo, Math.max(lo + 1, hi)];
  };
  const [rLo, rHi] = findClip(histR);
  const [gLo, gHi] = findClip(histG);
  const [bLo, bHi] = findClip(histB);

  const balanced = cloneImageData(src);
  const bd = balanced.data;
  for (let i = 0; i < bd.length; i += 4) {
    let r = clamp255(((bd[i] - rLo) * 255) / (rHi - rLo));
    let g = clamp255(((bd[i + 1] - gLo) * 255) / (gHi - gLo));
    let b = clamp255(((bd[i + 2] - bLo) * 255) / (bHi - bLo));
    // Gentle +12% vibrance boost
    const avg = (r + g + b) / 3;
    const maxC = Math.max(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - Math.min(r, g, b)) / maxC;
    const boost = 0.14 * (1 - sat);
    r = clamp255(r + (r - avg) * boost);
    g = clamp255(g + (g - avg) * boost);
    b = clamp255(b + (b - avg) * boost);
    bd[i] = r;
    bd[i + 1] = g;
    bd[i + 2] = b;
  }

  // Gentle unsharp mask
  const blurred = gaussianBlurImageData(balanced, 1.4);
  const bld = blurred.data;
  for (let i = 0; i < bd.length; i += 4) {
    bd[i] = clamp255(bd[i] + (bd[i] - bld[i]) * 0.45);
    bd[i + 1] = clamp255(bd[i + 1] + (bd[i + 1] - bld[i + 1]) * 0.45);
    bd[i + 2] = clamp255(bd[i + 2] + (bd[i + 2] - bld[i + 2]) * 0.45);
  }
  return balanced;
}

export function applyAutoWhiteBalance(src: ImageData): ImageData {
  const out = cloneImageData(src);
  const d = out.data;
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 16) continue;
    rSum += d[i];
    gSum += d[i + 1];
    bSum += d[i + 2];
    count++;
  }
  if (count === 0) return out;
  const rAvg = rSum / count || 1;
  const gAvg = gSum / count || 1;
  const bAvg = bSum / count || 1;
  const gray = (rAvg + gAvg + bAvg) / 3;
  const rGain = Math.min(2.2, Math.max(0.45, gray / rAvg));
  const gGain = Math.min(2.2, Math.max(0.45, gray / gAvg));
  const bGain = Math.min(2.2, Math.max(0.45, gray / bAvg));
  for (let i = 0; i < d.length; i += 4) {
    d[i] = clamp255(d[i] * rGain);
    d[i + 1] = clamp255(d[i + 1] * gGain);
    d[i + 2] = clamp255(d[i + 2] * bGain);
  }
  return out;
}

export function applyGrayscale(src: ImageData): ImageData {
  const out = cloneImageData(src);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  return out;
}

export function applyNegative(src: ImageData): ImageData {
  const out = cloneImageData(src);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  return out;
}

// =========================================================================
// Full Parameterized Filter Catalog (for PSP 8 Split-Preview Modal)
// =========================================================================

export const FILTER_CATALOG: Record<string, FilterDefinition> = {
  'brightness-contrast': {
    id: 'brightness-contrast',
    name: 'Brightness and Contrast',
    category: 'Adjust',
    description: 'Adjust overall tonal brightness and contrast.',
    params: [
      { key: 'brightness', label: 'Brightness', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
      { key: 'contrast', label: 'Contrast', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
    ],
    apply: (src, p) => {
      const bright = Number(p.brightness) * 2.55;
      const c = Number(p.contrast);
      const factor = (259 * (c * 2.55 + 255)) / (255 * (259 - c * 2.55));
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = clamp255(factor * (d[i] + bright - 128) + 128);
        d[i + 1] = clamp255(factor * (d[i + 1] + bright - 128) + 128);
        d[i + 2] = clamp255(factor * (d[i + 2] + bright - 128) + 128);
      }
      return out;
    },
  },

  'hue-saturation': {
    id: 'hue-saturation',
    name: 'Hue / Saturation / Lightness',
    category: 'Adjust',
    description: 'Shift hue, adjust color intensity, or colorize the layer.',
    params: [
      { key: 'hue', label: 'Hue', type: 'range', min: -180, max: 180, step: 1, defaultValue: 0, unit: '°' },
      { key: 'saturation', label: 'Saturation', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0, unit: '%' },
      { key: 'lightness', label: 'Lightness', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0, unit: '%' },
      { key: 'colorize', label: 'Colorize', type: 'checkbox', defaultValue: false },
    ],
    apply: (src, p) => {
      const hueShift = Number(p.hue) / 360;
      const satShift = Number(p.saturation) / 100;
      const lightShift = Number(p.lightness) / 100;
      const colorize = Boolean(p.colorize);
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        let [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
        if (colorize) {
          h = ((Number(p.hue) + 360) % 360) / 360;
          s = Math.max(0, Math.min(1, 0.5 + satShift * 0.5));
        } else {
          h = (h + hueShift + 1) % 1;
          s = Math.max(0, Math.min(1, s + satShift));
        }
        l = Math.max(0, Math.min(1, l + lightShift * 0.5));
        const [r, g, b] = hslToRgb(h, s, l);
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      }
      return out;
    },
  },

  'color-balance': {
    id: 'color-balance',
    name: 'Color Balance',
    category: 'Adjust',
    description: 'Fine-tune Cyan/Red, Magenta/Green, and Yellow/Blue balance.',
    params: [
      { key: 'red', label: 'Cyan ↔ Red', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
      { key: 'green', label: 'Magenta ↔ Green', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
      { key: 'blue', label: 'Yellow ↔ Blue', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
      {
        key: 'range',
        label: 'Tone Range',
        type: 'select',
        defaultValue: 'midtones',
        options: [
          { value: 'shadows', label: 'Shadows' },
          { value: 'midtones', label: 'Midtones' },
          { value: 'highlights', label: 'Highlights' },
        ],
      },
    ],
    apply: (src, p) => {
      const dr = Number(p.red) * 1.4;
      const dg = Number(p.green) * 1.4;
      const db = Number(p.blue) * 1.4;
      const range = String(p.range);
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
        let w = 1;
        if (range === 'shadows') w = Math.max(0, 1 - lum * 1.8);
        else if (range === 'highlights') w = Math.max(0, (lum - 0.45) * 1.8);
        else w = Math.sin(lum * Math.PI);
        d[i] = clamp255(d[i] + dr * w);
        d[i + 1] = clamp255(d[i + 1] + dg * w);
        d[i + 2] = clamp255(d[i + 2] + db * w);
      }
      return out;
    },
  },

  gamma: {
    id: 'gamma',
    name: 'Gamma Correction',
    category: 'Adjust',
    description: 'Non-linear midtone gamma curve per channel.',
    params: [
      { key: 'master', label: 'Master Gamma', type: 'range', min: 0.2, max: 3.5, step: 0.05, defaultValue: 1 },
      { key: 'r', label: 'Red', type: 'range', min: 0.2, max: 3.5, step: 0.05, defaultValue: 1 },
      { key: 'g', label: 'Green', type: 'range', min: 0.2, max: 3.5, step: 0.05, defaultValue: 1 },
      { key: 'b', label: 'Blue', type: 'range', min: 0.2, max: 3.5, step: 0.05, defaultValue: 1 },
    ],
    apply: (src, p) => {
      const m = Number(p.master);
      const makeLut = (g: number) => {
        const inv = 1 / Math.max(0.05, g * m);
        const lut = new Uint8Array(256);
        for (let i = 0; i < 256; i++) lut[i] = clamp255(Math.pow(i / 255, inv) * 255);
        return lut;
      };
      const lr = makeLut(Number(p.r));
      const lg = makeLut(Number(p.g));
      const lb = makeLut(Number(p.b));
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = lr[d[i]];
        d[i + 1] = lg[d[i + 1]];
        d[i + 2] = lb[d[i + 2]];
      }
      return out;
    },
  },

  'vibrance-temp': {
    id: 'vibrance-temp',
    name: 'Vibrance & White Balance',
    category: 'Adjust',
    description: 'Enhance muted colors smartly and shift warm/cool color temperature.',
    params: [
      { key: 'vibrance', label: 'Vibrance', type: 'range', min: -100, max: 100, step: 1, defaultValue: 20 },
      { key: 'temperature', label: 'Temperature', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
      { key: 'tint', label: 'Tint', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
    ],
    apply: (src, p) => {
      const vib = Number(p.vibrance) / 100;
      const temp = Number(p.temperature) * 0.7;
      const tint = Number(p.tint) * 0.6;
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        let r = d[i] + temp;
        let g = d[i + 1] + tint;
        let b = d[i + 2] - temp;
        const avg = (r + g + b) / 3;
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        const sat = mx <= 0 ? 0 : (mx - mn) / mx;
        const amt = vib * (1 - sat * 0.85);
        r += (r - avg) * amt;
        g += (g - avg) * amt;
        b += (b - avg) * amt;
        d[i] = clamp255(r);
        d[i + 1] = clamp255(g);
        d[i + 2] = clamp255(b);
      }
      return out;
    },
  },

  'shadows-highlights': {
    id: 'shadows-highlights',
    name: 'Highlight / Midtone / Shadow',
    category: 'Adjust',
    description: 'Recover shadowed details and tame bright highlights (classic PSP 8 tool).',
    params: [
      { key: 'shadows', label: 'Shadow Lift', type: 'range', min: -100, max: 100, step: 1, defaultValue: 25 },
      { key: 'highlights', label: 'Highlight Recovery', type: 'range', min: -100, max: 100, step: 1, defaultValue: -15 },
      { key: 'midtones', label: 'Midtone Boost', type: 'range', min: -100, max: 100, step: 1, defaultValue: 0 },
    ],
    apply: (src, p) => {
      const sh = Number(p.shadows) * 0.9;
      const hi = Number(p.highlights) * 0.9;
      const mid = Number(p.midtones) * 0.6;
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
        const wSh = Math.pow(1 - lum, 2.2);
        const wHi = Math.pow(lum, 2.2);
        const wMid = Math.sin(lum * Math.PI);
        const delta = sh * wSh + hi * wHi + mid * wMid;
        d[i] = clamp255(d[i] + delta);
        d[i + 1] = clamp255(d[i + 1] + delta);
        d[i + 2] = clamp255(d[i + 2] + delta);
      }
      return out;
    },
  },

  threshold: {
    id: 'threshold',
    name: 'Threshold',
    category: 'Adjust',
    description: 'Convert image to high-contrast pure black and white.',
    params: [{ key: 'level', label: 'Threshold Level', type: 'range', min: 1, max: 254, step: 1, defaultValue: 128 }],
    apply: (src, p) => {
      const lvl = Number(p.level);
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 >= lvl ? 255 : 0;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
      return out;
    },
  },

  posterize: {
    id: 'posterize',
    name: 'Posterize',
    category: 'Adjust',
    description: 'Reduce tonal levels per channel for retro poster styling.',
    params: [{ key: 'levels', label: 'Tonal Levels', type: 'range', min: 2, max: 24, step: 1, defaultValue: 5 }],
    apply: (src, p) => {
      const lvls = Math.max(2, Number(p.levels));
      const step = 255 / (lvls - 1);
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = clamp255(Math.round(d[i] / step) * step);
        d[i + 1] = clamp255(Math.round(d[i + 1] / step) * step);
        d[i + 2] = clamp255(Math.round(d[i + 2] / step) * step);
      }
      return out;
    },
  },

  'gaussian-blur': {
    id: 'gaussian-blur',
    name: 'Gaussian Blur',
    category: 'Blur & Sharpen',
    description: 'Smooth optical blur using a true separable Gaussian kernel.',
    params: [{ key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 30, step: 0.5, defaultValue: 4, unit: 'px' }],
    apply: (src, p) => gaussianBlurImageData(src, Number(p.radius)),
  },

  'motion-blur': {
    id: 'motion-blur',
    name: 'Motion Blur',
    category: 'Blur & Sharpen',
    description: 'Directional linear camera motion blur.',
    params: [
      { key: 'angle', label: 'Angle', type: 'range', min: 0, max: 360, step: 1, defaultValue: 0, unit: '°' },
      { key: 'strength', label: 'Strength', type: 'range', min: 2, max: 40, step: 1, defaultValue: 12, unit: 'px' },
    ],
    apply: (src, p) => {
      const rad = (Number(p.angle) * Math.PI) / 180;
      const steps = Math.max(2, Math.round(Number(p.strength)));
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const w = src.width;
      const h = src.height;
      const d = src.data;
      const out = new ImageData(w, h);
      const od = out.data;
      const half = steps / 2;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let r = 0, g = 0, b = 0, a = 0;
          for (let s = 0; s < steps; s++) {
            const off = s - half;
            const sx = Math.min(w - 1, Math.max(0, Math.round(x + dx * off)));
            const sy = Math.min(h - 1, Math.max(0, Math.round(y + dy * off)));
            const idx = (sy * w + sx) * 4;
            r += d[idx];
            g += d[idx + 1];
            b += d[idx + 2];
            a += d[idx + 3];
          }
          const oi = (y * w + x) * 4;
          od[oi] = r / steps;
          od[oi + 1] = g / steps;
          od[oi + 2] = b / steps;
          od[oi + 3] = a / steps;
        }
      }
      return out;
    },
  },

  'radial-blur': {
    id: 'radial-blur',
    name: 'Radial Blur',
    category: 'Blur & Sharpen',
    description: 'Zoom or spin radial optical blur radiating from center.',
    params: [
      { key: 'strength', label: 'Strength', type: 'range', min: 2, max: 30, step: 1, defaultValue: 10 },
      {
        key: 'mode',
        label: 'Blur Type',
        type: 'select',
        defaultValue: 'zoom',
        options: [
          { value: 'zoom', label: 'Zoom' },
          { value: 'spin', label: 'Spin / Twirl' },
        ],
      },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const cx = w / 2;
      const cy = h / 2;
      const strength = Number(p.strength);
      const isSpin = p.mode === 'spin';
      const samples = 12;
      const d = src.data;
      const out = new ImageData(w, h);
      const od = out.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const vx = x - cx;
          const vy = y - cy;
          let r = 0, g = 0, b = 0, a = 0;
          for (let s = 0; s < samples; s++) {
            const t = (s / (samples - 1) - 0.5) * (strength * 0.012);
            let sx: number;
            let sy: number;
            if (isSpin) {
              const cos = Math.cos(t * 2);
              const sin = Math.sin(t * 2);
              sx = cx + vx * cos - vy * sin;
              sy = cy + vx * sin + vy * cos;
            } else {
              sx = cx + vx * (1 - t);
              sy = cy + vy * (1 - t);
            }
            const ix = Math.min(w - 1, Math.max(0, Math.round(sx)));
            const iy = Math.min(h - 1, Math.max(0, Math.round(sy)));
            const idx = (iy * w + ix) * 4;
            r += d[idx];
            g += d[idx + 1];
            b += d[idx + 2];
            a += d[idx + 3];
          }
          const oi = (y * w + x) * 4;
          od[oi] = r / samples;
          od[oi + 1] = g / samples;
          od[oi + 2] = b / samples;
          od[oi + 3] = a / samples;
        }
      }
      return out;
    },
  },

  'unsharp-mask': {
    id: 'unsharp-mask',
    name: 'Unsharp Mask',
    category: 'Blur & Sharpen',
    description: 'Professional edge sharpening with radius, strength, and clipping.',
    params: [
      { key: 'radius', label: 'Radius', type: 'range', min: 0.5, max: 12, step: 0.5, defaultValue: 2, unit: 'px' },
      { key: 'strength', label: 'Strength', type: 'range', min: 10, max: 350, step: 5, defaultValue: 120, unit: '%' },
      { key: 'clipping', label: 'Clipping', type: 'range', min: 0, max: 40, step: 1, defaultValue: 2 },
    ],
    apply: (src, p) => {
      const blurred = gaussianBlurImageData(src, Number(p.radius));
      const amt = Number(p.strength) / 100;
      const clip = Number(p.clipping);
      const out = cloneImageData(src);
      const d = out.data;
      const bd = blurred.data;
      for (let i = 0; i < d.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const diff = d[i + c] - bd[i + c];
          if (Math.abs(diff) >= clip) {
            d[i + c] = clamp255(d[i + c] + diff * amt);
          }
        }
      }
      return out;
    },
  },

  'add-noise': {
    id: 'add-noise',
    name: 'Add Noise',
    category: 'Photo & Texture',
    description: 'Add film grain or random sensor noise.',
    params: [
      { key: 'amount', label: 'Noise %', type: 'range', min: 1, max: 100, step: 1, defaultValue: 18, unit: '%' },
      { key: 'gaussian', label: 'Gaussian Distribution', type: 'checkbox', defaultValue: true },
      { key: 'monochrome', label: 'Monochrome', type: 'checkbox', defaultValue: true },
    ],
    apply: (src, p) => {
      const amt = Number(p.amount) * 2.2;
      const gauss = Boolean(p.gaussian);
      const mono = Boolean(p.monochrome);
      const out = cloneImageData(src);
      const d = out.data;
      const rand = () =>
        gauss
          ? (Math.random() + Math.random() + Math.random() - 1.5) * 1.15
          : Math.random() * 2 - 1;
      for (let i = 0; i < d.length; i += 4) {
        if (mono) {
          const n = rand() * amt;
          d[i] = clamp255(d[i] + n);
          d[i + 1] = clamp255(d[i + 1] + n);
          d[i + 2] = clamp255(d[i + 2] + n);
        } else {
          d[i] = clamp255(d[i] + rand() * amt);
          d[i + 1] = clamp255(d[i + 1] + rand() * amt);
          d[i + 2] = clamp255(d[i + 2] + rand() * amt);
        }
      }
      return out;
    },
  },

  'median-despeckle': {
    id: 'median-despeckle',
    name: 'Median Filter (Despeckle)',
    category: 'Photo & Texture',
    description: 'Remove salt-and-pepper noise while preserving crisp edges.',
    params: [{ key: 'radius', label: 'Filter Aperture', type: 'range', min: 1, max: 3, step: 1, defaultValue: 1 }],
    apply: (src, p) => {
      const r = Math.min(3, Math.max(1, Number(p.radius)));
      const w = src.width;
      const h = src.height;
      const d = src.data;
      const out = cloneImageData(src);
      const od = out.data;
      const rs: number[] = [];
      const gs: number[] = [];
      const bs: number[] = [];

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          rs.length = 0;
          gs.length = 0;
          bs.length = 0;
          for (let ky = -r; ky <= r; ky++) {
            const sy = Math.min(h - 1, Math.max(0, y + ky));
            for (let kx = -r; kx <= r; kx++) {
              const sx = Math.min(w - 1, Math.max(0, x + kx));
              const idx = (sy * w + sx) * 4;
              rs.push(d[idx]);
              gs.push(d[idx + 1]);
              bs.push(d[idx + 2]);
            }
          }
          rs.sort((a, b) => a - b);
          gs.sort((a, b) => a - b);
          bs.sort((a, b) => a - b);
          const mid = rs.length >> 1;
          const oi = (y * w + x) * 4;
          od[oi] = rs[mid];
          od[oi + 1] = gs[mid];
          od[oi + 2] = bs[mid];
        }
      }
      return out;
    },
  },

  'drop-shadow': {
    id: 'drop-shadow',
    name: 'Drop Shadow (3D Effect)',
    category: '3D Effects',
    description: 'Cast a soft directional shadow behind opaque pixels of this layer.',
    params: [
      { key: 'offsetX', label: 'Horizontal Offset', type: 'range', min: -50, max: 50, step: 1, defaultValue: 8, unit: 'px' },
      { key: 'offsetY', label: 'Vertical Offset', type: 'range', min: -50, max: 50, step: 1, defaultValue: 8, unit: 'px' },
      { key: 'opacity', label: 'Opacity', type: 'range', min: 5, max: 100, step: 1, defaultValue: 65, unit: '%' },
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 30, step: 1, defaultValue: 8, unit: 'px' },
      { key: 'color', label: 'Shadow Color', type: 'color', defaultValue: '#000000' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const ox = Number(p.offsetX);
      const oy = Number(p.offsetY);
      const op = Number(p.opacity) / 100;
      const blurR = Number(p.blur);
      const [sr, sg, sb] = hexToRgb(String(p.color));

      // Build shifted alpha silhouette
      const shadowImg = new ImageData(w, h);
      const sd = shadowImg.data;
      const d = src.data;
      for (let y = 0; y < h; y++) {
        const sy = y - oy;
        if (sy < 0 || sy >= h) continue;
        for (let x = 0; x < w; x++) {
          const sx = x - ox;
          if (sx < 0 || sx >= w) continue;
          const a = d[(sy * w + sx) * 4 + 3];
          if (a > 0) {
            const oi = (y * w + x) * 4;
            sd[oi] = sr;
            sd[oi + 1] = sg;
            sd[oi + 2] = sb;
            sd[oi + 3] = Math.round(a * op);
          }
        }
      }
      const blurredShadow = blurR > 0 ? gaussianBlurImageData(shadowImg, blurR) : shadowImg;

      // Composite source over shadow
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.putImageData(blurredShadow, 0, 0);
      const fgCanvas = document.createElement('canvas');
      fgCanvas.width = w;
      fgCanvas.height = h;
      fgCanvas.getContext('2d')!.putImageData(src, 0, 0);
      ctx.drawImage(fgCanvas, 0, 0);
      return ctx.getImageData(0, 0, w, h);
    },
  },

  'inner-bevel': {
    id: 'inner-bevel',
    name: 'Inner Bevel (3D Effect)',
    category: '3D Effects',
    description: 'Signature PSP 8 3D bevel embossing with directional specular light.',
    params: [
      { key: 'width', label: 'Bevel Width', type: 'range', min: 1, max: 24, step: 1, defaultValue: 8, unit: 'px' },
      { key: 'depth', label: 'Depth', type: 'range', min: 1, max: 25, step: 1, defaultValue: 10 },
      { key: 'angle', label: 'Light Angle', type: 'range', min: 0, max: 360, step: 5, defaultValue: 315, unit: '°' },
      { key: 'shininess', label: 'Shininess', type: 'range', min: 0, max: 100, step: 5, defaultValue: 45, unit: '%' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const bw = Number(p.width);
      const depth = Number(p.depth) * 0.16;
      const rad = (Number(p.angle) * Math.PI) / 180;
      const lx = Math.cos(rad);
      const ly = Math.sin(rad);
      const shine = Number(p.shininess) / 100;

      // Build heightfield from alpha or luminance edge distance
      const alphaImg = new ImageData(w, h);
      const ad = alphaImg.data;
      const d = src.data;
      let hasTransparency = false;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 245) hasTransparency = true;
      }

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          let v: number;
          if (hasTransparency) {
            v = d[i + 3];
          } else {
            const edgeDist = Math.min(x, y, w - 1 - x, h - 1 - y);
            v = edgeDist >= bw ? 255 : Math.round((edgeDist / bw) * 255);
          }
          ad[i] = v;
          ad[i + 1] = v;
          ad[i + 2] = v;
          ad[i + 3] = 255;
        }
      }
      const heightMap = gaussianBlurImageData(alphaImg, Math.max(1, bw * 0.65));
      const hd = heightMap.data;

      const out = cloneImageData(src);
      const od = out.data;

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          if (od[i + 3] < 10) continue;
          const gx = (hd[(y * w + (x + 1)) * 4] - hd[(y * w + (x - 1)) * 4]) / 255;
          const gy = (hd[((y + 1) * w + x) * 4] - hd[((y - 1) * w + x) * 4]) / 255;
          const nx = -gx * depth * 4;
          const ny = -gy * depth * 4;
          const nz = 1;
          const len = Math.hypot(nx, ny, nz);
          const dot = (nx / len) * lx + (ny / len) * ly;
          const spec = dot > 0 ? Math.pow(dot, 3) * shine * 140 : 0;
          const diff = dot * 125;
          od[i] = clamp255(od[i] + diff + spec);
          od[i + 1] = clamp255(od[i + 1] + diff + spec);
          od[i + 2] = clamp255(od[i + 2] + diff + spec);
        }
      }
      return out;
    },
  },

  'oil-painting': {
    id: 'oil-painting',
    name: 'Oil Painting',
    category: 'Artistic',
    description: 'Painterly brush-stroke clustering effect.',
    params: [
      { key: 'radius', label: 'Brush Radius', type: 'range', min: 1, max: 5, step: 1, defaultValue: 3 },
      { key: 'levels', label: 'Intensity Levels', type: 'range', min: 6, max: 32, step: 2, defaultValue: 16 },
    ],
    apply: (src, p) => {
      const r = Number(p.radius);
      const levels = Number(p.levels);
      const w = src.width;
      const h = src.height;
      const d = src.data;
      const out = cloneImageData(src);
      const od = out.data;

      const count = new Int32Array(levels + 1);
      const sumR = new Int32Array(levels + 1);
      const sumG = new Int32Array(levels + 1);
      const sumB = new Int32Array(levels + 1);

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          count.fill(0);
          sumR.fill(0);
          sumG.fill(0);
          sumB.fill(0);
          const y0 = Math.max(0, y - r);
          const y1 = Math.min(h - 1, y + r);
          const x0 = Math.max(0, x - r);
          const x1 = Math.min(w - 1, x + r);
          for (let sy = y0; sy <= y1; sy++) {
            for (let sx = x0; sx <= x1; sx++) {
              const idx = (sy * w + sx) * 4;
              const cr = d[idx];
              const cg = d[idx + 1];
              const cb = d[idx + 2];
              const bin = Math.min(levels, Math.floor(((cr + cg + cb) / 3 / 255) * levels));
              count[bin]++;
              sumR[bin] += cr;
              sumG[bin] += cg;
              sumB[bin] += cb;
            }
          }
          let maxBin = 0;
          for (let b = 1; b <= levels; b++) {
            if (count[b] > count[maxBin]) maxBin = b;
          }
          const oi = (y * w + x) * 4;
          const cnt = Math.max(1, count[maxBin]);
          od[oi] = sumR[maxBin] / cnt;
          od[oi + 1] = sumG[maxBin] / cnt;
          od[oi + 2] = sumB[maxBin] / cnt;
        }
      }
      return out;
    },
  },

  'charcoal-sketch': {
    id: 'charcoal-sketch',
    name: 'Charcoal / Pencil Sketch',
    category: 'Artistic',
    description: 'Hand-drawn graphite/charcoal sketch effect.',
    params: [
      { key: 'radius', label: 'Stroke Softness', type: 'range', min: 1, max: 14, step: 1, defaultValue: 5 },
      { key: 'contrast', label: 'Line Darkness', type: 'range', min: 50, max: 200, step: 5, defaultValue: 115, unit: '%' },
    ],
    apply: (src, p) => {
      const gray = applyGrayscale(src);
      const inv = applyNegative(gray);
      const blurInv = gaussianBlurImageData(inv, Number(p.radius));
      const cBoost = Number(p.contrast) / 100;
      const out = cloneImageData(gray);
      const gd = gray.data;
      const bd = blurInv.data;
      const od = out.data;
      for (let i = 0; i < od.length; i += 4) {
        // Color dodge blend: gray / (1 - blurInv)
        const denom = Math.max(1, 255 - bd[i]);
        let val = Math.min(255, (gd[i] * 255) / denom);
        val = clamp255((val - 128) * cBoost + 128);
        od[i] = val;
        od[i + 1] = val;
        od[i + 2] = val;
      }
      return out;
    },
  },

  emboss: {
    id: 'emboss',
    name: 'Emboss',
    category: 'Edge',
    description: 'Classic metallic stamped relief effect.',
    params: [
      { key: 'strength', label: 'Relief Depth', type: 'range', min: 0.5, max: 4, step: 0.25, defaultValue: 1.5 },
    ],
    apply: (src, p) => {
      const s = Number(p.strength);
      return applyConvolutionMatrix(src, [-2 * s, -s, 0, -s, 1, s, 0, s, 2 * s], 3, 1, 128, true);
    },
  },

  'find-edges': {
    id: 'find-edges',
    name: 'Find All Edges (Sobel)',
    category: 'Edge',
    description: 'Detect contours using directional Sobel operators.',
    params: [
      { key: 'gain', label: 'Sensitivity', type: 'range', min: 0.5, max: 4, step: 0.25, defaultValue: 1.5 },
      { key: 'invert', label: 'White Paper Mode', type: 'checkbox', defaultValue: false },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const d = src.data;
      const gain = Number(p.gain);
      const invert = Boolean(p.invert);
      const out = new ImageData(w, h);
      const od = out.data;

      const lum = (x: number, y: number) => {
        const ix = Math.min(w - 1, Math.max(0, x));
        const iy = Math.min(h - 1, Math.max(0, y));
        const idx = (iy * w + ix) * 4;
        return d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114;
      };

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const tl = lum(x - 1, y - 1), tc = lum(x, y - 1), tr = lum(x + 1, y - 1);
          const ml = lum(x - 1, y), mr = lum(x + 1, y);
          const bl = lum(x - 1, y + 1), bc = lum(x, y + 1), br = lum(x + 1, y + 1);
          const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
          const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
          let mag = clamp255(Math.hypot(gx, gy) * gain);
          if (invert) mag = 255 - mag;
          const oi = (y * w + x) * 4;
          od[oi] = mag;
          od[oi + 1] = mag;
          od[oi + 2] = mag;
          od[oi + 3] = d[oi + 3];
        }
      }
      return out;
    },
  },

  vignette: {
    id: 'vignette',
    name: 'Vignette',
    category: 'Photo & Texture',
    description: 'Darken or brighten optical lens corners.',
    params: [
      { key: 'strength', label: 'Strength', type: 'range', min: -100, max: 100, step: 1, defaultValue: 65, unit: '%' },
      { key: 'radius', label: 'Inner Radius', type: 'range', min: 15, max: 95, step: 1, defaultValue: 55, unit: '%' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const str = Number(p.strength) / 100;
      const inner = Number(p.radius) / 100;
      const cx = w / 2;
      const cy = h / 2;
      const maxD = Math.hypot(cx, cy);
      const out = cloneImageData(src);
      const d = out.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dist = Math.hypot(x - cx, y - cy) / maxD;
          const t = Math.max(0, Math.min(1, (dist - inner) / Math.max(0.05, 1.05 - inner)));
          const smooth = t * t * (3 - 2 * t);
          const idx = (y * w + x) * 4;
          if (str >= 0) {
            const mult = 1 - smooth * str;
            d[idx] = clamp255(d[idx] * mult);
            d[idx + 1] = clamp255(d[idx + 1] * mult);
            d[idx + 2] = clamp255(d[idx + 2] * mult);
          } else {
            const lift = smooth * -str * 255;
            d[idx] = clamp255(d[idx] + lift);
            d[idx + 1] = clamp255(d[idx + 1] + lift);
            d[idx + 2] = clamp255(d[idx + 2] + lift);
          }
        }
      }
      return out;
    },
  },

  sepia: {
    id: 'sepia',
    name: 'Sepia Toning & Vintage Film',
    category: 'Photo & Texture',
    description: 'Classic warm archival sepia toning.',
    params: [
      { key: 'amount', label: 'Strength', type: 'range', min: 0, max: 100, step: 1, defaultValue: 85, unit: '%' },
      { key: 'fade', label: 'Matte Fade', type: 'range', min: 0, max: 50, step: 1, defaultValue: 10, unit: '%' },
    ],
    apply: (src, p) => {
      const t = Number(p.amount) / 100;
      const fade = Number(p.fade) * 0.7;
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
        d[i] = clamp255(r * (1 - t) + sr * t + fade);
        d[i + 1] = clamp255(g * (1 - t) + sg * t + fade * 0.85);
        d[i + 2] = clamp255(b * (1 - t) + sb * t + fade * 0.6);
      }
      return out;
    },
  },

  duotone: {
    id: 'duotone',
    name: 'Duotone Gradient Map',
    category: 'Photo & Texture',
    description: 'Map dark tones and highlights to two custom colors.',
    params: [
      { key: 'shadow', label: 'Shadow Color', type: 'color', defaultValue: '#17143a' },
      { key: 'highlight', label: 'Highlight Color', type: 'color', defaultValue: '#ffca78' },
    ],
    apply: (src, p) => {
      const [sr, sg, sb] = hexToRgb(String(p.shadow));
      const [hr, hg, hb] = hexToRgb(String(p.highlight));
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        const t = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
        d[i] = clamp255(sr + (hr - sr) * t);
        d[i + 1] = clamp255(sg + (hg - sg) * t);
        d[i + 2] = clamp255(sb + (hb - sb) * t);
      }
      return out;
    },
  },

  halftone: {
    id: 'halftone',
    name: 'Halftone Print Screen',
    category: 'Artistic',
    description: 'Retro newspaper/comic dot screen pattern.',
    params: [
      { key: 'cell', label: 'Dot Spacing', type: 'range', min: 4, max: 18, step: 1, defaultValue: 7, unit: 'px' },
      { key: 'color', label: 'Preserve Color', type: 'checkbox', defaultValue: true },
    ],
    apply: (src, p) => {
      const cell = Number(p.cell);
      const keepColor = Boolean(p.color);
      const w = src.width;
      const h = src.height;
      const d = src.data;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#f8f5ec';
      ctx.fillRect(0, 0, w, h);

      for (let cy = Math.floor(cell / 2); cy < h; cy += cell) {
        for (let cx = Math.floor(cell / 2); cx < w; cx += cell) {
          const idx = (cy * w + cx) * 4;
          const r = d[idx], g = d[idx + 1], b = d[idx + 2];
          const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          const rad = (1 - lum) * (cell * 0.56);
          if (rad < 0.4) continue;
          ctx.fillStyle = keepColor ? `rgb(${r},${g},${b})` : '#141414';
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return ctx.getImageData(0, 0, w, h);
    },
  },

  solarize: {
    id: 'solarize',
    name: 'Solarize',
    category: 'Artistic',
    description: 'Sabattier darkroom exposure inversion above threshold.',
    params: [{ key: 'threshold', label: 'Threshold', type: 'range', min: 10, max: 245, step: 1, defaultValue: 128 }],
    apply: (src, p) => {
      const t = Number(p.threshold);
      const out = cloneImageData(src);
      const d = out.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > t) d[i] = 255 - d[i];
        if (d[i + 1] > t) d[i + 1] = 255 - d[i + 1];
        if (d[i + 2] > t) d[i + 2] = 255 - d[i + 2];
      }
      return out;
    },
  },

  pixelate: {
    id: 'pixelate',
    name: 'Pixelate / Mosaic',
    category: 'Geometric',
    description: 'Group neighboring pixels into solid mosaic blocks.',
    params: [
      { key: 'blockSize', label: 'Block Size', type: 'range', min: 2, max: 64, step: 1, defaultValue: 10, unit: 'px' },
    ],
    apply: (src, p) => {
      const sz = Math.max(2, Number(p.blockSize));
      const w = src.width;
      const h = src.height;
      const d = src.data;
      const out = cloneImageData(src);
      const od = out.data;
      for (let by = 0; by < h; by += sz) {
        for (let bx = 0; bx < w; bx += sz) {
          let r = 0, g = 0, b = 0, a = 0, cnt = 0;
          const y1 = Math.min(h, by + sz);
          const x1 = Math.min(w, bx + sz);
          for (let y = by; y < y1; y++) {
            for (let x = bx; x < x1; x++) {
              const i = (y * w + x) * 4;
              r += d[i];
              g += d[i + 1];
              b += d[i + 2];
              a += d[i + 3];
              cnt++;
            }
          }
          r = Math.round(r / cnt);
          g = Math.round(g / cnt);
          b = Math.round(b / cnt);
          a = Math.round(a / cnt);
          for (let y = by; y < y1; y++) {
            for (let x = bx; x < x1; x++) {
              const i = (y * w + x) * 4;
              od[i] = r;
              od[i + 1] = g;
              od[i + 2] = b;
              od[i + 3] = a;
            }
          }
        }
      }
      return out;
    },
  },

  swirl: {
    id: 'swirl',
    name: 'Twirl / Swirl',
    category: 'Geometric',
    description: 'Spiral geometric warp around the image center.',
    params: [
      { key: 'degrees', label: 'Twirl Degrees', type: 'range', min: -360, max: 360, step: 5, defaultValue: 120, unit: '°' },
      { key: 'radius', label: 'Radius %', type: 'range', min: 15, max: 100, step: 5, defaultValue: 75, unit: '%' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = (Math.min(w, h) / 2) * (Number(p.radius) / 100);
      const maxAng = (Number(p.degrees) * Math.PI) / 180;
      const d = src.data;
      const out = cloneImageData(src);
      const od = out.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < maxR && dist > 0) {
            const factor = (maxR - dist) / maxR;
            const theta = factor * factor * maxAng;
            const cos = Math.cos(theta);
            const sin = Math.sin(theta);
            const sx = Math.min(w - 1, Math.max(0, Math.round(cx + dx * cos - dy * sin)));
            const sy = Math.min(h - 1, Math.max(0, Math.round(cy + dx * sin + dy * cos)));
            const si = (sy * w + sx) * 4;
            const oi = (y * w + x) * 4;
            od[oi] = d[si];
            od[oi + 1] = d[si + 1];
            od[oi + 2] = d[si + 2];
            od[oi + 3] = d[si + 3];
          }
        }
      }
      return out;
    },
  },

  'pinch-bulge': {
    id: 'pinch-bulge',
    name: 'Pinch / Punch (Spherize)',
    category: 'Geometric',
    description: 'Pinch inward or bulge outward from the center.',
    params: [
      { key: 'amount', label: 'Amount', type: 'range', min: -100, max: 100, step: 5, defaultValue: 45, unit: '%' },
      { key: 'radius', label: 'Radius %', type: 'range', min: 20, max: 100, step: 5, defaultValue: 80, unit: '%' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = (Math.min(w, h) / 2) * (Number(p.radius) / 100);
      const amt = Number(p.amount) / 100;
      const d = src.data;
      const out = cloneImageData(src);
      const od = out.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          if (dist < maxR && dist > 0) {
            const norm = dist / maxR;
            const scale = amt >= 0 ? Math.pow(norm, amt * 1.1) : Math.pow(norm, amt * 0.7);
            const sx = Math.min(w - 1, Math.max(0, Math.round(cx + dx * scale)));
            const sy = Math.min(h - 1, Math.max(0, Math.round(cy + dy * scale)));
            const si = (sy * w + sx) * 4;
            const oi = (y * w + x) * 4;
            od[oi] = d[si];
            od[oi + 1] = d[si + 1];
            od[oi + 2] = d[si + 2];
            od[oi + 3] = d[si + 3];
          }
        }
      }
      return out;
    },
  },

  wave: {
    id: 'wave',
    name: 'Wave / Ripple',
    category: 'Geometric',
    description: 'Sinusoidal horizontal and vertical ripple distortion.',
    params: [
      { key: 'amplitude', label: 'Amplitude', type: 'range', min: 1, max: 35, step: 1, defaultValue: 10, unit: 'px' },
      { key: 'wavelength', label: 'Wavelength', type: 'range', min: 10, max: 160, step: 2, defaultValue: 48, unit: 'px' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const amp = Number(p.amplitude);
      const wl = Number(p.wavelength);
      const d = src.data;
      const out = new ImageData(w, h);
      const od = out.data;
      for (let y = 0; y < h; y++) {
        const xOff = Math.sin((y / wl) * Math.PI * 2) * amp;
        for (let x = 0; x < w; x++) {
          const yOff = Math.cos((x / wl) * Math.PI * 2) * (amp * 0.5);
          const sx = Math.min(w - 1, Math.max(0, Math.round(x + xOff)));
          const sy = Math.min(h - 1, Math.max(0, Math.round(y + yOff)));
          const si = (sy * w + sx) * 4;
          const oi = (y * w + x) * 4;
          od[oi] = d[si];
          od[oi + 1] = d[si + 1];
          od[oi + 2] = d[si + 2];
          od[oi + 3] = d[si + 3];
        }
      }
      return out;
    },
  },

  kaleidoscope: {
    id: 'kaleidoscope',
    name: 'Kaleidoscope',
    category: 'Geometric',
    description: 'Classic PSP 8 radial symmetry kaleidoscope mirror.',
    params: [
      { key: 'petals', label: 'Number of Petals', type: 'range', min: 3, max: 16, step: 1, defaultValue: 6 },
      { key: 'angle', label: 'Rotation', type: 'range', min: 0, max: 360, step: 5, defaultValue: 0, unit: '°' },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const cx = w / 2;
      const cy = h / 2;
      const petals = Number(p.petals);
      const rot = (Number(p.angle) * Math.PI) / 180;
      const sector = (Math.PI * 2) / petals;
      const d = src.data;
      const out = new ImageData(w, h);
      const od = out.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const r = Math.hypot(dx, dy);
          let a = Math.atan2(dy, dx) + rot;
          if (a < 0) a += Math.PI * 2;
          let seg = a % sector;
          if (seg > sector / 2) seg = sector - seg;
          const sx = Math.min(w - 1, Math.max(0, Math.round(cx + Math.cos(seg) * r)));
          const sy = Math.min(h - 1, Math.max(0, Math.round(cy + Math.sin(seg) * r)));
          const si = (sy * w + sx) * 4;
          const oi = (y * w + x) * 4;
          od[oi] = d[si];
          od[oi + 1] = d[si + 1];
          od[oi + 2] = d[si + 2];
          od[oi + 3] = d[si + 3];
        }
      }
      return out;
    },
  },

  sunburst: {
    id: 'sunburst',
    name: 'Sunburst / Lens Flare',
    category: 'Photo & Texture',
    description: 'Classic PSP 8 illumination sunburst light ray overlay.',
    params: [
      { key: 'xPct', label: 'Light X %', type: 'range', min: 0, max: 100, step: 1, defaultValue: 70, unit: '%' },
      { key: 'yPct', label: 'Light Y %', type: 'range', min: 0, max: 100, step: 1, defaultValue: 30, unit: '%' },
      { key: 'brightness', label: 'Brightness', type: 'range', min: 15, max: 100, step: 1, defaultValue: 65, unit: '%' },
      { key: 'rays', label: 'Starburst Rays', type: 'range', min: 4, max: 20, step: 1, defaultValue: 10 },
    ],
    apply: (src, p) => {
      const w = src.width;
      const h = src.height;
      const lx = (Number(p.xPct) / 100) * w;
      const ly = (Number(p.yPct) / 100) * h;
      const bright = Number(p.brightness) / 100;
      const rays = Number(p.rays);
      const maxR = Math.hypot(w, h) * 0.55;
      const out = cloneImageData(src);
      const d = out.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - lx;
          const dy = y - ly;
          const dist = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const core = Math.exp(-(dist * dist) / (maxR * maxR * 0.04));
          const halo = Math.exp(-dist / (maxR * 0.25)) * 0.45;
          const ray = Math.pow(Math.abs(Math.cos(ang * (rays / 2))), 6) * Math.exp(-dist / (maxR * 0.4)) * 0.55;
          const glow = (core + halo + ray) * bright;
          if (glow > 0.005) {
            const i = (y * w + x) * 4;
            d[i] = clamp255(d[i] + glow * 255);
            d[i + 1] = clamp255(d[i + 1] + glow * 238);
            d[i + 2] = clamp255(d[i + 2] + glow * 195);
          }
        }
      }
      return out;
    },
  },

  scanlines: {
    id: 'scanlines',
    name: 'CRT Scanlines / Blinds',
    category: 'Photo & Texture',
    description: 'Retro monitor scanline or Venetian blind texture overlay.',
    params: [
      { key: 'spacing', label: 'Line Spacing', type: 'range', min: 2, max: 12, step: 1, defaultValue: 4, unit: 'px' },
      { key: 'opacity', label: 'Darkness', type: 'range', min: 10, max: 85, step: 5, defaultValue: 35, unit: '%' },
    ],
    apply: (src, p) => {
      const sp = Number(p.spacing);
      const mult = 1 - Number(p.opacity) / 100;
      const w = src.width;
      const h = src.height;
      const out = cloneImageData(src);
      const d = out.data;
      for (let y = 0; y < h; y++) {
        if (y % sp === 0) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const i = (row + x) * 4;
            d[i] = Math.round(d[i] * mult);
            d[i + 1] = Math.round(d[i + 1] * mult);
            d[i + 2] = Math.round(d[i + 2] * mult);
          }
        }
      }
      return out;
    },
  },

  'canvas-weave': {
    id: 'canvas-weave',
    name: 'Canvas Weave Texture',
    category: 'Photo & Texture',
    description: 'Subtle linen artist canvas relief texture.',
    params: [
      { key: 'scale', label: 'Thread Scale', type: 'range', min: 2, max: 12, step: 1, defaultValue: 4 },
      { key: 'depth', label: 'Texture Depth', type: 'range', min: 5, max: 60, step: 1, defaultValue: 22 },
    ],
    apply: (src, p) => {
      const sc = Number(p.scale);
      const depth = Number(p.depth);
      const w = src.width;
      const h = src.height;
      const out = cloneImageData(src);
      const d = out.data;
      for (let y = 0; y < h; y++) {
        const wy = Math.sin((y / sc) * Math.PI);
        for (let x = 0; x < w; x++) {
          const wx = Math.sin((x / sc) * Math.PI);
          const delta = (wx * 0.5 + wy * 0.5) * depth;
          const i = (y * w + x) * 4;
          d[i] = clamp255(d[i] + delta);
          d[i + 1] = clamp255(d[i + 1] + delta);
          d[i + 2] = clamp255(d[i + 2] + delta);
        }
      }
      return out;
    },
  },
};
