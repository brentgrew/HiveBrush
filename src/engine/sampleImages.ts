import { EditorDocument, Layer } from '../types/editor';
import { createHistoryEntry, createLayer, genId, renderTextMetaToCanvas } from './canvasEngine';

export function createBlankDocument(
  name: string,
  width: number,
  height: number,
  bgFill: string,
  dpi = 72,
  mdiIndex = 0
): EditorDocument {
  const bg = createLayer(width, height, bgFill === 'transparent' ? 'Raster 1' : 'Background', bgFill);
  const doc: EditorDocument = {
    id: genId('doc'),
    name,
    filePath: null,
    width,
    height,
    dpi,
    layers: [bg],
    activeLayerId: bg.id,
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
      y: 18 + (mdiIndex % 6) * 28,
      width: Math.min(920, Math.max(540, width + 76)),
      height: Math.min(680, Math.max(430, height + 92)),
      maximized: false,
      minimized: false,
      zIndex: 10 + mdiIndex,
    },
    guides: [],
    cloneSource: null,
  };
  doc.history = [createHistoryEntry(doc, 'New Image')];
  return doc;
}

/**
 * Generates a rich, multi-layered scenic landscape canvas so users immediately
 * see real layers, blend modes, gradients, foliage, and photography-like detail
 * ready for editing, effects, retouching, and SwarmUI inpainting.
 */
