export type ThemeId =
  | 'classic'
  | 'high-contrast'
  | 'dark'
  | 'black'
  | 'purple'
  | 'blue'
  | 'pink';

export interface ThemeInfo {
  id: ThemeId;
  label: string;
  description: string;
  swatch: string;
  accent: string;
}

export const THEMES: ThemeInfo[] = [
  { id: 'classic', label: 'Classic', description: 'Authentic JASC Paint Shop Pro 8 (Win2K/XP Silver)', swatch: '#d4d0c8', accent: '#0a246a' },
  { id: 'high-contrast', label: 'High Contrast', description: 'High-visibility stark contrast retro bevels', swatch: '#000000', accent: '#ffff00' },
  { id: 'dark', label: 'Dark', description: 'Charcoal retro studio with metallic bevels', swatch: '#2b2e33', accent: '#3d6da8' },
  { id: 'black', label: 'Black', description: 'Pure obsidian OLED retro workspace', swatch: '#08080a', accent: '#5a6370' },
  { id: 'purple', label: 'Purple', description: 'Royal amethyst & twilight violet classic UI', swatch: '#35244a', accent: '#9b5de5' },
  { id: 'blue', label: 'Blue', description: 'Windows XP Luna Cobalt steel-blue chrome', swatch: '#cadbf2', accent: '#0054e3' },
  { id: 'pink', label: 'Pink', description: 'Y2K Sakura rose & magenta classic chrome', swatch: '#f2d5e3', accent: '#c72c72' },
];

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const BLEND_MODES: { value: BlendMode; label: string; composite: GlobalCompositeOperation }[] = [
  { value: 'normal', label: 'Normal', composite: 'source-over' },
  { value: 'multiply', label: 'Multiply', composite: 'multiply' },
  { value: 'screen', label: 'Screen', composite: 'screen' },
  { value: 'overlay', label: 'Overlay', composite: 'overlay' },
  { value: 'darken', label: 'Darken', composite: 'darken' },
  { value: 'lighten', label: 'Lighten', composite: 'lighten' },
  { value: 'color-dodge', label: 'Dodge (Color Dodge)', composite: 'color-dodge' },
  { value: 'color-burn', label: 'Burn (Color Burn)', composite: 'color-burn' },
  { value: 'hard-light', label: 'Hard Light', composite: 'hard-light' },
  { value: 'soft-light', label: 'Soft Light', composite: 'soft-light' },
  { value: 'difference', label: 'Difference', composite: 'difference' },
  { value: 'exclusion', label: 'Exclusion', composite: 'exclusion' },
  { value: 'hue', label: 'Hue', composite: 'hue' },
  { value: 'saturation', label: 'Saturation', composite: 'saturation' },
  { value: 'color', label: 'Color', composite: 'color' },
  { value: 'luminosity', label: 'Luminosity', composite: 'luminosity' },
];

export type ToolId =
  | 'pan'
  | 'zoom'
  | 'pick'
  | 'crop'
  | 'select-rect'
  | 'select-ellipse'
  | 'select-lasso'
  | 'select-poly'
  | 'magic-wand'
  | 'dropper'
  | 'brush'
  | 'airbrush'
  | 'pencil'
  | 'color-replacer'
  | 'clone'
  | 'eraser'
  | 'bg-eraser'
  | 'fill'
  | 'gradient'
  | 'text'
  | 'shape'
  | 'lighten-darken'
  | 'dodge-burn'
  | 'soften-sharpen'
  | 'smudge'
  | 'saturation'
  | 'red-eye'
  | 'scratch-remover'
  | 'warp'
  | 'ai-mask';

export type BrushShape = 'round' | 'square' | 'calligraphy' | 'soft' | 'scatter' | 'star';
export type ShapeKind = 'rect' | 'round-rect' | 'ellipse' | 'line' | 'arrow' | 'polygon' | 'star';
export type GradientKind = 'linear' | 'radial' | 'conic';
export type WarpMode =
  | 'push'
  | 'contract'
  | 'expand'
  | 'twirl-cw'
  | 'twirl-ccw'
  | 'noise'
  | 'iron-out'
  | 'unwarp';
