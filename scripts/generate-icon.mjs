import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderHiveBrushIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    if (a === 255) {
      buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255;
    } else {
      const alpha = a / 255;
      const inv = 1 - alpha;
      buf[i] = Math.round(buf[i] * inv + r * alpha);
      buf[i + 1] = Math.round(buf[i + 1] * inv + g * alpha);
      buf[i + 2] = Math.round(buf[i + 2] * inv + b * alpha);
      buf[i + 3] = Math.min(255, Math.round(buf[i + 3] + a * (1 - buf[i + 3] / 255)));
    }
  };

  const s = size / 64;
  // Classic Win2K/XP beveled frame + rich cobalt backdrop
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / s;
      const ny = y / s;
      if (nx < 3 || ny < 3 || nx > 60 || ny > 60) continue;

      // Drop shadow bottom-right
      if (nx > 57 || ny > 57) {
        setPx(x, y, 16, 20, 32, 160);
        continue;
      }
      // Classic 3D outset border
      if (nx < 5 || ny < 5) {
        setPx(x, y, 255, 255, 255, 255);
      } else if (nx > 55 || ny > 55) {
        setPx(x, y, 42, 48, 66, 255);
      } else {
        // Warm cream wooden artist palette card
        const grad = (ny - 5) / 50;
        const r = Math.round(252 - grad * 28);
        const g = Math.round(236 - grad * 36);
        const b = Math.round(186 - grad * 48);
        setPx(x, y, r, g, b, 255);
      }
    }
  }

  const fillCircle = (cx, cy, rad, r, g, b) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x / s - cx, y / s - cy);
        if (d <= rad) {
          const edge = d > rad - 1.2 ? Math.max(0, (rad - d) / 1.2) : 1;
          const shine = Math.max(0, 1 - Math.hypot(x / s - (cx - rad * 0.3), y / s - (cy - rad * 0.3)) / (rad * 0.9)) * 70;
          setPx(
            x,
            y,
            Math.min(255, Math.round(r + shine)),
            Math.min(255, Math.round(g + shine)),
            Math.min(255, Math.round(b + shine)),
            Math.round(edge * 255)
          );
        }
      }
    }
  };

  // Paint dabs (Crimson, Teal, Royal Blue, Gold)
  fillCircle(19, 20, 8.5, 218, 46, 56);
  fillCircle(41, 18, 8.2, 34, 158, 142);
  fillCircle(20, 41, 8.2, 26, 68, 152);
  fillCircle(39, 39, 7.2, 240, 182, 20);

  // Diagonal classic paintbrush across lower-right
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / s;
      const ny = y / s;
      // Distance to segment (29, 29) -> (59, 59)
      const vx = 30, vy = 30;
      const t = Math.max(0, Math.min(1, ((nx - 29) * vx + (ny - 29) * vy) / (vx * vx + vy * vy)));
      const px = 29 + t * vx;
      const py = 29 + t * vy;
      const dist = Math.hypot(nx - px, ny - py);
      const halfW = t < 0.24 ? 4.6 * (t / 0.24 + 0.35) : 3.2;
      if (dist <= halfW) {
        if (t < 0.24) {
          // Purple/gold AI sparkle tip!
          setPx(x, y, 138, 43, 226, 255);
        } else if (t < 0.36) {
          // Silver ferrule
          setPx(x, y, 210, 216, 226, 255);
        } else {
          // Classic wooden handle
          setPx(x, y, 92, 52, 24, 255);
        }
      }
    }
  }

  return encodePng(size, size, buf);
}

const sizes = [32, 64];
const pngs = sizes.map((sz) => ({ size: sz, data: renderHiveBrushIcon(sz) }));

// Build ICO header + directory + PNG payloads
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // ICO type
header.writeUInt16LE(pngs.length, 4);

const dirEntries = [];
let offset = 6 + pngs.length * 16;
for (const p of pngs) {
  const entry = Buffer.alloc(16);
  entry[0] = p.size >= 256 ? 0 : p.size;
  entry[1] = p.size >= 256 ? 0 : p.size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(p.data.length, 8);
  entry.writeUInt32LE(offset, 12);
  dirEntries.push(entry);
  offset += p.data.length;
}

const ico = Buffer.concat([header, ...dirEntries, ...pngs.map((p) => p.data)]);
const outDir = path.resolve('assets');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'hivebrush.ico');
fs.writeFileSync(outPath, ico);
console.log(`Generated ${outPath} (${ico.length} bytes)`);
