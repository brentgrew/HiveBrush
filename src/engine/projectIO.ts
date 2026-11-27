import { BlendMode, EditorDocument, Layer, TextLayerMeta } from '../types/editor';
import { compositeDocument, createCanvas, createHistoryEntry, genId } from './canvasEngine';

export interface SerializedHiveBrushProject {
  magic: 'HIVEBRUSH_PROJECT';
  version: 1;
  name: string;
  width: number;
  height: number;
  dpi: number;
  activeLayerId: string;
  guides: { orientation: 'h' | 'v'; position: number }[];
  layers: Array<{
    id: string;
    name: string;
    type: 'raster' | 'text';
    visible: boolean;
    opacity: number;
    blendMode: BlendMode;
    lockedAlpha: boolean;
    x: number;
    y: number;
    canvasDataUrl: string;
    maskDataUrl: string | null;
    maskEnabled: boolean;
    textMeta?: TextLayerMeta;
  }>;
}

export function serializeProject(doc: EditorDocument): string {
  const payload: SerializedHiveBrushProject = {
    magic: 'HIVEBRUSH_PROJECT',
    version: 1,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    dpi: doc.dpi,
    activeLayerId: doc.activeLayerId,
    guides: doc.guides,
    layers: doc.layers.map((l) => ({
      id: l.id,
      name: l.name,
      type: l.type,
      visible: l.visible,
      opacity: l.opacity,
      blendMode: l.blendMode,
      lockedAlpha: l.lockedAlpha,
      x: l.x,
      y: l.y,
      canvasDataUrl: l.canvas.toDataURL('image/png'),
      maskDataUrl: l.mask ? l.mask.toDataURL('image/png') : null,
      maskEnabled: l.maskEnabled,
      textMeta: l.textMeta,
    })),
  };
  return JSON.stringify(payload);
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}

export async function deserializeProject(
  jsonText: string,
  filePath: string | null,
  fallbackName: string,
  mdiIndex = 0
): Promise<EditorDocument> {
  const parsed = JSON.parse(jsonText) as SerializedHiveBrushProject;
  if (parsed.magic !== 'HIVEBRUSH_PROJECT') {
    throw new Error('Invalid .hivebrush project file.');
  }

  const layers: Layer[] = await Promise.all(
    parsed.layers.map(async (sl) => {
      const img = await loadImage(sl.canvasDataUrl);
      const canvas = createCanvas(img.width || parsed.width, img.height || parsed.height);
      canvas.getContext('2d')!.drawImage(img, 0, 0);

      let mask: HTMLCanvasElement | null = null;
      if (sl.maskDataUrl) {
        const mImg = await loadImage(sl.maskDataUrl);
        mask = createCanvas(mImg.width || parsed.width, mImg.height || parsed.height);
        mask.getContext('2d')!.drawImage(mImg, 0, 0);
      }

      return {
        id: sl.id || genId('layer'),
        name: sl.name,
        type: sl.type || 'raster',
        visible: sl.visible,
        opacity: sl.opacity,
        blendMode: sl.blendMode,
        lockedAlpha: sl.lockedAlpha,
        x: sl.x || 0,
        y: sl.y || 0,
        canvas,
        mask,
        maskEnabled: sl.maskEnabled ?? true,
        editingMask: false,
        textMeta: sl.textMeta,
      };
    })
  );

  const doc: EditorDocument = {
    id: genId('doc'),
    name: parsed.name || fallbackName,
    filePath,
    width: parsed.width,
    height: parsed.height,
    dpi: parsed.dpi || 72,
    layers,
    activeLayerId: layers.some((l) => l.id === parsed.activeLayerId)
      ? parsed.activeLayerId
      : layers[layers.length - 1]?.id || '',
    selection: null,
    aiMask: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dirty: false,
    history: [],
    historyIndex: 0,
    mdiRect: {
      x: 24 + (mdiIndex % 6) * 28,
      y: 20 + (mdiIndex % 6) * 28,
      width: Math.min(920, Math.max(540, parsed.width + 80)),
      height: Math.min(680, Math.max(420, parsed.height + 90)),
      maximized: false,
      minimized: false,
      zIndex: 10 + mdiIndex,
    },
    guides: parsed.guides || [],
    cloneSource: null,
  };
  doc.history = [createHistoryEntry(doc, 'Open Project')];
  return doc;
}