export type WarpEdgeMode = 'wraparound' | 'repeat' | 'background' | 'transparent';
export type ScratchBoxStyle = 'rect' | 'beveled';
export type SelectionOp = 'replace' | 'add' | 'subtract';

export interface ToolSettings {
  // Brush & general paint
  brushSize: number;
  brushHardness: number; // 0..100
  brushOpacity: number; // 1..100
  brushStep: number; // 5..100 (% spacing)
  brushShape: BrushShape;
  brushBlendMode: BlendMode;
  brushDensity: number; // 1..100 (airbrush flow)
  // Retouch
  retouchMode: 'lighten' | 'darken';
  softenMode: 'soften' | 'sharpen';
  saturationMode: 'up' | 'down';
  retouchStrength: number; // 1..100
  // Scratch Remover (PSP 8)
  scratchWidth: number; // 4..200
  scratchBoxStyle: ScratchBoxStyle;
  // Warp Brush (PSP 8)
  warpMode: WarpMode;
  warpSize: number; // 4..500
  warpHardness: number; // 0..100
  warpStrength: number; // 1..100
  warpStep: number; // 1..100
  warpNoise: number; // 0..100
  warpEdgeMode: WarpEdgeMode;
  // Clone
  cloneAligned: boolean;
  cloneSampleMerged: boolean;
  // Selection
  selectionOp: SelectionOp;
  selectionFeather: number;
  selectionAntiAlias: boolean;
  wandTolerance: number;
  wandContiguous: boolean;
  wandSampleMerged: boolean;
  // Flood fill & gradient
  fillTolerance: number;
  fillSampleMerged: boolean;
  fillOpacity: number;
  fillType: 'solid' | 'linear' | 'radial' | 'pattern';
  gradientKind: GradientKind;
  gradientReverse: boolean;
  // Eraser
  bgEraserTolerance: number;
  // Shapes
  shapeKind: ShapeKind;
  shapeStrokeWidth: number;
  shapeFill: boolean;
  shapeStroke: boolean;
  shapeDash: 'solid' | 'dashed' | 'dotted';
  shapeSides: number;
  // Text
  textFont: string;
  textSize: number;
  textBold: boolean;
  textItalic: boolean;
  textUnderline: boolean;
  textAlign: 'left' | 'center' | 'right';
  textStrokeWidth: number;
  // Crop
  cropAspect: 'free' | '1:1' | '4:3' | '3:2' | '16:9' | '9:16';
  // AI Mask Brush
  aiMaskMode: 'paint' | 'erase';
  aiMaskSize: number;
  aiMaskOpacity: number; // 10..100 (% visual overlay opacity)
}

export type MaterialStyleType = 'color' | 'gradient' | 'pattern' | 'none';

export interface MaterialSlot {
  type: MaterialStyleType;
  color: string; // hex #rrggbb
  gradientColors: [string, string];
  gradientAngle: number;
  patternId: string;
}

export interface MaterialState {
  foreground: MaterialSlot; // Stroke / Primary (left click in PSP 8)
  background: MaterialSlot; // Fill / Secondary (right click in PSP 8)
  recentColors: string[];
}

export interface TextLayerMeta {
  text: string;
  x: number;
  y: number;
  font: string;
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
}

export interface Layer {
  id: string;
  name: string;
  type: 'raster' | 'text';
  visible: boolean;
  opacity: number; // 0..100
  blendMode: BlendMode;
  lockedAlpha: boolean;
  x: number;
  y: number;
  canvas: HTMLCanvasElement;
  mask: HTMLCanvasElement | null; // grayscale mask (white=visible, black=hidden)
  maskEnabled: boolean;
  editingMask: boolean;
  textMeta?: TextLayerMeta;
}

export interface SelectionState {
  mask: Uint8Array; // width * height, 0..255
  width: number;
  height: number;
  bounds: { x: number; y: number; w: number; h: number } | null;
}