export function createSampleLandscapeDocument(mdiIndex = 0): EditorDocument {
  const w = 900;
  const h = 600;

  // Layer 1: Sunset Sky & Lake Base
  const skyLayer = createLayer(w, h, 'Background (Sky & Lake)', '#182442');
  const sctx = skyLayer.canvas.getContext('2d')!;
  const skyGrad = sctx.createLinearGradient(0, 0, 0, h * 0.62);
  skyGrad.addColorStop(0, '#102048');
  skyGrad.addColorStop(0.32, '#3a4680');
  skyGrad.addColorStop(0.62, '#c86058');
  skyGrad.addColorStop(0.84, '#f59c42');
  skyGrad.addColorStop(1, '#ffe49e');
  sctx.fillStyle = skyGrad;
  sctx.fillRect(0, 0, w, h * 0.63);

  // Glowing sun disc
  const sunX = 590;
  const sunY = 268;
  const sunGlow = sctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 210);
  sunGlow.addColorStop(0, 'rgba(255,253,235,1)');
  sunGlow.addColorStop(0.18, 'rgba(255,230,150,0.92)');
  sunGlow.addColorStop(0.45, 'rgba(255,150,70,0.45)');
  sunGlow.addColorStop(1, 'rgba(255,120,60,0)');
  sctx.fillStyle = sunGlow;
  sctx.fillRect(sunX - 220, sunY - 220, 440, 440);

  // Soft clouds
  for (let i = 0; i < 16; i++) {
    const cx = (i * 79 + 40) % w;
    const cy = 62 + (i % 5) * 34;
    const cw = 90 + (i % 4) * 45;
    const ch = 14 + (i % 3) * 8;
    const cg = sctx.createRadialGradient(cx, cy, 4, cx, cy, cw);
    cg.addColorStop(0, 'rgba(255,222,190,0.52)');
    cg.addColorStop(1, 'rgba(255,180,140,0)');
    sctx.fillStyle = cg;
    sctx.beginPath();
    sctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
    sctx.fill();
  }

  // Lake reflection base
  const waterY = Math.round(h * 0.62);
  const waterGrad = sctx.createLinearGradient(0, waterY, 0, h);
  waterGrad.addColorStop(0, '#c8724e');
  waterGrad.addColorStop(0.25, '#594265');
  waterGrad.addColorStop(0.65, '#222b49');
  waterGrad.addColorStop(1, '#0e1528');
  sctx.fillStyle = waterGrad;
  sctx.fillRect(0, waterY, w, h - waterY);

  // Shimmering sun ripples on lake
  for (let y = waterY + 4; y < h - 8; y += 5) {
    const t = (y - waterY) / (h - waterY);
    const spread = 16 + t * 115;
    sctx.fillStyle = `rgba(255, ${Math.round(225 - t * 65)}, ${Math.round(150 - t * 60)}, ${0.52 - t * 0.34})`;
    const segW = spread * (0.6 + Math.sin(y * 0.45) * 0.4);
    sctx.fillRect(sunX - segW / 2 + Math.sin(y * 0.3) * 10, y, segW, 2.2);
  }

  // Layer 2: Distant & Mid Mountains
  const mtnLayer = createLayer(w, h, 'Alpine Peaks');
  const mctx = mtnLayer.canvas.getContext('2d')!;
  const drawRange = (pts: [number, number][], topCol: string, botCol: string) => {
    const g = mctx.createLinearGradient(0, 140, 0, waterY);
    g.addColorStop(0, topCol);
    g.addColorStop(1, botCol);
    mctx.fillStyle = g;
    mctx.beginPath();
    mctx.moveTo(0, waterY);
    pts.forEach(([x, y]) => mctx.lineTo(x, y));
    mctx.lineTo(w, waterY);
    mctx.closePath();
    mctx.fill();
  };
  drawRange(
    [
      [0, 310],
      [90, 232],
      [185, 278],
      [300, 178],
      [410, 265],
      [510, 215],
      [645, 292],
      [760, 200],
      [900, 275],
    ],
    '#5e4b73',
    '#343055'
  );
  // Snow caps on back peaks
  mctx.fillStyle = 'rgba(255,235,215,0.52)';
  mctx.beginPath();
  mctx.moveTo(300, 178);
  mctx.lineTo(265, 215);
  mctx.lineTo(295, 206);
  mctx.lineTo(315, 224);
  mctx.lineTo(342, 210);
  mctx.closePath();
  mctx.fill();

  drawRange(
    [
      [0, 345],
      [120, 272],
      [220, 326],
      [355, 255],
      [470, 345],
      [620, 340],
      [740, 268],
      [840, 310],
      [900, 290],
    ],
    '#2f2d4b',
    '#181c33'
  );

  // Layer 3: Foreground Shoreline & Pine Silhouettes + Red Cabin
  const fgLayer = createLayer(w, h, 'Foreground Pines & Cabin');
  const fctx = fgLayer.canvas.getContext('2d')!;
  fctx.fillStyle = '#101826';
  fctx.beginPath();
  fctx.moveTo(0, waterY + 25);
  fctx.quadraticCurveTo(160, waterY - 8, 315, waterY + 42);
  fctx.quadraticCurveTo(155, waterY + 65, 0, waterY + 86);
  fctx.closePath();
  fctx.fill();

  const drawPine = (px: number, py: number, scale: number) => {
    fctx.fillStyle = '#0c1522';
    for (let tier = 0; tier < 4; tier++) {
      const tw = (22 - tier * 3.5) * scale;
      const th = 22 * scale;
      const ty = py - tier * 15 * scale;
      fctx.beginPath();
      fctx.moveTo(px, ty - th);
      fctx.lineTo(px - tw, ty);
      fctx.lineTo(px + tw, ty);
      fctx.closePath();
      fctx.fill();
    }
    fctx.fillRect(px - 2.5 * scale, py, 5 * scale, 12 * scale);
  };

  drawPine(48, waterY + 18, 1.5);
  drawPine(94, waterY + 12, 1.25);
  drawPine(138, waterY + 14, 1.05);
  drawPine(248, waterY + 28, 0.9);
  drawPine(820, waterY + 12, 1.45);
  drawPine(864, waterY + 24, 1.65);

  // Cozy lakeside red cabin (fun target for SwarmUI Inpainting / Clone / Retouch!)
  fctx.fillStyle = '#7a2520';
  fctx.fillRect(162, waterY - 22, 54, 34);
  fctx.fillStyle = '#3b1c1c';
  fctx.beginPath();
  fctx.moveTo(154, waterY - 21);
  fctx.lineTo(189, waterY - 46);
  fctx.lineTo(224, waterY - 21);
  fctx.closePath();
  fctx.fill();
  // Warm lit cabin window
  fctx.fillStyle = '#ffd66b';
  fctx.fillRect(174, waterY - 12, 12, 12);
  fctx.fillRect(194, waterY - 12, 12, 12);

  // Sailboat on lake
  fctx.fillStyle = '#241a22';
  fctx.beginPath();
  fctx.moveTo(468, waterY + 62);
  fctx.lineTo(522, waterY + 62);
  fctx.lineTo(510, waterY + 72);
  fctx.lineTo(476, waterY + 72);
  fctx.closePath();
  fctx.fill();
  fctx.fillStyle = '#fff3de';
  fctx.beginPath();
  fctx.moveTo(494, waterY + 10);
  fctx.lineTo(494, waterY + 58);
  fctx.lineTo(518, waterY + 58);
  fctx.closePath();
  fctx.fill();
  fctx.fillStyle = '#f2c79d';
  fctx.beginPath();
  fctx.moveTo(491, waterY + 18);
  fctx.lineTo(491, waterY + 58);
  fctx.lineTo(472, waterY + 58);
  fctx.closePath();
  fctx.fill();

  // Layer 4: Subtle Warm Glow (Overlay blend mode demo!)
  const glowLayer = createLayer(w, h, 'Atmospheric Sun Glow');
  glowLayer.blendMode = 'screen';
  glowLayer.opacity = 38;
  const gctx = glowLayer.canvas.getContext('2d')!;
  const radG = gctx.createRadialGradient(sunX, sunY, 30, sunX, sunY, 440);
  radG.addColorStop(0, 'rgba(255, 210, 120, 0.85)');
  radG.addColorStop(0.55, 'rgba(255, 130, 80, 0.25)');
  radG.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = radG;
  gctx.fillRect(0, 0, w, h);

  // Layer 5: Editable Vector-style Text Watermark (off by default or crisp subtle badge)
  const textLayer: Layer = createLayer(w, h, 'Title Watermark', undefined, 'text');
  textLayer.opacity = 82;
  textLayer.textMeta = {
    text: 'ALPINE SUNSET',
    x: 34,
    y: 536,
    font: 'Georgia',
    size: 26,
    bold: true,
    italic: false,
    underline: false,
    align: 'left',
    fillColor: '#fff4dc',
    strokeColor: '#1a1e34',
    strokeWidth: 2,
  };
  renderTextMetaToCanvas(textLayer.canvas, textLayer.textMeta);

  const doc: EditorDocument = {
    id: genId('doc'),
    name: 'Alpine_Sunset.hivebrush',
    filePath: null,
    width: w,
    height: h,
    dpi: 72,
    layers: [skyLayer, mtnLayer, fgLayer, glowLayer, textLayer],
    activeLayerId: fgLayer.id,
    selection: null,
    aiMask: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dirty: false,
    history: [],
    historyIndex: 0,
    mdiRect: {
      x: 20 + (mdiIndex % 5) * 28,
      y: 16 + (mdiIndex % 5) * 24,
      width: 960,
      height: 675,
      maximized: true,
      minimized: false,
      zIndex: 10 + mdiIndex,
    },
    guides: [],
    cloneSource: null,
  };
  doc.history = [createHistoryEntry(doc, 'Open Sample Scene')];
  return doc;
}

