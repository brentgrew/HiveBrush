export function dilateOrErodeMask(
  mask: Uint8Array,
  w: number,
  h: number,
  radius: number
): Uint8Array {
  if (radius === 0) return new Uint8Array(mask);
  const absR = Math.min(32, Math.abs(Math.round(radius)));
  const isDilate = radius > 0;
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let best = isDilate ? 0 : 255;
      const x0 = Math.max(0, x - absR);
      const x1 = Math.min(w - 1, x + absR);
      for (let sx = x0; sx <= x1; sx++) {
        const v = mask[row + sx];
        if (isDilate ? v > best : v < best) best = v;
      }
      tmp[row + x] = best;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = isDilate ? 0 : 255;
      const y0 = Math.max(0, y - absR);
      const y1 = Math.min(h - 1, y + absR);
      for (let sy = y0; sy <= y1; sy++) {
        const v = tmp[sy * w + x];
        if (isDilate ? v > best : v < best) best = v;
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

export function featherMask(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  if (radius <= 0) return new Uint8Array(mask);
  const r = Math.min(64, Math.max(1, Math.round(radius)));
  const sigma = r / 2.2;
  const kSize = r * 2 + 1;
  const kernel = new Float32Array(kSize);
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = v;
    sum += v;
  }
  for (let i = 0; i < kSize; i++) kernel[i] /= sum;

  const tmp = new Float32Array(w * h);
  const out = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.min(w - 1, Math.max(0, x + k));
        acc += mask[row + sx] * kernel[k + r];
      }
      tmp[row + x] = acc;
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.min(h - 1, Math.max(0, y + k));
        acc += tmp[sy * w + x] * kernel[k + r];
      }
      out[y * w + x] = Math.max(0, Math.min(255, Math.round(acc)));
    }
  }
  return out;
}