export interface HistoryLayerSnapshot {
  id: string;
  name: string;
  type: 'raster' | 'text';
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  lockedAlpha: boolean;
  x: number;
  y: number;
  imageData: ImageData;
  maskData: ImageData | null;
  maskEnabled: boolean;
  editingMask: boolean;
  textMeta?: TextLayerMeta;
}

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  width: number;
  height: number;
  activeLayerId: string;
  layers: HistoryLayerSnapshot[];
  selectionMask: Uint8Array | null;
  aiMask: Uint8Array | null;
}

export interface MDIWindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized: boolean;
  minimized: boolean;
  zIndex: number;
}

export interface DetectedObjectSegment {
  id: string;
  label: string;
  score: number;
  color: string;
  mask: Uint8Array; // doc.width * doc.height (0 or 255)
  bounds: { x: number; y: number; w: number; h: number };
  labelAnchor: { x: number; y: number };
  contours: Float32Array[]; // interleaved [x0, y0, x1, y1, ...] closed contour polylines in doc coords
  area: number;
}

export interface EditorDocument {
  id: string;
  name: string;
  filePath: string | null;
  width: number;
  height: number;
  dpi: number;
  layers: Layer[];
  activeLayerId: string;
  selection: SelectionState | null;
  aiMask: Uint8Array | null; // width * height (0..255) for SwarmUI Inpainting Mask (always white overlay)
  detectedObjects?: DetectedObjectSegment[];
  zoom: number; // 0.1 to 16
  panX: number;
  panY: number;
  dirty: boolean;
  history: HistoryEntry[];
  historyIndex: number;
  mdiRect: MDIWindowRect;
  guides: { orientation: 'h' | 'v'; position: number }[];
  cloneSource: { x: number; y: number; layerId?: string } | null;
}

export type SwarmMode = 'generate' | 'inpaint';

export type AiProviderId =
  | 'swarm'
  | 'gemini'
  | 'openai'
  | 'grok'
  | 'stability'
  | 'flux'
  | 'comfyui';

export interface AiProviderConfig {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  isLocal: boolean;
  hasModelsLoras: boolean;
  hasGenerationSettings: boolean;
  defaultModel: string;
  models: string[];
  gradStart: string;
  gradMid: string;
  gradEnd: string;
  glowColor: string;
  coreColor: string;
  apiKeyPlaceholder?: string;
}