export async function createDocumentFromImageUrl(
  dataUrl: string,
  name: string,
  filePath: string | null,
  mdiIndex = 0
): Promise<EditorDocument> {
  const img = await loadImage(dataUrl);
  const w = img.naturalWidth || img.width || 800;
  const h = img.naturalHeight || img.height || 600;
  const canvas = createCanvas(w, h);
  canvas.getContext('2d')!.drawImage(img, 0, 0);

  const bgLayer: Layer = {
    id: genId('layer'),
    name: 'Background',
    type: 'raster',
    visible: true,
    opacity: 100,
    blendMode: 'normal',
    lockedAlpha: false,
    x: 0,
    y: 0,
    canvas,
    mask: null,
    maskEnabled: true,
    editingMask: false,
  };

  const doc: EditorDocument = {
    id: genId('doc'),
    name,
    filePath,
    width: w,
    height: h,
    dpi: 72,
    layers: [bgLayer],
    activeLayerId: bgLayer.id,
    selection: null,
    aiMask: null,
    zoom: w > 1200 || h > 850 ? Math.min(0.85, Math.min(900 / w, 620 / h)) : 1,
    panX: 0,
    panY: 0,
    dirty: false,
    history: [],
    historyIndex: 0,
    mdiRect: {
      x: 24 + (mdiIndex % 6) * 28,
      y: 20 + (mdiIndex % 6) * 28,
      width: Math.min(940, Math.max(540, w + 76)),
      height: Math.min(680, Math.max(440, h + 92)),
      maximized: false,
      minimized: false,
      zIndex: 10 + mdiIndex,
    },
    guides: [],
    cloneSource: null,
  };
  doc.history = [createHistoryEntry(doc, `Open ${name}`)];
  return doc;
}

function encodeCanvasToBmpDataUrl(canvas: HTMLCanvasElement): string {
  const w = canvas.width;
  const h = canvas.height;
  const img = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const rowSize = Math.floor((24 * w + 31) / 32) * 4;
  const pixelArraySize = rowSize * h;
  const fileSize = 54 + pixelArraySize;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // BMP header
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  // DIB header
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  for (let y = 0; y < h; y++) {
    const srcY = h - 1 - y;
    const dstRow = 54 + y * rowSize;
    for (let x = 0; x < w; x++) {
      const si = (srcY * w + x) * 4;
      const a = img[si + 3] / 255;
      const r = Math.round(img[si] * a + 255 * (1 - a));
      const g = Math.round(img[si + 1] * a + 255 * (1 - a));
      const b = Math.round(img[si + 2] * a + 255 * (1 - a));
      const di = dstRow + x * 3;
      bytes[di] = b;
      bytes[di + 1] = g;
      bytes[di + 2] = r;
    }
  }

  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:image/bmp;base64,${btoa(binary)}`;
}

export function renderDocumentToFormat(
  doc: EditorDocument,
  format: 'png' | 'jpg' | 'webp' | 'bmp',
  quality = 0.92,
  bgColorForOpaque = '#ffffff'
): string {
  const flat = compositeDocument(doc);
  if (format === 'bmp') {
    return encodeCanvasToBmpDataUrl(flat);
  }
  if (format === 'jpg') {
    const opaque = createCanvas(flat.width, flat.height, bgColorForOpaque);
    opaque.getContext('2d')!.drawImage(flat, 0, 0);
    return opaque.toDataURL('image/jpeg', quality);
  }
  if (format === 'webp') {
    return flat.toDataURL('image/webp', quality);
  }
  return flat.toDataURL('image/png');
}

export function triggerBrowserDownload(filename: string, dataUrlOrText: string, isText = false): void {
  const a = document.createElement('a');
  if (isText) {
    const blob = new Blob([dataUrlOrText], { type: 'application/json' });
    a.href = URL.createObjectURL(blob);
  } else {
    a.href = dataUrlOrText;
  }
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (isText) {
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
}