export function createSampleStudioStillLife(mdiIndex = 0): EditorDocument {
  const w = 800;
  const h = 600;
  const bg = createLayer(w, h, 'Studio Backdrop', '#1f232c');
  const ctx = bg.canvas.getContext('2d')!;

  const wallGrad = ctx.createRadialGradient(340, 210, 40, 400, 300, 520);
  wallGrad.addColorStop(0, '#4f5a72');
  wallGrad.addColorStop(0.55, '#2a303f');
  wallGrad.addColorStop(1, '#12151d');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, 410);

  // Tabletop
  const tableGrad = ctx.createLinearGradient(0, 410, 0, h);
  tableGrad.addColorStop(0, '#5a4636');
  tableGrad.addColorStop(1, '#261d17');
  ctx.fillStyle = tableGrad;
  ctx.fillRect(0, 410, w, h - 410);

  // Objects Layer
  const objs = createLayer(w, h, 'Studio Spheres');
  const octx = objs.canvas.getContext('2d')!;

  const drawSphere = (cx: number, cy: number, r: number, cLight: string, cMid: string, cDark: string) => {
    // Contact shadow
    const sh = octx.createRadialGradient(cx + r * 0.25, cy + r * 0.96, 8, cx + r * 0.25, cy + r * 0.96, r * 1.15);
    sh.addColorStop(0, 'rgba(0,0,0,0.65)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = sh;
    octx.beginPath();
    octx.ellipse(cx + r * 0.25, cy + r * 0.96, r * 1.15, r * 0.26, 0, 0, Math.PI * 2);
    octx.fill();

    // Sphere body
    const g = octx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.08, cx, cy, r);
    g.addColorStop(0, cLight);
    g.addColorStop(0.45, cMid);
    g.addColorStop(1, cDark);
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(cx, cy, r, 0, Math.PI * 2);
    octx.fill();
  };

  drawSphere(285, 330, 118, '#ffcdc4', '#d83a2e', '#4c0b0b');
  drawSphere(495, 365, 84, '#d9f4ff', '#2882c8', '#0a294d');
  drawSphere(395, 412, 54, '#fff8c7', '#e6b229', '#5a3b04');

  const doc: EditorDocument = {
    id: genId('doc'),
    name: 'Studio_Color_Test.hivebrush',
    filePath: null,
    width: w,
    height: h,
    dpi: 96,
    layers: [bg, objs],
    activeLayerId: objs.id,
    selection: null,
    aiMask: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dirty: false,
    history: [],
    historyIndex: 0,
    mdiRect: {
      x: 44 + (mdiIndex % 5) * 28,
      y: 36 + (mdiIndex % 5) * 24,
      width: 860,
      height: 660,
      maximized: false,
      minimized: false,
      zIndex: 12 + mdiIndex,
    },
    guides: [],
    cloneSource: null,
  };
  doc.history = [createHistoryEntry(doc, 'Open Studio Test')];
  return doc;
}