export const AI_PROVIDERS: AiProviderConfig[] = [
  {
    id: 'swarm',
    label: 'SwarmUI (Local)',
    shortLabel: 'SwarmUI',
    isLocal: true,
    hasModelsLoras: true,
    hasGenerationSettings: true,
    defaultModel: '',
    models: [],
    gradStart: '#4b1a8a',
    gradMid: '#7a28cb',
    gradEnd: '#9d5df0',
    glowColor: '#b77dff',
    coreColor: '#e2c4ff',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (Nano Banana / Imagen)',
    shortLabel: 'Gemini',
    isLocal: false,
    hasModelsLoras: false,
    hasGenerationSettings: false,
    defaultModel: 'gemini-2.5-flash-image',
    models: ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview', 'imagen-3.0-generate-002'],
    gradStart: '#0d47a1',
    gradMid: '#1a73e8',
    gradEnd: '#4fc3f7',
    glowColor: '#64b5f6',
    coreColor: '#e1f5fe',
    apiKeyPlaceholder: 'AIza...',
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT Image / DALL-E 3)',
    shortLabel: 'OpenAI',
    isLocal: false,
    hasModelsLoras: false,
    hasGenerationSettings: false,
    defaultModel: 'gpt-image-1',
    models: ['gpt-image-1', 'dall-e-3', 'dall-e-2'],
    gradStart: '#065f46',
    gradMid: '#10a37f',
    gradEnd: '#34d399',
    glowColor: '#6ee7b7',
    coreColor: '#d1fae5',
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'grok',
    label: 'xAI Grok (Aurora)',
    shortLabel: 'Grok',
    isLocal: false,
    hasModelsLoras: false,
    hasGenerationSettings: false,
    defaultModel: 'grok-2-image',
    models: ['grok-2-image'],
    gradStart: '#92400e',
    gradMid: '#d97706',
    gradEnd: '#fbbf24',
    glowColor: '#fcd34d',
    coreColor: '#fef3c7',
    apiKeyPlaceholder: 'xai-...',
  },
  {
    id: 'stability',
    label: 'Stability AI (SD3.5 / Ultra)',
    shortLabel: 'Stability',
    isLocal: false,
    hasModelsLoras: false,
    hasGenerationSettings: false,
    defaultModel: 'sd3.5-large',
    models: ['sd3.5-large', 'sd3.5-medium', 'stable-image-ultra', 'stable-image-core'],
    gradStart: '#881337',
    gradMid: '#e11d48',
    gradEnd: '#fb7185',
    glowColor: '#fda4af',
    coreColor: '#ffe4e6',
    apiKeyPlaceholder: 'sk-...',
  },
  {
    id: 'flux',
    label: 'Black Forest Labs (FLUX)',
    shortLabel: 'FLUX',
    isLocal: false,
    hasModelsLoras: false,
    hasGenerationSettings: false,
    defaultModel: 'flux-pro-1.1',
    models: ['flux-pro-1.1', 'flux-pro-1.1-ultra', 'flux-dev', 'flux-kontext-pro'],
    gradStart: '#1e3a8a',
    gradMid: '#0284c7',
    gradEnd: '#38bdf8',
    glowColor: '#7dd3fc',
    coreColor: '#e0f2fe',
    apiKeyPlaceholder: 'bfl-...',
  },
  {
    id: 'comfyui',
    label: 'ComfyUI (Local)',
    shortLabel: 'ComfyUI',
    isLocal: true,
    hasModelsLoras: true,
    hasGenerationSettings: true,
    defaultModel: 'default',
    models: ['default'],
    gradStart: '#701a75',
    gradMid: '#c026d3',
    gradEnd: '#e879f9',
    glowColor: '#f0abfc',
    coreColor: '#fae8ff',
  },
];

export function getAiProviderConfig(id: AiProviderId): AiProviderConfig {
  return AI_PROVIDERS.find((p) => p.id === id) || AI_PROVIDERS[0];
}

export const SWARM_SAMPLERS: { value: string; label: string }[] = [
  { value: '', label: 'Model Default (Auto)' },
  { value: 'euler', label: 'Euler' },
  { value: 'euler_ancestral', label: 'Euler Ancestral' },
  { value: 'dpmpp_2m', label: 'DPM++ 2M' },
  { value: 'dpmpp_2m_sde', label: 'DPM++ 2M SDE' },
  { value: 'dpmpp_2m_sde_gpu', label: 'DPM++ 2M SDE (GPU)' },
  { value: 'dpmpp_3m_sde', label: 'DPM++ 3M SDE' },
  { value: 'dpmpp_3m_sde_gpu', label: 'DPM++ 3M SDE (GPU)' },
  { value: 'dpmpp_sde', label: 'DPM++ SDE' },
  { value: 'dpmpp_2s_ancestral', label: 'DPM++ 2S Ancestral' },
  { value: 'heun', label: 'Heun' },
  { value: 'heunpp2', label: 'Heun++ 2' },
  { value: 'dpm_2', label: 'DPM-2' },
  { value: 'dpm_2_ancestral', label: 'DPM-2 Ancestral' },
  { value: 'lms', label: 'LMS' },
  { value: 'dpm_fast', label: 'DPM Fast' },
  { value: 'dpm_adaptive', label: 'DPM Adaptive' },
  { value: 'ddim', label: 'DDIM' },
  { value: 'uni_pc', label: 'UniPC' },
  { value: 'uni_pc_bh2', label: 'UniPC BH2' },
  { value: 'lcm', label: 'LCM' },
  { value: 'deis', label: 'DEIS' },
  { value: 'ipndm', label: 'iPNDM' },
  { value: 'er_sde', label: 'ER-SDE-Solver' },
  { value: 'sa_solver', label: 'SA-Solver' },
  { value: 'res_multistep', label: 'Res MultiStep' },
  { value: 'euler_cfg_pp', label: 'Euler CFG++' },
  { value: 'dpmpp_2m_cfg_pp', label: 'DPM++ 2M CFG++' },
];

export const SWARM_SCHEDULERS: { value: string; label: string }[] = [
  { value: '', label: 'Model Default (Auto)' },
  { value: 'normal', label: 'Normal' },
  { value: 'karras', label: 'Karras' },
  { value: 'exponential', label: 'Exponential' },
  { value: 'simple', label: 'Simple' },
  { value: 'sgm_uniform', label: 'SGM Uniform' },
  { value: 'ddim_uniform', label: 'DDIM Uniform' },
  { value: 'beta', label: 'Beta' },
  { value: 'align_your_steps', label: 'Align Your Steps (AYS)' },
  { value: 'kl_optimal', label: 'KL Optimal' },
  { value: 'turbo', label: 'Turbo' },
  { value: 'linear_quadratic', label: 'Linear Quadratic' },
];

export const SWARM_GENERATE_SIZES = [512, 640, 720, 960, 1024, 1280, 1408, 2048] as const;
export type SwarmGenerateSize = (typeof SWARM_GENERATE_SIZES)[number];

export interface SwarmAssetInfo {
  name: string;
  title: string;
  architecture: string;
  modelClass: string;
  compatClass: string;
  standardWidth: number;
  standardHeight: number;
  triggerPhrase: string;
  description: string;
  loaded: boolean;
}

export interface SwarmExtraFolder {
  path: string;
  type: 'models' | 'loras';
  enabled: boolean;
}

export function getSwarmAssetFolder(assetName: string): string {
  const normalized = (assetName || '').replace(/\\/g, '/');
  const idx = normalized.lastIndexOf('/');
  return idx > 0 ? normalized.slice(0, idx) : '(Root)';
}

export interface SwarmLoraEntry {
  name: string;
  weight: number;
  enabled: boolean;
  triggerPhrase?: string;
  compatClass?: string;
}

export type PaletteModuleId =
  | 'aiStudio'
  | 'prompterVault'
  | 'swarmSettings'
  | 'swarmModels'
  | 'swarmHistory'
  | 'swarmBatch'
  | 'materials'
  | 'layers'
  | 'overview'
  | 'history';
export type DockZone = 'left' | 'right' | 'floating';

export interface PaletteModuleLayout {
  id: PaletteModuleId;
  visible: boolean;
  collapsed: boolean;
  dock: DockZone;
  order: number;
  floatX: number;
  floatY: number;
  floatWidth: number;
  zIndex: number;
}

export type ToolbarId = 'standardToolbar' | 'toolOptions' | 'toolsToolbar';
export type ToolbarDockZone = 'top' | 'canvas-top' | 'bottom' | 'left' | 'right' | 'floating';

export interface ToolbarLayout {
  id: ToolbarId;
  dock: ToolbarDockZone;
  order: number;
  floatX: number;
  floatY: number;
  zIndex: number;
}

export interface BarVisibility {
  standardToolbar: boolean;
  toolOptions: boolean;
  toolsToolbar: boolean;
  statusBar: boolean;
  toolsDock: 'left' | 'right';
}

export interface PaletteVisibility {
  layers: boolean;
  materials: boolean;
  overview: boolean;
  history: boolean;
  toolOptions: boolean;
  aiStudio: boolean;
}

export interface ActiveModalState {
  type:
    | 'none'
    | 'new-doc'
    | 'resize'
    | 'canvas-size'
    | 'rotate'
    | 'image-info'
    | 'filter'
    | 'curves'
    | 'levels'
    | 'convolution'
    | 'export'
    | 'swarm-settings'
    | 'ai-provider-settings'
    | 'text-input'
    | 'selection-modify'
    | 'shortcuts'
    | 'about';
  payload?: Record<string, unknown>;
}

declare global {
  interface Window {
    hivebrushAPI?: import('../../electron/preload').HiveBrushBridgeAPI;
  }
}
