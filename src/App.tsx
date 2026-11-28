import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings, Sparkles } from 'lucide-react';
import {
  ActiveModalState,
  BarVisibility,
  BlendMode,
  DetectedObjectSegment,
  DockZone,
  EditorDocument,
  Layer,
  MaterialState,
  PaletteModuleId,
  PaletteModuleLayout,
  AiProviderId,
  getAiProviderConfig,
  SwarmAssetInfo,
  SwarmExtraFolder,
  getSwarmAssetFolder,
  SwarmLoraEntry,
  SwarmMode,
  ThemeId,
  ToolbarDockZone,
  ToolbarId,
  ToolbarLayout,
  ToolId,
  ToolSettings,
} from './types/editor';
import {
  cloneCanvas,
  cloneLayer,
  compositeDocument,
  createCanvas,
  createHistoryEntry,
  createLayer,
  createMaskCanvas,
  genId,
  renderTextMetaToCanvas,
  restoreFromHistoryEntry,
} from './engine/canvasEngine';
import {
  blendWithSelectionMask,
  computeSelectionBounds,
  invertSelectionMask,
  modifySelectionMask,
  selectAllMask,
} from './engine/selectionEngine';
import {
  applyAutoWhiteBalance,
  applyConvolutionMatrix,
  applyCurvesAdjustment,
  applyGrayscale,
  applyLevelsAdjustment,
  applyNegative,
  applyOneStepPhotoFix,
  FilterDefinition,
  gaussianBlurImageData,
} from './engine/filtersEngine';
import {
  createDocumentFromImageUrl,
  deserializeProject,
  renderDocumentToFormat,
  serializeProject,
  triggerBrowserDownload,
} from './engine/projectIO';
import {
  createBlankDocument,
  createSampleLandscapeDocument,
  createSampleStudioStillLife,
} from './engine/sampleImages';
import { TitleBar } from './components/TitleBar';
import { MenuActionHandlers, MenuBar } from './components/MenuBar';
import { StandardToolbar } from './components/StandardToolbar';
import { ToolsToolbar } from './components/ToolsToolbar';
import { CropBoxRect, ToolOptionsBar } from './components/ToolOptionsBar';
import { CursorSampleInfo } from './components/CanvasViewport';
import { MDIWorkspace } from './components/MDIWorkspace';
import { StatusBar } from './components/StatusBar';
import { DockablePaletteFrame, PaletteDragInfo } from './components/DockablePaletteFrame';
import { DockableToolbarFrame, ToolbarDragInfo } from './components/DockableToolbarFrame';
import { MaterialsPalette } from './components/palettes/MaterialsPalette';
import { LayersPalette } from './components/palettes/LayersPalette';
import { OverviewPalette } from './components/palettes/OverviewPalette';
import { HistoryPalette } from './components/palettes/HistoryPalette';
import {
  SwarmBatchPalette,
  SwarmHistoryPalette,
  SwarmModelsPalette,
  SwarmPrompterPalette,
  SwarmSettingsPalette,
} from './components/palettes/SwarmWindows';
import { PrompterVaultPalette } from './components/palettes/PrompterVaultPalette';
import prompterIconUrl from './assets/prompter-icon.png';
import { SwarmStudioProvider } from './contexts/SwarmStudioContext';
import { detectObjectsInCanvas } from './services/objectSegmentationService';
import { FilterPreviewModal } from './components/modals/FilterPreviewModal';
import {
  ConvolutionModal,
  CurvesModal,
  LevelsModal,
} from './components/modals/LevelsCurvesModals';
import {
  AiProviderSettingsModal,
  CanvasSizeModal,
  ExportModal,
  FreeRotateModal,
  InfoDialogModal,
  NewImageModal,
  ResizeModal,
  SelectionModifyModal,
  SwarmSettingsModal,
  TextEntryModal,
  UnsavedExitModal,
} from './components/modals/StandardModals';

const MAX_HISTORY = 35;

const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  brushSize: 22,
  brushHardness: 75,
  brushOpacity: 100,
  brushStep: 18,
  brushShape: 'round',
  brushBlendMode: 'normal',
  brushDensity: 45,
  retouchMode: 'lighten',
  softenMode: 'soften',
  saturationMode: 'up',
  retouchStrength: 55,
  scratchWidth: 24,
  scratchBoxStyle: 'rect',
  warpMode: 'push',
  warpSize: 96,
  warpHardness: 45,
  warpStrength: 50,
  warpStep: 25,
  warpNoise: 0,
  warpEdgeMode: 'wraparound',
  cloneAligned: true,
  cloneSampleMerged: true,
  selectionOp: 'replace',
  selectionFeather: 0,
  selectionAntiAlias: true,
  wandTolerance: 28,
  wandContiguous: true,
  wandSampleMerged: true,
  fillTolerance: 30,
  fillSampleMerged: false,
  fillOpacity: 100,
  fillType: 'solid',
  gradientKind: 'linear',
  gradientReverse: false,
  bgEraserTolerance: 32,
  shapeKind: 'rect',
  shapeStrokeWidth: 3,
  shapeFill: true,
  shapeStroke: true,
  shapeDash: 'solid',
  shapeSides: 5,
  textFont: 'Georgia',
  textSize: 42,
  textBold: true,
  textItalic: false,
  textUnderline: false,
  textAlign: 'left',
  textStrokeWidth: 2,
  cropAspect: 'free',
  aiMaskMode: 'paint',
  aiMaskSize: 42,
  aiMaskOpacity: 75,
};

const DEFAULT_MATERIALS: MaterialState = {
  foreground: {
    type: 'color',
    color: '#102a72',
    gradientColors: ['#102a72', '#f59c42'],
    gradientAngle: 45,
    patternId: 'checker',
  },
  background: {
    type: 'color',
    color: '#ffe49e',
    gradientColors: ['#ffe49e', '#ffffff'],
    gradientAngle: 90,
    patternId: 'dots',
  },
  recentColors: ['#102a72', '#ffe49e', '#d83a2e', '#2a9d8f', '#ffffff', '#000000'],
};

const PALETTE_META: Record<PaletteModuleId, { title: string }> = {
  aiStudio: { title: 'AI Generation (F10)' },
  prompterVault: { title: 'Prompter' },
  swarmSettings: { title: 'Generation Settings' },
  swarmModels: { title: 'Models & LoRAs' },
  swarmBatch: { title: 'Batch' },
  swarmHistory: { title: 'Generation History' },
  materials: { title: 'Materials (F6)' },
  layers: { title: 'Layers (F8)' },
  overview: { title: 'Overview & Histogram (F9)' },
  history: { title: 'History (F3)' },
};

const DEFAULT_PALETTE_LAYOUTS: Record<PaletteModuleId, PaletteModuleLayout> = {
  aiStudio: { id: 'aiStudio', visible: true, collapsed: false, dock: 'left', order: 0, floatX: 48, floatY: 96, floatWidth: 274, zIndex: 430 },
  prompterVault: { id: 'prompterVault', visible: true, collapsed: false, dock: 'left', order: 1, floatX: 60, floatY: 112, floatWidth: 274, zIndex: 431 },
  swarmSettings: { id: 'swarmSettings', visible: true, collapsed: false, dock: 'left', order: 2, floatX: 72, floatY: 130, floatWidth: 274, zIndex: 432 },
  swarmModels: { id: 'swarmModels', visible: true, collapsed: false, dock: 'left', order: 3, floatX: 96, floatY: 164, floatWidth: 274, zIndex: 433 },
  swarmBatch: { id: 'swarmBatch', visible: true, collapsed: false, dock: 'left', order: 4, floatX: 108, floatY: 182, floatWidth: 274, zIndex: 434 },
  swarmHistory: { id: 'swarmHistory', visible: true, collapsed: false, dock: 'left', order: 5, floatX: 120, floatY: 198, floatWidth: 274, zIndex: 435 },
  materials: { id: 'materials', visible: true, collapsed: false, dock: 'right', order: 0, floatX: 520, floatY: 112, floatWidth: 268, zIndex: 435 },
  layers: { id: 'layers', visible: true, collapsed: false, dock: 'right', order: 1, floatX: 560, floatY: 160, floatWidth: 268, zIndex: 436 },
  overview: { id: 'overview', visible: true, collapsed: false, dock: 'right', order: 2, floatX: 600, floatY: 210, floatWidth: 268, zIndex: 437 },
  history: { id: 'history', visible: true, collapsed: false, dock: 'right', order: 3, floatX: 640, floatY: 260, floatWidth: 268, zIndex: 438 },
};

const TOOLBAR_META: Record<ToolbarId, { title: string }> = {
  standardToolbar: { title: 'Standard Toolbar' },
  toolOptions: { title: 'Tool Options Bar (F4)' },
  toolsToolbar: { title: 'Tools Toolbar' },
};

const DEFAULT_TOOLBAR_LAYOUTS: Record<ToolbarId, ToolbarLayout> = {
  standardToolbar: { id: 'standardToolbar', dock: 'top', order: 0, floatX: 110, floatY: 56, zIndex: 445 },
  toolOptions: { id: 'toolOptions', dock: 'top', order: 1, floatX: 130, floatY: 96, zIndex: 446 },
  toolsToolbar: { id: 'toolsToolbar', dock: 'canvas-top', order: 0, floatX: 280, floatY: 136, zIndex: 447 },
};

const DEFAULT_BARS: BarVisibility = {
  standardToolbar: true,
  toolOptions: true,
  toolsToolbar: true,
  statusBar: true,
  toolsDock: 'left',
};

function loadSavedWorkspaceLayout(): {
  paletteLayouts: Record<PaletteModuleId, PaletteModuleLayout>;
  toolbarLayouts: Record<ToolbarId, ToolbarLayout>;
  bars: BarVisibility;
  layoutLocked: boolean;
} {
  try {
    const raw = localStorage.getItem('hivebrush_workspace_layout_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as {
        paletteLayouts?: Partial<Record<PaletteModuleId, Partial<PaletteModuleLayout>>>;
        toolbarLayouts?: Partial<Record<ToolbarId, Partial<ToolbarLayout>>>;
        bars?: Partial<BarVisibility>;
        layoutLocked?: boolean;
      };
      const mergedPalettes = { ...DEFAULT_PALETTE_LAYOUTS };
      (Object.keys(DEFAULT_PALETTE_LAYOUTS) as PaletteModuleId[]).forEach((id) => {
        if (parsed.paletteLayouts?.[id]) {
          mergedPalettes[id] = { ...DEFAULT_PALETTE_LAYOUTS[id], ...parsed.paletteLayouts[id], id };
        }
      });
      const mergedToolbars = { ...DEFAULT_TOOLBAR_LAYOUTS };
      (Object.keys(DEFAULT_TOOLBAR_LAYOUTS) as ToolbarId[]).forEach((id) => {
        if (parsed.toolbarLayouts?.[id]) {
          mergedToolbars[id] = { ...DEFAULT_TOOLBAR_LAYOUTS[id], ...parsed.toolbarLayouts[id], id };
        }
      });
      return {
        paletteLayouts: mergedPalettes,
        toolbarLayouts: mergedToolbars,
        bars: { ...DEFAULT_BARS, ...(parsed.bars || {}) },
        layoutLocked: Boolean(parsed.layoutLocked),
      };
    }
  } catch {
    // fall through to defaults
  }
  return {
    paletteLayouts: { ...DEFAULT_PALETTE_LAYOUTS },
    toolbarLayouts: { ...DEFAULT_TOOLBAR_LAYOUTS },
    bars: { ...DEFAULT_BARS },
    layoutLocked: false,
  };
}

export const App: React.FC = () => {
  const [documents, setDocuments] = useState<EditorDocument[]>(() => {
    // Only open the practice image on the very first launch!
    // Check prior usage keys too so existing users immediately get the Create New / Open Existing startup menu.
    const alreadyUsed =
      localStorage.getItem('hivebrush_first_launch_done') === 'true' ||
      localStorage.getItem('hivebrush_workspace_layout_v1') !== null ||
      localStorage.getItem('hivebrush_theme') !== null ||
      localStorage.getItem('hivebrush_swarm_model') !== null;
    if (alreadyUsed) {
      localStorage.setItem('hivebrush_first_launch_done', 'true');
      return [];
    }
    localStorage.setItem('hivebrush_first_launch_done', 'true');
    return [createSampleLandscapeDocument(0)];
  });
  const [activeDocId, setActiveDocId] = useState<string | null>(() => null);
  const [recentFiles, setRecentFiles] = useState<string[]>([]);
  const [renderVersion, setRenderVersion] = useState(1);

  const [theme, setTheme] = useState<ThemeId>(() => {
    return (localStorage.getItem('hivebrush_theme') as ThemeId) || 'classic';
  });
  const [activeTool, setActiveTool] = useState<ToolId>('brush');
  const dropperReturnToolRef = useRef<ToolId | null>(null);
  const [toolSettings, setToolSettings] = useState<ToolSettings>(() => {
    try {
      const raw = localStorage.getItem('hivebrush_tool_settings_v1');
      if (raw) return { ...DEFAULT_TOOL_SETTINGS, ...(JSON.parse(raw) as Partial<ToolSettings>) };
    } catch {
      // ignore
    }
    return DEFAULT_TOOL_SETTINGS;
  });
  const [materials, setMaterials] = useState<MaterialState>(() => {
    try {
      const raw = localStorage.getItem('hivebrush_materials_v1');
      if (raw) return { ...DEFAULT_MATERIALS, ...(JSON.parse(raw) as Partial<MaterialState>) };
    } catch {
      // ignore
    }
    return DEFAULT_MATERIALS;
  });
  const [showRulers, setShowRulers] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [gridSize] = useState(32);
  const [windowMode, setWindowMode] = useState<'mdi' | 'tabbed'>('mdi');

  useEffect(() => {
    try {
      localStorage.setItem('hivebrush_tool_settings_v1', JSON.stringify(toolSettings));
    } catch {
      // ignore
    }
  }, [toolSettings]);

  useEffect(() => {
    try {
      localStorage.setItem('hivebrush_materials_v1', JSON.stringify(materials));
    } catch {
      // ignore
    }
  }, [materials]);

  const initialLayoutRef = useRef(loadSavedWorkspaceLayout());
  const [paletteLayouts, setPaletteLayouts] = useState<Record<PaletteModuleId, PaletteModuleLayout>>(
    () => initialLayoutRef.current.paletteLayouts
  );
  const [toolbarLayouts, setToolbarLayouts] = useState<Record<ToolbarId, ToolbarLayout>>(
    () => initialLayoutRef.current.toolbarLayouts
  );
  const [bars, setBars] = useState<BarVisibility>(() => initialLayoutRef.current.bars);
  const [layoutLocked, setLayoutLocked] = useState<boolean>(() => initialLayoutRef.current.layoutLocked);
  const [dragInfo, setDragInfo] = useState<PaletteDragInfo | null>(null);
  const [toolbarDragInfo, setToolbarDragInfo] = useState<ToolbarDragInfo | null>(null);
  const [hasActiveWarp, setHasActiveWarp] = useState(false);
  const [warpCommand, setWarpCommand] = useState<{ kind: 'apply' | 'cancel'; seq: number } | null>(null);
  const floatZRef = useRef(460);
  const leftDockRef = useRef<HTMLDivElement>(null);
  const rightDockRef = useRef<HTMLDivElement>(null);
  const centerColumnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        'hivebrush_workspace_layout_v1',
        JSON.stringify({ paletteLayouts, toolbarLayouts, bars, layoutLocked })
      );
    } catch {
      // ignore storage quota
    }
  }, [paletteLayouts, toolbarLayouts, bars, layoutLocked]);

  const [swarmUrl, setSwarmUrl] = useState(
    () => localStorage.getItem('hivebrush_swarm_url') || 'http://localhost:7801'
  );
  const [swarmToken, setSwarmToken] = useState(() => localStorage.getItem('hivebrush_swarm_token') || '');
  const [swarmModel, setSwarmModel] = useState(() => localStorage.getItem('hivebrush_swarm_model') || '');
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('inpaint');
  const [swarmCreativity, setSwarmCreativity] = useState<number>(() => {
    const saved = Number(localStorage.getItem('hivebrush_swarm_creativity'));
    return Number.isFinite(saved) && saved >= 0.05 && saved <= 1 ? Number(saved.toFixed(2)) : 0.75;
  });
  const handleSwarmCreativityChange = (val: number) => {
    const clamped = Number(Math.max(0.05, Math.min(1, Number(val) || 0.75)).toFixed(2));
    setSwarmCreativity(clamped);
    localStorage.setItem('hivebrush_swarm_creativity', String(clamped));
  };
  const [swarmLoras, setSwarmLoras] = useState<SwarmLoraEntry[]>(() => {
    try {
      const saved = localStorage.getItem('hivebrush_swarm_loras');
      return saved ? (JSON.parse(saved) as SwarmLoraEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [aiProvider, setAiProviderState] = useState<AiProviderId>(() => {
    return (localStorage.getItem('hivebrush_ai_provider_v1') as AiProviderId) || 'swarm';
  });
  const aiProviderConfig = useMemo(() => getAiProviderConfig(aiProvider), [aiProvider]);
  const aiProviderRef = useRef<AiProviderId>(aiProvider);
  aiProviderRef.current = aiProvider;

  // Persist which AI windows are open for each AI provider
  useEffect(() => {
    const AI_IDS: PaletteModuleId[] = [
      'aiStudio',
      'prompterVault',
      'swarmSettings',
      'swarmModels',
      'swarmBatch',
      'swarmHistory',
    ];
    try {
      const raw = localStorage.getItem('hivebrush_ai_windows_per_provider_v1');
      const map: Record<string, Partial<Record<PaletteModuleId, boolean>>> = raw ? JSON.parse(raw) : {};
      const snap: Partial<Record<PaletteModuleId, boolean>> = {};
      for (const id of AI_IDS) {
        snap[id] = paletteLayouts[id].visible;
      }
      map[aiProvider] = snap;
      localStorage.setItem('hivebrush_ai_windows_per_provider_v1', JSON.stringify(map));
    } catch {
      // ignore storage quota errors
    }
  }, [aiProvider, paletteLayouts]);

  const handleAiProviderChange = useCallback((nextId: AiProviderId) => {
    const prevId = aiProviderRef.current;
    const AI_IDS: PaletteModuleId[] = [
      'aiStudio',
      'prompterVault',
      'swarmSettings',
      'swarmModels',
      'swarmBatch',
      'swarmHistory',
    ];
    let savedForNext: Partial<Record<PaletteModuleId, boolean>> | undefined;
    try {
      const raw = localStorage.getItem('hivebrush_ai_windows_per_provider_v1');
      const map: Record<string, Partial<Record<PaletteModuleId, boolean>>> = raw ? JSON.parse(raw) : {};
      savedForNext = map[nextId];
      // Snapshot current provider before switching
      setPaletteLayouts((prev) => {
        const prevSnap: Partial<Record<PaletteModuleId, boolean>> = {};
        for (const id of AI_IDS) prevSnap[id] = prev[id].visible;
        map[prevId] = prevSnap;
        try {
          localStorage.setItem('hivebrush_ai_windows_per_provider_v1', JSON.stringify(map));
        } catch {
          // ignore
        }
        const cfg = getAiProviderConfig(nextId);
        const next = { ...prev };
        for (const id of AI_IDS) {
          let vis = savedForNext && typeof savedForNext[id] === 'boolean' ? savedForNext[id]! : prev[id].visible;
          if (id === 'swarmSettings' && !cfg.hasGenerationSettings) vis = false;
          if (id === 'swarmModels' && !cfg.hasModelsLoras) vis = false;
          next[id] = { ...prev[id], visible: vis };
        }
        return next;
      });
    } catch {
      const cfg = getAiProviderConfig(nextId);
      setPaletteLayouts((prev) => ({
        ...prev,
        swarmSettings: cfg.hasGenerationSettings ? prev.swarmSettings : { ...prev.swarmSettings, visible: false },
        swarmModels: cfg.hasModelsLoras ? prev.swarmModels : { ...prev.swarmModels, visible: false },
      }));
    }
    setAiProviderState(nextId);
    localStorage.setItem('hivebrush_ai_provider_v1', nextId);
  }, []);

  const [swarmAvailableModels, setSwarmAvailableModels] = useState<SwarmAssetInfo[]>([]);
  const [swarmAvailableLoras, setSwarmAvailableLoras] = useState<SwarmAssetInfo[]>([]);
  const [swarmExtraScannedModels, setSwarmExtraScannedModels] = useState<SwarmAssetInfo[]>([]);
  const [swarmExtraScannedLoras, setSwarmExtraScannedLoras] = useState<SwarmAssetInfo[]>([]);
  const [swarmExcludedModels, setSwarmExcludedModels] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('hivebrush_swarm_visibility_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { excludedModels?: string[] };
        if (Array.isArray(parsed.excludedModels)) return parsed.excludedModels;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [swarmExcludedLoraFolders, setSwarmExcludedLoraFolders] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('hivebrush_swarm_visibility_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { excludedLoraFolders?: string[] };
        if (Array.isArray(parsed.excludedLoraFolders)) return parsed.excludedLoraFolders;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [swarmExtraFolders, setSwarmExtraFolders] = useState<SwarmExtraFolder[]>(() => {
    try {
      const raw = localStorage.getItem('hivebrush_swarm_visibility_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { extraFolders?: SwarmExtraFolder[] };
        if (Array.isArray(parsed.extraFolders)) return parsed.extraFolders;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [swarmVersion, setSwarmVersion] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!window.hivebrushAPI?.swarmScanExtraFolders || swarmExtraFolders.length === 0) {
      setSwarmExtraScannedModels([]);
      setSwarmExtraScannedLoras([]);
      return;
    }
    window.hivebrushAPI
      .swarmScanExtraFolders(swarmExtraFolders)
      .then((res) => {
        if (cancelled || !res?.ok) return;
        setSwarmExtraScannedModels(res.models || []);
        setSwarmExtraScannedLoras(res.loras || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [swarmExtraFolders]);

  const visibleSwarmModels = useMemo(() => {
    const excluded = new Set(swarmExcludedModels);
    const seen = new Set<string>();
    const out: SwarmAssetInfo[] = [];
    for (const m of [...swarmAvailableModels, ...swarmExtraScannedModels]) {
      if (excluded.has(m.name) || seen.has(m.name)) continue;
      seen.add(m.name);
      out.push(m);
    }
    return out;
  }, [swarmAvailableModels, swarmExtraScannedModels, swarmExcludedModels]);

  const visibleSwarmLoras = useMemo(() => {
    const excludedFolders = new Set(swarmExcludedLoraFolders);
    const seen = new Set<string>();
    const out: SwarmAssetInfo[] = [];
    for (const l of [...swarmAvailableLoras, ...swarmExtraScannedLoras]) {
      const folder = getSwarmAssetFolder(l.name);
      if (excludedFolders.has(folder) || seen.has(l.name)) continue;
      seen.add(l.name);
      out.push(l);
    }
    return out;
  }, [swarmAvailableLoras, swarmExtraScannedLoras, swarmExcludedLoraFolders]);

  const [objectOverlayEnabled, setObjectOverlayEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('hivebrush_object_overlay');
    return saved === null ? true : saved === 'true';
  });
  const [objectTagsAlwaysOn, setObjectTagsAlwaysOn] = useState<boolean>(() => {
    return localStorage.getItem('hivebrush_object_tags_always_on') === 'true';
  });
  const [objectDetectBusy, setObjectDetectBusy] = useState(false);
  const [objectDetectStatus, setObjectDetectStatus] = useState<string | null>(null);

  const [cursorInfo, setCursorInfo] = useState<CursorSampleInfo | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [cropBox, setCropBox] = useState<CropBoxRect | null>(null);
  const [modal, setModal] = useState<ActiveModalState>({ type: 'none' });
  const [showUnsavedExitModal, setShowUnsavedExitModal] = useState(false);
  const [exitSaveBusy, setExitSaveBusy] = useState(false);
  const [clipboardCanvas, setClipboardCanvas] = useState<HTMLCanvasElement | null>(null);

  const zCounterRef = useRef(20);
  const statusTimerRef = useRef<number | null>(null);
  const hiddenFileInputRef = useRef<HTMLInputElement>(null);

  // Sync initial activeDocId
  useEffect(() => {
    if (!activeDocId && documents.length > 0) {
      setActiveDocId(documents[0].id);
    }
  }, [activeDocId, documents]);

  const electronSettingsLoadedRef = useRef(false);

  // Apply theme to root document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('hivebrush_theme', theme);
    if (electronSettingsLoadedRef.current) {
      window.hivebrushAPI?.saveSettings({ theme }).catch(() => {});
    }
  }, [theme]);

  // Load persisted Electron settings on mount
  useEffect(() => {
    window.hivebrushAPI
      ?.loadSettings()
      .then((s) => {
        electronSettingsLoadedRef.current = true;
        if (s.theme) {
          setTheme(s.theme as ThemeId);
          localStorage.setItem('hivebrush_theme', s.theme);
        }
        if (s.swarmUrl) setSwarmUrl(s.swarmUrl);
        if (s.swarmToken) setSwarmToken(s.swarmToken);
        if (s.swarmModel) setSwarmModel(s.swarmModel);
        if (Array.isArray(s.swarmExcludedModels)) setSwarmExcludedModels(s.swarmExcludedModels);
        if (Array.isArray(s.swarmExcludedLoraFolders)) setSwarmExcludedLoraFolders(s.swarmExcludedLoraFolders);
        if (Array.isArray(s.swarmExtraFolders)) setSwarmExtraFolders(s.swarmExtraFolders);
        if (s.showRulers !== undefined) setShowRulers(s.showRulers);
        if (s.showGrid !== undefined) setShowGrid(s.showGrid);
        if (s.windowMode) setWindowMode(s.windowMode);
        if (Array.isArray(s.recentFiles)) setRecentFiles(s.recentFiles);
        if (!s.hasLaunchedBefore) {
          window.hivebrushAPI?.saveSettings({ hasLaunchedBefore: true }).catch(() => {});
        }
      })
      .catch(() => {
        electronSettingsLoadedRef.current = true;
      });
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMessage(null), 4000);
  }, []);

  const activeDoc = documents.find((d) => d.id === activeDocId) || documents[0] || null;
  const activeLayer: Layer | null =
    activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId) ||
    activeDoc?.layers[activeDoc.layers.length - 1] ||
    null;

  const bumpRender = useCallback(() => setRenderVersion((v) => v + 1), []);

  // Mutate active document and push history entry (uses functional setDocuments so concurrent live pointer strokes are never overwritten by stale closures)
  const commitDocMutation = useCallback(
    (label: string, mutator?: (doc: EditorDocument) => void) => {
      if (!activeDocId) return;
      setDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== activeDocId) return d;
          const nextDoc = { ...d };
          if (mutator) mutator(nextDoc);
          const entry = createHistoryEntry(nextDoc, label);
          const truncated = nextDoc.history.slice(0, nextDoc.historyIndex + 1);
          truncated.push(entry);
          if (truncated.length > MAX_HISTORY) truncated.shift();
          nextDoc.history = truncated;
          nextDoc.historyIndex = truncated.length - 1;
          nextDoc.dirty = true;
          return nextDoc;
        })
      );
      bumpRender();
      flashStatus(label);
    },
    [activeDocId, bumpRender, flashStatus]
  );

  const updateDocLive = useCallback(
    (docId: string, updater: (d: EditorDocument) => void, doBump = false) => {
      setDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== docId) return d;
          updater(d);
          return { ...d };
        })
      );
      if (doBump) bumpRender();
    },
    [bumpRender]
  );

  const selectDoc = useCallback((id: string) => {
    zCounterRef.current += 1;
    setActiveDocId(id);
    setCropBox(null);
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, mdiRect: { ...d.mdiRect, zIndex: zCounterRef.current } } : d
      )
    );
  }, []);

  const addDocument = useCallback((doc: EditorDocument) => {
    zCounterRef.current += 1;
    doc.mdiRect.zIndex = zCounterRef.current;
    setDocuments((prev) => [...prev, doc]);
    setActiveDocId(doc.id);
    setCropBox(null);
    bumpRender();
  }, [bumpRender]);

  // =========================================================================
  // FILE OPERATIONS (Native Electron Dialogs + Browser Fallbacks + Drag/Drop)
  // =========================================================================
  const openFilesFromList = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      for (const f of arr) {
        const ext = f.name.toLowerCase().split('.').pop() || '';
        try {
          if (ext === 'hivebrush') {
            const txt = await f.text();
            const doc = await deserializeProject(txt, null, f.name, documents.length);
            addDocument(doc);
            flashStatus(`Opened project: ${f.name}`);
          } else {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result));
              r.onerror = reject;
              r.readAsDataURL(f);
            });
            const doc = await createDocumentFromImageUrl(dataUrl, f.name, null, documents.length);
            addDocument(doc);
            flashStatus(`Opened image: ${f.name}`);
          }
        } catch (err) {
          flashStatus(`Could not open ${f.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    },
    [addDocument, documents.length, flashStatus]
  );

  const handleOpenRecentPath = useCallback(
    async (filePath: string) => {
      if (!window.hivebrushAPI?.openFilePath) return;
      try {
        const item = await window.hivebrushAPI.openFilePath(filePath);
        if (item.ext === '.hivebrush' && item.textContent) {
          const doc = await deserializeProject(item.textContent, item.filePath, item.name, documents.length);
          addDocument(doc);
        } else if (item.dataUrl) {
          const doc = await createDocumentFromImageUrl(item.dataUrl, item.name, item.filePath, documents.length);
          addDocument(doc);
        }
        flashStatus(`Opened ${item.name}`);
      } catch (err) {
        flashStatus(`Could not open recent file: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [addDocument, documents.length, flashStatus]
  );

  const handleOpenDialog = useCallback(async () => {
    if (window.hivebrushAPI?.openFileDialog) {
      const opened = await window.hivebrushAPI.openFileDialog();
      if (!opened) return;
      for (const item of opened) {
        try {
          if (item.ext === '.hivebrush' && item.textContent) {
            const doc = await deserializeProject(item.textContent, item.filePath, item.name, documents.length);
            addDocument(doc);
          } else if (item.dataUrl) {
            const doc = await createDocumentFromImageUrl(item.dataUrl, item.name, item.filePath, documents.length);
            addDocument(doc);
          }
          setRecentFiles((prev) => [item.filePath, ...prev.filter((p) => p !== item.filePath)].slice(0, 10));
          flashStatus(`Opened ${item.name}`);
        } catch (err) {
          flashStatus(`Open failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } else {
      hiddenFileInputRef.current?.click();
    }
  }, [addDocument, documents.length, flashStatus]);

  // Flatten multi-layer document before saving an image, pushing an undoable HistoryEntry so Ctrl+Z restores all layers!
  const flattenDocForImageSave = useCallback((docTarget: EditorDocument): EditorDocument => {
    if (docTarget.layers.length <= 1) return docTarget;
    const flatCanvas = compositeDocument(docTarget);
    const bgLayer: Layer = {
      ...createLayer(docTarget.width, docTarget.height, 'Background'),
      canvas: flatCanvas,
    };
    const nextDoc: EditorDocument = {
      ...docTarget,
      layers: [bgLayer],
      activeLayerId: bgLayer.id,
    };
    const entry = createHistoryEntry(nextDoc, 'Flatten Image (Save)');
    const truncated = nextDoc.history.slice(0, nextDoc.historyIndex + 1);
    truncated.push(entry);
    if (truncated.length > MAX_HISTORY) truncated.shift();
    nextDoc.history = truncated;
    nextDoc.historyIndex = truncated.length - 1;
    return nextDoc;
  }, []);

  const inferImageFormat = (nameOrPath: string): 'png' | 'jpg' | 'webp' | 'bmp' | 'hivebrush' => {
    const ext = (nameOrPath.toLowerCase().split('.').pop() || '').trim();
    if (ext === 'jpg' || ext === 'jpeg') return 'jpg';
    if (ext === 'webp') return 'webp';
    if (ext === 'bmp') return 'bmp';
    if (ext === 'hivebrush') return 'hivebrush';
    return 'png';
  };

  const saveSingleDocAs = useCallback(
    async (targetDoc: EditorDocument): Promise<boolean> => {
      const currentFmt = inferImageFormat(targetDoc.filePath || targetDoc.name);
      const saveFmt: 'png' | 'jpg' | 'webp' | 'bmp' = currentFmt === 'hivebrush' ? 'png' : currentFmt;
      const baseStem = targetDoc.name.replace(/\.[^.]+$/, '') || 'Untitled';
      const defaultFileName = `${baseStem}.${saveFmt}`;

      // Flatten multiple layers before saving (undoable immediately via Ctrl+Z!)
      const hadMultiLayers = targetDoc.layers.length > 1;
      const preparedDoc = hadMultiLayers ? flattenDocForImageSave(targetDoc) : targetDoc;
      const imageDataUrl = renderDocumentToFormat(preparedDoc, saveFmt, 0.94);

      if (window.hivebrushAPI?.saveFileDialog) {
        const res = await window.hivebrushAPI.saveFileDialog({
          defaultName:
            targetDoc.filePath && inferImageFormat(targetDoc.filePath) !== 'hivebrush'
              ? targetDoc.filePath
              : defaultFileName,
          format: saveFmt,
          dataBase64: imageDataUrl,
        });
        if (!res) return false;

        // Re-encode if user picked a different file extension in the Save dialog
        const chosenFmt = inferImageFormat(res.filePath);
        if (chosenFmt === 'hivebrush' && window.hivebrushAPI.writeDirectFile) {
          await window.hivebrushAPI.writeDirectFile({
            filePath: res.filePath,
            textContent: serializeProject(preparedDoc),
          });
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === targetDoc.id ? { ...preparedDoc, filePath: res.filePath, name: res.name, dirty: false } : d
            )
          );
          if (hadMultiLayers) bumpRender();
          flashStatus(
            hadMultiLayers
              ? `Flattened layers & saved ${res.name} (press Ctrl+Z to restore layers)`
              : `Saved ${res.name}`
          );
          return true;
        }

        if (chosenFmt !== 'hivebrush' && chosenFmt !== saveFmt && window.hivebrushAPI.writeDirectFile) {
          await window.hivebrushAPI.writeDirectFile({
            filePath: res.filePath,
            dataBase64: renderDocumentToFormat(preparedDoc, chosenFmt, 0.94),
          });
        }

        setDocuments((prev) =>
          prev.map((d) =>
            d.id === targetDoc.id
              ? { ...preparedDoc, filePath: res.filePath, name: res.name, dirty: false }
              : d
          )
        );
        if (hadMultiLayers) bumpRender();
        flashStatus(
          hadMultiLayers
            ? `Flattened layers & saved ${res.name} (press Ctrl+Z to restore layers)`
            : `Saved ${res.name}`
        );
        return true;
      } else {
        triggerBrowserDownload(defaultFileName, imageDataUrl, false);
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === targetDoc.id ? { ...preparedDoc, name: defaultFileName, dirty: false } : d
          )
        );
        if (hadMultiLayers) bumpRender();
        flashStatus(
          hadMultiLayers
            ? `Flattened layers & downloaded ${defaultFileName} (press Ctrl+Z to restore layers)`
            : `Downloaded ${defaultFileName}`
        );
        return true;
      }
    },
    [flattenDocForImageSave, bumpRender, flashStatus]
  );

  const saveSingleDoc = useCallback(
    async (targetDoc: EditorDocument): Promise<boolean> => {
      try {
        if (targetDoc.filePath && window.hivebrushAPI?.writeDirectFile) {
          const fmt = inferImageFormat(targetDoc.filePath);

          // Flatten multiple layers before saving (undoable immediately after via Ctrl+Z!)
          const hadMultiLayers = targetDoc.layers.length > 1;
          const preparedDoc = hadMultiLayers ? flattenDocForImageSave(targetDoc) : targetDoc;

          if (fmt === 'hivebrush') {
            await window.hivebrushAPI.writeDirectFile({
              filePath: targetDoc.filePath,
              textContent: serializeProject(preparedDoc),
            });
            setDocuments((prev) =>
              prev.map((d) => (d.id === targetDoc.id ? { ...preparedDoc, dirty: false } : d))
            );
            if (hadMultiLayers) bumpRender();
            flashStatus(
              hadMultiLayers
                ? `Flattened layers & saved ${targetDoc.name} (press Ctrl+Z to restore layers)`
                : `Saved ${targetDoc.name}`
            );
            return true;
          }

          const dataBase64 = renderDocumentToFormat(preparedDoc, fmt, 0.94);

          await window.hivebrushAPI.writeDirectFile({
            filePath: targetDoc.filePath,
            dataBase64,
          });

          setDocuments((prev) =>
            prev.map((d) => (d.id === targetDoc.id ? { ...preparedDoc, dirty: false } : d))
          );
          if (hadMultiLayers) bumpRender();
          flashStatus(
            hadMultiLayers
              ? `Flattened layers & saved ${targetDoc.name} (press Ctrl+Z to restore layers)`
              : `Saved ${targetDoc.name}`
          );
          return true;
        } else {
          return await saveSingleDocAs(targetDoc);
        }
      } catch (err) {
        flashStatus(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    },
    [flattenDocForImageSave, saveSingleDocAs, bumpRender, flashStatus]
  );

  const handleSaveAs = useCallback(async () => {
    if (!activeDoc) return;
    await saveSingleDocAs(activeDoc);
  }, [activeDoc, saveSingleDocAs]);

  const handleSave = useCallback(async () => {
    if (!activeDoc) return;
    await saveSingleDoc(activeDoc);
  }, [activeDoc, saveSingleDoc]);

  const dirtyDocuments = documents.filter((d) => d.dirty);
  const hasDirtyDocsRef = useRef(false);
  hasDirtyDocsRef.current = dirtyDocuments.length > 0;

  const requestAppExit = useCallback(() => {
    if (hasDirtyDocsRef.current) {
      setShowUnsavedExitModal(true);
    } else if (window.hivebrushAPI?.forceClose) {
      window.hivebrushAPI.forceClose();
    } else {
      window.hivebrushAPI?.close();
    }
  }, []);

  // Intercept native Electron window close (X button, Alt+F4, taskbar close) & browser tab unload
  useEffect(() => {
    const unsub = window.hivebrushAPI?.onCloseRequested?.(() => {
      if (hasDirtyDocsRef.current) {
        setShowUnsavedExitModal(true);
      } else {
        window.hivebrushAPI?.forceClose();
      }
    });

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!window.hivebrushAPI?.isElectron && hasDirtyDocsRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      unsub?.();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const handleSaveAllAndExit = useCallback(async () => {
    setExitSaveBusy(true);
    try {
      for (const docItem of documents) {
        if (!docItem.dirty) continue;
        const ok = await saveSingleDoc(docItem);
        if (!ok) {
          setExitSaveBusy(false);
          return; // User cancelled Save dialog — keep HiveBrush open!
        }
      }
      setShowUnsavedExitModal(false);
      setExitSaveBusy(false);
      if (window.hivebrushAPI?.forceClose) {
        await window.hivebrushAPI.forceClose();
      } else {
        window.hivebrushAPI?.close();
      }
    } catch {
      setExitSaveBusy(false);
    }
  }, [documents, saveSingleDoc]);

  const handleDiscardAndExit = useCallback(() => {
    setShowUnsavedExitModal(false);
    if (window.hivebrushAPI?.forceClose) {
      window.hivebrushAPI.forceClose();
    } else {
      window.hivebrushAPI?.close();
    }
  }, []);

  const handleExport = useCallback(
    async (format: 'png' | 'jpg' | 'webp' | 'bmp', quality: number) => {
      if (!activeDoc) return;
      const dataUrl = renderDocumentToFormat(activeDoc, format, quality);
      const outName = activeDoc.name.replace(/\.[^.]+$/, '') + '.' + format;
      if (window.hivebrushAPI?.saveFileDialog) {
        const res = await window.hivebrushAPI.saveFileDialog({
          defaultName: outName,
          format,
          dataBase64: dataUrl,
        });
        if (res) flashStatus(`Exported ${res.name}`);
      } else {
        triggerBrowserDownload(outName, dataUrl, false);
        flashStatus(`Exported ${outName}`);
      }
      setModal({ type: 'none' });
    },
    [activeDoc, flashStatus]
  );

  // =========================================================================
  // HISTORY (UNDO / REDO / JUMP)
  // =========================================================================
  const jumpToHistory = useCallback(
    (index: number) => {
      if (!activeDoc || index < 0 || index >= activeDoc.history.length) return;
      const entry = activeDoc.history[index];
      const restored = restoreFromHistoryEntry(entry);
      activeDoc.width = restored.width;
      activeDoc.height = restored.height;
      activeDoc.layers = restored.layers;
      activeDoc.activeLayerId = restored.activeLayerId;
      activeDoc.selection = restored.selectionMask
        ? {
            mask: restored.selectionMask,
            width: restored.width,
            height: restored.height,
            bounds: computeSelectionBounds(restored.selectionMask, restored.width, restored.height),
          }
        : null;
      activeDoc.aiMask = restored.aiMask;
      activeDoc.historyIndex = index;
      setDocuments((prev) => prev.map((d) => (d.id === activeDoc.id ? { ...activeDoc } : d)));
      bumpRender();
      flashStatus(`History: ${entry.label}`);
    },
    [activeDoc, bumpRender, flashStatus]
  );

  const handleUndo = useCallback(() => {
    if (activeDoc && activeDoc.historyIndex > 0) jumpToHistory(activeDoc.historyIndex - 1);
  }, [activeDoc, jumpToHistory]);

  const handleRedo = useCallback(() => {
    if (activeDoc && activeDoc.historyIndex < activeDoc.history.length - 1) {
      jumpToHistory(activeDoc.historyIndex + 1);
    }
  }, [activeDoc, jumpToHistory]);

  // =========================================================================
  // PIXEL FILTER APPLICATION (RESPECTING SELECTION MASKS!)
  // =========================================================================
  const applyPixelOpToActiveLayer = useCallback(
    (label: string, processor: (img: ImageData) => ImageData) => {
      if (!activeDoc || !activeLayer) return;
      commitDocMutation(label, (doc) => {
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!layer) return;
        const ctx = layer.canvas.getContext('2d')!;
        const before = ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height);
        const processed = processor(before);
        const finalImg = blendWithSelectionMask(before, processed, doc.selection, layer.x, layer.y);
        ctx.putImageData(finalImg, 0, 0);
      });
    },
    [activeDoc, activeLayer, commitDocMutation]
  );

  // =========================================================================
  // CLIPBOARD (CUT / COPY / PASTE + SYSTEM CLIPBOARD IMAGE PASTE)
  // =========================================================================
  const copyPixels = useCallback(
    (merged: boolean, clearAfter = false) => {
      if (!activeDoc) return;
      const src = merged
        ? compositeDocument(activeDoc)
        : activeLayer
          ? activeLayer.canvas
          : compositeDocument(activeDoc);

      const sel = activeDoc.selection;
      let clip: HTMLCanvasElement;
      if (sel && sel.bounds) {
        const { x, y, w, h } = sel.bounds;
        clip = createCanvas(w, h);
        const cctx = clip.getContext('2d')!;
        const ox = merged ? 0 : activeLayer?.x || 0;
        const oy = merged ? 0 : activeLayer?.y || 0;
        cctx.drawImage(src, x - ox, y - oy, w, h, 0, 0, w, h);
        const img = cctx.getImageData(0, 0, w, h);
        const d = img.data;
        for (let py = 0; py < h; py++) {
          for (let px = 0; px < w; px++) {
            const mv = sel.mask[(y + py) * sel.width + (x + px)] / 255;
            d[(py * w + px) * 4 + 3] = Math.round(d[(py * w + px) * 4 + 3] * mv);
          }
        }
        cctx.putImageData(img, 0, 0);
      } else {
        clip = cloneCanvas(src);
      }

      setClipboardCanvas(clip);

      if (clearAfter && activeLayer) {
        commitDocMutation('Cut', (doc) => {
          const l = doc.layers.find((x) => x.id === doc.activeLayerId);
          if (!l) return;
          const lctx = l.canvas.getContext('2d')!;
          if (doc.selection) {
            const img = lctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
            const d = img.data;
            const sm = doc.selection.mask;
            for (let y = 0; y < l.canvas.height; y++) {
              const dy = y + l.y;
              if (dy < 0 || dy >= doc.selection.height) continue;
              for (let x = 0; x < l.canvas.width; x++) {
                const dx = x + l.x;
                if (dx < 0 || dx >= doc.selection.width) continue;
                const mv = sm[dy * doc.selection.width + dx] / 255;
                if (mv > 0) {
                  const i = (y * l.canvas.width + x) * 4;
                  d[i + 3] = Math.round(d[i + 3] * (1 - mv));
                }
              }
            }
            lctx.putImageData(img, 0, 0);
          } else {
            lctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
          }
        });
      } else {
        flashStatus(merged ? 'Copied merged image' : 'Copied selection / layer');
      }
    },
    [activeDoc, activeLayer, commitDocMutation, flashStatus]
  );

  const pasteAsNewLayer = useCallback(
    (source?: HTMLCanvasElement) => {
      const clip = source || clipboardCanvas;
      if (!activeDoc || !clip) return;
      commitDocMutation('Paste As New Layer', (doc) => {
        const layer = createLayer(doc.width, doc.height, `Pasted Layer ${doc.layers.length + 1}`);
        const ox = Math.max(0, Math.round((doc.width - clip.width) / 2));
        const oy = Math.max(0, Math.round((doc.height - clip.height) / 2));
        layer.canvas.getContext('2d')!.drawImage(clip, ox, oy);
        doc.layers.push(layer);
        doc.activeLayerId = layer.id;
      });
    },
    [activeDoc, clipboardCanvas, commitDocMutation]
  );

  const pasteAsNewImage = useCallback(
    (source?: HTMLCanvasElement) => {
      const clip = source || clipboardCanvas;
      if (!clip) return;
      createDocumentFromImageUrl(clip.toDataURL('image/png'), 'Pasted_Image.png', null, documents.length).then(
        addDocument
      );
    },
    [clipboardCanvas, documents.length, addDocument]
  );

  const pasteAsNewSelection = useCallback(
    (source?: HTMLCanvasElement) => {
      const clip = source || clipboardCanvas;
      if (!activeDoc || !clip) return;
      commitDocMutation('Paste As New Selection', (doc) => {
        const ox = Math.max(0, Math.round((doc.width - clip.width) / 2));
        const oy = Math.max(0, Math.round((doc.height - clip.height) / 2));

        // Create a floating selection layer so the user can move/position it immediately with the Pick tool
        const layer = createLayer(doc.width, doc.height, `Pasted Selection ${doc.layers.length + 1}`);
        layer.canvas.getContext('2d')!.drawImage(clip, ox, oy);
        doc.layers.push(layer);
        doc.activeLayerId = layer.id;

        // Build matching marching-ants selection mask around the pasted non-transparent pixels
        const mask = new Uint8Array(doc.width * doc.height);
        const lData = layer.canvas.getContext('2d')!.getImageData(0, 0, doc.width, doc.height).data;
        let minX = doc.width,
          minY = doc.height,
          maxX = -1,
          maxY = -1;
        for (let y = 0; y < doc.height; y++) {
          for (let x = 0; x < doc.width; x++) {
            const a = lData[(y * doc.width + x) * 4 + 3];
            if (a > 0) {
              mask[y * doc.width + x] = a;
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        doc.selection =
          maxX >= minX
            ? {
                mask,
                width: doc.width,
                height: doc.height,
                bounds: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
              }
            : null;
      });
      setActiveTool('pick');
      flashStatus('Pasted as new selection (drag to position)');
    },
    [activeDoc, clipboardCanvas, commitDocMutation, flashStatus]
  );

  // Listen for OS system image paste (Ctrl+V screenshots!) — always Paste As New Image (PSP 8 style)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const items = e.clipboardData?.items;
      let handledSystemImage = false;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const blob = item.getAsFile();
            if (!blob) continue;
            handledSystemImage = true;
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
              const c = createCanvas(img.width, img.height);
              c.getContext('2d')!.drawImage(img, 0, 0);
              URL.revokeObjectURL(url);
              setClipboardCanvas(c);
              pasteAsNewImage(c);
            };
            img.src = url;
            break;
          }
        }
      }
      if (!handledSystemImage && clipboardCanvas) {
        e.preventDefault();
        pasteAsNewImage(clipboardCanvas);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [clipboardCanvas, pasteAsNewImage]);

  // =========================================================================
  // GEOMETRY / TRANSFORM / CROP OPERATIONS
  // =========================================================================
  const applyCropRect = useCallback(
    (box: CropBoxRect) => {
      if (!activeDoc) return;
      const cx = Math.max(0, Math.round(box.x));
      const cy = Math.max(0, Math.round(box.y));
      const cw = Math.max(4, Math.min(activeDoc.width - cx, Math.round(box.w)));
      const ch = Math.max(4, Math.min(activeDoc.height - cy, Math.round(box.h)));

      commitDocMutation(`Crop (${cw}×${ch})`, (doc) => {
        doc.layers = doc.layers.map((l) => {
          const nc = createCanvas(cw, ch);
          nc.getContext('2d')!.drawImage(l.canvas, l.x - cx, l.y - cy);
          let nm: HTMLCanvasElement | null = null;
          if (l.mask) {
            nm = createCanvas(cw, ch, '#000000');
            nm.getContext('2d')!.drawImage(l.mask, -cx, -cy);
          }
          return { ...l, x: 0, y: 0, canvas: nc, mask: nm };
        });
        doc.width = cw;
        doc.height = ch;
        doc.selection = null;
        doc.aiMask = null;
      });
      setCropBox(null);
    },
    [activeDoc, commitDocMutation]
  );

  const rotateWholeDocument = useCallback(
    (degrees: number) => {
      if (!activeDoc) return;
      const rad = (degrees * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const newW = Math.max(1, Math.round(activeDoc.width * cos + activeDoc.height * sin));
      const newH = Math.max(1, Math.round(activeDoc.width * sin + activeDoc.height * cos));

      commitDocMutation(`Rotate ${degrees}°`, (doc) => {
        const oldW = doc.width;
        const oldH = doc.height;
        doc.layers = doc.layers.map((l) => {
          const nc = createCanvas(newW, newH);
          const ctx = nc.getContext('2d')!;
          ctx.translate(newW / 2, newH / 2);
          ctx.rotate(rad);
          ctx.drawImage(l.canvas, -oldW / 2 + l.x, -oldH / 2 + l.y);
          let nm: HTMLCanvasElement | null = null;
          if (l.mask) {
            nm = createCanvas(newW, newH, '#000000');
            const mctx = nm.getContext('2d')!;
            mctx.translate(newW / 2, newH / 2);
            mctx.rotate(rad);
            mctx.drawImage(l.mask, -oldW / 2, -oldH / 2);
          }
          return { ...l, x: 0, y: 0, canvas: nc, mask: nm };
        });
        doc.width = newW;
        doc.height = newH;
        doc.selection = null;
        doc.aiMask = null;
      });
    },
    [activeDoc, commitDocMutation]
  );

  const flipMirrorDocument = useCallback(
    (axis: 'h' | 'v', activeLayerOnly = false) => {
      if (!activeDoc) return;
      commitDocMutation(axis === 'h' ? 'Mirror Horizontal' : 'Flip Vertical', (doc) => {
        const targets = activeLayerOnly
          ? doc.layers.filter((l) => l.id === doc.activeLayerId)
          : doc.layers;
        for (const l of targets) {
          const nc = createCanvas(l.canvas.width, l.canvas.height);
          const ctx = nc.getContext('2d')!;
          ctx.translate(axis === 'h' ? nc.width : 0, axis === 'v' ? nc.height : 0);
          ctx.scale(axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1);
          ctx.drawImage(l.canvas, 0, 0);
          l.canvas = nc;
        }
      });
    },
    [activeDoc, commitDocMutation]
  );

  // =========================================================================
  // FREE LOCAL OBJECT DETECTION & MASK FILL HANDLERS
  // =========================================================================
  const handleDetectObjects = useCallback(async () => {
    if (!activeDoc || objectDetectBusy) return;
    const targetDocId = activeDoc.id;
    setObjectDetectBusy(true);
    setObjectDetectStatus('Starting local object detector...');
    try {
      const comp = compositeDocument(activeDoc);
      const segments = await detectObjectsInCanvas(comp, {
        onStatus: (msg) => setObjectDetectStatus(msg),
      });
      updateDocLive(
        targetDocId,
        (d) => {
          if (d.width === comp.width && d.height === comp.height) {
            d.detectedObjects = segments;
          }
        },
        true
      );
      setObjectOverlayEnabled(true);
      localStorage.setItem('hivebrush_object_overlay', 'true');
      const summary =
        segments.length > 0
          ? `Traced ${segments.length} object region(s) locally (0 VRAM) — hover image or enable Tags Always On`
          : 'No distinct object regions found';
      flashStatus(summary);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setObjectDetectStatus(`Detection error: ${errMsg}`);
      flashStatus(`Object detection failed: ${errMsg}`);
    } finally {
      setObjectDetectBusy(false);
    }
  }, [activeDoc, objectDetectBusy, updateDocLive, flashStatus]);

  const applyDetectedObjectToMask = useCallback(
    (docId: string, seg: DetectedObjectSegment, additive: boolean, subtract: boolean) => {
      const docTarget = documents.find((d) => d.id === docId);
      if (!docTarget || seg.mask.length !== docTarget.width * docTarget.height) return;
      if (docId === activeDoc?.id) {
        commitDocMutation(
          subtract ? `Remove ${seg.label} from Inpaint Mask` : `Mask Object: ${seg.label}`,
          (d) => {
            const next =
              d.aiMask && d.aiMask.length === d.width * d.height && (additive || subtract)
                ? new Uint8Array(d.aiMask)
                : new Uint8Array(d.width * d.height);
            for (let i = 0; i < seg.mask.length; i++) {
              if (seg.mask[i] >= 128) {
                next[i] = subtract ? 0 : 255;
              }
            }
            d.aiMask = next;
          }
        );
        flashStatus(
          subtract
            ? `Removed "${seg.label}" from White Inpaint Mask`
            : `Added "${seg.label}" to White Inpaint Mask`
        );
      }
    },
    [documents, activeDoc, commitDocMutation, flashStatus]
  );

  // =========================================================================
  // MENU ACTION HANDLERS
  // =========================================================================
  const menuHandlers: MenuActionHandlers = {
    onNew: () => setModal({ type: 'new-doc' }),
    onOpen: handleOpenDialog,
    onOpenSampleLandscape: () => addDocument(createSampleLandscapeDocument(documents.length)),
    onOpenSampleStudio: () => addDocument(createSampleStudioStillLife(documents.length)),
    onSave: handleSave,
    onSaveAs: handleSaveAs,
    onExport: () => activeDoc && setModal({ type: 'export' }),
    onCloseDoc: () => {
      if (!activeDoc) return;
      const next = documents.filter((d) => d.id !== activeDoc.id);
      setDocuments(next);
      setActiveDocId(next[next.length - 1]?.id || null);
    },
    onCloseAll: () => {
      setDocuments([]);
      setActiveDocId(null);
    },
    onExit: requestAppExit,

    onUndo: handleUndo,
    onRedo: handleRedo,
    onCut: () => copyPixels(false, true),
    onCopy: () => copyPixels(false, false),
    onCopyMerged: () => copyPixels(true, false),
    onPasteAsLayer: () => pasteAsNewLayer(),
    onPasteAsNewSelection: () => pasteAsNewSelection(),
    onPasteAsNewImage: () => pasteAsNewImage(),
    onClearSelectionPixels: () => {
      if (!activeDoc || !activeLayer) return;
      commitDocMutation('Clear Pixels', (doc) => {
        const l = doc.layers.find((x) => x.id === doc.activeLayerId);
        if (!l) return;
        const ctx = l.canvas.getContext('2d')!;
        if (doc.selection) {
          const img = ctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
          const d = img.data;
          const sm = doc.selection.mask;
          for (let y = 0; y < l.canvas.height; y++) {
            const dy = y + l.y;
            if (dy < 0 || dy >= doc.selection.height) continue;
            for (let x = 0; x < l.canvas.width; x++) {
              const dx = x + l.x;
              if (dx < 0 || dx >= doc.selection.width) continue;
              const mv = sm[dy * doc.selection.width + dx] / 255;
              if (mv > 0) d[(y * l.canvas.width + x) * 4 + 3] = Math.round(d[(y * l.canvas.width + x) * 4 + 3] * (1 - mv));
            }
          }
          ctx.putImageData(img, 0, 0);
        } else {
          ctx.clearRect(0, 0, l.canvas.width, l.canvas.height);
        }
      });
    },
    onFillForeground: () => {
      if (!activeDoc || !activeLayer) return;
      commitDocMutation('Fill Foreground', (doc) => {
        const l = doc.layers.find((x) => x.id === doc.activeLayerId);
        if (!l) return;
        const ctx = l.canvas.getContext('2d')!;
        const before = ctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
        ctx.fillStyle = materials.foreground.color;
        ctx.fillRect(0, 0, l.canvas.width, l.canvas.height);
        const after = ctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
        ctx.putImageData(blendWithSelectionMask(before, after, doc.selection, l.x, l.y), 0, 0);
      });
    },
    onFillBackground: () => {
      if (!activeDoc || !activeLayer) return;
      commitDocMutation('Fill Background', (doc) => {
        const l = doc.layers.find((x) => x.id === doc.activeLayerId);
        if (!l) return;
        const ctx = l.canvas.getContext('2d')!;
        const before = ctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
        ctx.fillStyle = materials.background.color;
        ctx.fillRect(0, 0, l.canvas.width, l.canvas.height);
        const after = ctx.getImageData(0, 0, l.canvas.width, l.canvas.height);
        ctx.putImageData(blendWithSelectionMask(before, after, doc.selection, l.x, l.y), 0, 0);
      });
    },

    onZoomIn: () => activeDoc && updateDocLive(activeDoc.id, (d) => { d.zoom = Math.min(16, Number((d.zoom * 1.25).toFixed(3))); }),
    onZoomOut: () => activeDoc && updateDocLive(activeDoc.id, (d) => { d.zoom = Math.max(0.1, Number((d.zoom / 1.25).toFixed(3))); }),
    onZoom100: () => activeDoc && updateDocLive(activeDoc.id, (d) => { d.zoom = 1; d.panX = 0; d.panY = 0; }),
    onZoomFit: () =>
      activeDoc &&
      updateDocLive(activeDoc.id, (d) => {
        const z = Math.min(1, Math.min(780 / d.width, 540 / d.height));
        d.zoom = Number(Math.max(0.1, z).toFixed(3));
        d.panX = 0;
        d.panY = 0;
      }),
    onToggleRulers: () => setShowRulers((v) => !v),
    onToggleGrid: () => setShowGrid((v) => !v),
    onDetectObjects: () => handleDetectObjects(),
    onToggleObjectOverlay: () =>
      setObjectOverlayEnabled((prev) => {
        const next = !prev;
        localStorage.setItem('hivebrush_object_overlay', String(next));
        return next;
      }),
    onToggleObjectTagsAlwaysOn: () =>
      setObjectTagsAlwaysOn((prev) => {
        const next = !prev;
        localStorage.setItem('hivebrush_object_tags_always_on', String(next));
        if (next) {
          setObjectOverlayEnabled(true);
          localStorage.setItem('hivebrush_object_overlay', 'true');
        }
        return next;
      }),
    onTogglePaletteModule: (id) => {
      if (id === 'swarmSettings' && !aiProviderConfig.hasGenerationSettings) return;
      if (id === 'swarmModels' && !aiProviderConfig.hasModelsLoras) return;
      setPaletteLayouts((prev) => ({
        ...prev,
        [id]: { ...prev[id], visible: !prev[id].visible },
      }));
    },
    onToggleBar: (bar) => setBars((prev) => ({ ...prev, [bar]: !prev[bar] })),
    onToggleLayoutLock: () =>
      setLayoutLocked((locked) => {
        const next = !locked;
        flashStatus(next ? 'Workspace layout locked in place' : 'Workspace layout unlocked (drag palettes to move/dock)');
        return next;
      }),
    onShowAllModules: () => {
      setBars((b) => ({ ...b, standardToolbar: true, toolOptions: true, toolsToolbar: true, statusBar: true }));
      setPaletteLayouts((prev) => {
        const next = { ...prev };
        (Object.keys(next) as PaletteModuleId[]).forEach((id) => {
          if (id === 'swarmSettings' && !aiProviderConfig.hasGenerationSettings) {
            next[id] = { ...next[id], visible: false };
            return;
          }
          if (id === 'swarmModels' && !aiProviderConfig.hasModelsLoras) {
            next[id] = { ...next[id], visible: false };
            return;
          }
          next[id] = { ...next[id], visible: true, collapsed: false };
        });
        return next;
      });
      flashStatus('All toolbars and palettes shown');
    },
    onDockAllPalettes: () => {
      setPaletteLayouts((prev) => {
        const next = { ...prev };
        let orderIdx = 0;
        (Object.keys(DEFAULT_PALETTE_LAYOUTS) as PaletteModuleId[]).forEach((id) => {
          next[id] = { ...next[id], dock: 'right', order: orderIdx++ };
        });
        return next;
      });
      setToolbarLayouts({ ...DEFAULT_TOOLBAR_LAYOUTS });
      flashStatus('Docked all floating toolbars and palettes');
    },
    onResetLayout: () => {
      setPaletteLayouts({ ...DEFAULT_PALETTE_LAYOUTS });
      setToolbarLayouts({ ...DEFAULT_TOOLBAR_LAYOUTS });
      setBars({ ...DEFAULT_BARS });
      setLayoutLocked(false);
      setShowRulers(true);
      flashStatus('Workspace layout reset to defaults');
    },
    onSetTheme: (t) => setTheme(t),
    onSetWindowMode: (m) => {
      setWindowMode(m);
      window.hivebrushAPI?.saveSettings({ windowMode: m }).catch(() => {});
    },
    onCascadeWindows: () => {
      setDocuments((prev) =>
        prev.map((d, idx) => ({
          ...d,
          mdiRect: {
            x: 20 + idx * 30,
            y: 16 + idx * 28,
            width: 720,
            height: 520,
            maximized: false,
            minimized: false,
            zIndex: 10 + idx,
          },
        }))
      );
    },
    onTileWindows: (dir) => {
      const n = documents.length || 1;
      setDocuments((prev) =>
        prev.map((d, idx) => ({
          ...d,
          mdiRect: {
            x: dir === 'v' ? Math.round((idx * 940) / n) : 8,
            y: dir === 'h' ? Math.round((idx * 640) / n) : 8,
            width: dir === 'v' ? Math.round(920 / n) : 920,
            height: dir === 'h' ? Math.round(620 / n) : 620,
            maximized: false,
            minimized: false,
            zIndex: 10 + idx,
          },
        }))
      );
    },

    onFlipVertical: () => flipMirrorDocument('v', false),
    onMirrorHorizontal: () => flipMirrorDocument('h', false),
    onRotate90: (dir) => rotateWholeDocument(dir === 'cw' ? 90 : dir === 'ccw' ? -90 : 180),
    onOpenFreeRotate: () => activeDoc && setModal({ type: 'rotate' }),
    onOpenResize: () => activeDoc && setModal({ type: 'resize' }),
    onOpenCanvasSize: () => activeDoc && setModal({ type: 'canvas-size' }),
    onCropToSelection: () => {
      if (activeDoc?.selection?.bounds) applyCropRect(activeDoc.selection.bounds);
    },
    onGrayscale: () => applyPixelOpToActiveLayer('Grayscale', applyGrayscale),
    onNegative: () => applyPixelOpToActiveLayer('Negative Image', applyNegative),
    onOpenImageInfo: () => activeDoc && setModal({ type: 'image-info' }),

    onOneStepPhotoFix: () => applyPixelOpToActiveLayer('One Step Photo Fix', applyOneStepPhotoFix),
    onAutoWhiteBalance: () => applyPixelOpToActiveLayer('Auto White Balance', applyAutoWhiteBalance),
    onOpenFilter: (filterId) => activeDoc && setModal({ type: 'filter', payload: { filterId } }),
    onOpenLevels: () => activeDoc && setModal({ type: 'levels' }),
    onOpenCurves: () => activeDoc && setModal({ type: 'curves' }),
    onOpenConvolution: () => activeDoc && setModal({ type: 'convolution' }),
    onQuickFilter: (kind) => {
      if (kind === 'blur') applyPixelOpToActiveLayer('Blur', (img) => gaussianBlurImageData(img, 1.5));
      else if (kind === 'blur-more') applyPixelOpToActiveLayer('Blur More', (img) => gaussianBlurImageData(img, 3.5));
      else if (kind === 'sharpen') {
        applyPixelOpToActiveLayer('Sharpen', (img) => applyConvolutionMatrix(img, [0, -1, 0, -1, 5, -1, 0, -1, 0], 3, 1, 0));
      } else if (kind === 'sharpen-more') {
        applyPixelOpToActiveLayer('Sharpen More', (img) => applyConvolutionMatrix(img, [-1, -1, -1, -1, 9, -1, -1, -1, -1], 3, 1, 0));
      }
    },

    onNewRasterLayer: () => {
      if (!activeDoc) return;
      commitDocMutation('New Raster Layer', (doc) => {
        const l = createLayer(doc.width, doc.height, `Raster ${doc.layers.length + 1}`);
        doc.layers.push(l);
        doc.activeLayerId = l.id;
      });
    },
    onDuplicateLayer: () => {
      if (!activeDoc || !activeLayer) return;
      commitDocMutation('Duplicate Layer', (doc) => {
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        if (idx < 0) return;
        const dup = cloneLayer(doc.layers[idx]);
        doc.layers.splice(idx + 1, 0, dup);
        doc.activeLayerId = dup.id;
      });
    },
    onDeleteLayer: () => {
      if (!activeDoc || activeDoc.layers.length <= 1) return;
      commitDocMutation('Delete Layer', (doc) => {
        const idx = doc.layers.findIndex((l) => l.id === doc.activeLayerId);
        if (idx < 0) return;
        doc.layers.splice(idx, 1);
        doc.activeLayerId = doc.layers[Math.min(idx, doc.layers.length - 1)].id;
      });
    },
    onMergeDown: () => {
      if (!activeDoc) return;
      const idx = activeDoc.layers.findIndex((l) => l.id === activeDoc.activeLayerId);
      if (idx <= 0) return;
      commitDocMutation('Merge Down', (doc) => {
        const top = doc.layers[idx];
        const bot = doc.layers[idx - 1];
        const merged = compositeDocument({ width: doc.width, height: doc.height, layers: [bot, top] });
        bot.canvas = merged;
        bot.x = 0;
        bot.y = 0;
        bot.opacity = 100;
        bot.blendMode = 'normal';
        doc.layers.splice(idx, 1);
        doc.activeLayerId = bot.id;
      });
    },
    onMergeVisible: () => {
      if (!activeDoc) return;
      commitDocMutation('Merge Visible', (doc) => {
        const vis = doc.layers.filter((l) => l.visible);
        if (vis.length === 0) return;
        const hidden = doc.layers.filter((l) => !l.visible);
        const flat = compositeDocument({ width: doc.width, height: doc.height, layers: vis });
        const mergedLayer: Layer = {
          ...createLayer(doc.width, doc.height, 'Merged'),
          canvas: flat,
        };
        doc.layers = [...hidden, mergedLayer];
        doc.activeLayerId = mergedLayer.id;
      });
    },
    onFlattenAll: () => {
      if (!activeDoc) return;
      commitDocMutation('Flatten Image', (doc) => {
        const flat = compositeDocument(doc);
        const bg: Layer = { ...createLayer(doc.width, doc.height, 'Background'), canvas: flat };
        doc.layers = [bg];
        doc.activeLayerId = bg.id;
      });
    },
    onPromoteSelection: () => {
      if (!activeDoc || !activeLayer || !activeDoc.selection) return;
      commitDocMutation('Promote Selection to Layer', (doc) => {
        const src = doc.layers.find((l) => l.id === doc.activeLayerId);
        if (!src || !doc.selection) return;
        const promoted = createLayer(doc.width, doc.height, 'Promoted Selection');
        const pctx = promoted.canvas.getContext('2d')!;
        pctx.drawImage(src.canvas, src.x, src.y);
        const img = pctx.getImageData(0, 0, doc.width, doc.height);
        const d = img.data;
        const sm = doc.selection.mask;
        for (let i = 0; i < sm.length; i++) {
          d[i * 4 + 3] = Math.round(d[i * 4 + 3] * (sm[i] / 255));
        }
        pctx.putImageData(img, 0, 0);
        doc.layers.push(promoted);
        doc.activeLayerId = promoted.id;
      });
    },
    onAddMask: (showAll) => {
      if (!activeDoc || !activeLayer) return;
      commitDocMutation('Add Layer Mask', (doc) => {
        const l = doc.layers.find((x) => x.id === doc.activeLayerId);
        if (!l) return;
        if (showAll === 'selection' && doc.selection) {
          const mc = createMaskCanvas(doc.width, doc.height, false);
          const mctx = mc.getContext('2d')!;
          const img = mctx.createImageData(doc.width, doc.height);
          for (let i = 0; i < doc.selection.mask.length; i++) {
            const v = doc.selection.mask[i];
            img.data[i * 4] = v;
            img.data[i * 4 + 1] = v;
            img.data[i * 4 + 2] = v;
            img.data[i * 4 + 3] = 255;
          }
          mctx.putImageData(img, 0, 0);
          l.mask = mc;
        } else {
          l.mask = createMaskCanvas(doc.width, doc.height, Boolean(showAll));
        }
        l.maskEnabled = true;
        l.editingMask = true;
      });
    },
    onInvertLayerMask: () => {
      if (!activeDoc || !activeLayer?.mask) return;
      commitDocMutation('Invert Layer Mask', (doc) => {
        const l = doc.layers.find((x) => x.id === doc.activeLayerId);
        if (!l?.mask) return;
        const ctx = l.mask.getContext('2d')!;
        const img = ctx.getImageData(0, 0, l.mask.width, l.mask.height);
        ctx.putImageData(applyNegative(img), 0, 0);
      });
    },
    onDeleteLayerMask: () => {
      if (!activeDoc || !activeLayer?.mask) return;
      commitDocMutation('Delete Layer Mask', (doc) => {
        const l = doc.layers.find((x) => x.id === doc.activeLayerId);
        if (!l) return;
        l.mask = null;
        l.editingMask = false;
      });
    },
    onMoveLayerOrder: (dir) => {
      if (!activeDoc) return;
      const idx = activeDoc.layers.findIndex((l) => l.id === activeDoc.activeLayerId);
      if (idx < 0) return;
      const targetIdx =
        dir === 'top'
          ? activeDoc.layers.length - 1
          : dir === 'bottom'
            ? 0
            : dir === 'up'
              ? Math.min(activeDoc.layers.length - 1, idx + 1)
              : Math.max(0, idx - 1);
      if (targetIdx === idx) return;
      commitDocMutation('Reorder Layer', (doc) => {
        const [item] = doc.layers.splice(idx, 1);
        doc.layers.splice(targetIdx, 0, item);
      });
    },

    onSelectAll: () => {
      if (!activeDoc) return;
      updateDocLive(activeDoc.id, (d) => {
        d.selection = selectAllMask(d.width, d.height);
      });
      flashStatus('Selected entire canvas');
    },
    onSelectNone: () => {
      if (!activeDoc) return;
      updateDocLive(activeDoc.id, (d) => {
        d.selection = null;
      });
      flashStatus('Selection cleared');
    },
    onInvertSelection: () => {
      if (!activeDoc) return;
      updateDocLive(activeDoc.id, (d) => {
        d.selection = invertSelectionMask(d.selection, d.width, d.height);
      });
      flashStatus('Selection inverted');
    },
    onOpenModifySelection: (op) => activeDoc?.selection && setModal({ type: 'selection-modify', payload: { op } }),
    onSelectionToAiMask: () => {
      if (!activeDoc?.selection) return;
      commitDocMutation('Selection → White Inpaint Mask', (d) => {
        if (d.selection) d.aiMask = new Uint8Array(d.selection.mask);
      });
      setPaletteLayouts((p) => ({ ...p, aiStudio: { ...p.aiStudio, visible: true, collapsed: false } }));
    },
    onAiMaskToSelection: () => {
      if (!activeDoc?.aiMask) return;
      commitDocMutation('Inpaint Mask → Selection', (d) => {
        if (!d.aiMask) return;
        const copy = new Uint8Array(d.aiMask);
        const bounds = computeSelectionBounds(copy, d.width, d.height);
        d.selection = bounds ? { mask: copy, width: d.width, height: d.height, bounds } : null;
      });
    },
    onClearAiMask: () => {
      if (!activeDoc?.aiMask) return;
      commitDocMutation('Clear Inpaint Mask', (d) => {
        d.aiMask = null;
      });
    },

    onOpenSwarmStudioMode: (mode) => {
      setSwarmMode(mode);
      setPaletteLayouts((p) => ({ ...p, aiStudio: { ...p.aiStudio, visible: true, collapsed: false } }));
      if (mode === 'inpaint') {
        setActiveTool('ai-mask');
      }
      flashStatus(`SwarmUI Inpaint Studio ready (${mode})`);
    },
    onOpenSwarmSettings: () => setModal({ type: 'swarm-settings' }),
    onOpenAiProviderSettings: (providerId) => {
      if (providerId === 'swarm') {
        setModal({ type: 'swarm-settings' });
      } else {
        setModal({ type: 'ai-provider-settings', payload: { providerId } });
      }
    },
    onSelectDoc: selectDoc,
    onOpenShortcuts: () => setModal({ type: 'shortcuts' }),
    onOpenAbout: () => setModal({ type: 'about' }),
  };

  // =========================================================================
  // GLOBAL KEYBOARD SHORTCUTS (Authentic PSP 8 + Pro Editor Hotkeys)
  // =========================================================================
  useEffect(() => {
    const isTextEntryTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      if (target instanceof HTMLTextAreaElement) return true;
      if (target instanceof HTMLInputElement) {
        const textTypes = new Set(['text', 'search', 'password', 'number', 'email', 'url', 'tel']);
        return textTypes.has((target.type || 'text').toLowerCase());
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const inTextInput = isTextEntryTarget(e.target);

      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        // Ctrl+Z = Undo, Ctrl+Y or Ctrl+Shift+Z = Redo (never blocked by range sliders, selects, or checkboxes!)
        if (k === 'z' && !e.shiftKey && !inTextInput) {
          e.preventDefault();
          e.stopPropagation();
          handleUndo();
          return;
        }
        if ((k === 'y' || (k === 'z' && e.shiftKey)) && !inTextInput) {
          e.preventDefault();
          e.stopPropagation();
          handleRedo();
          return;
        }
        if (k === 'n' && !e.shiftKey) { e.preventDefault(); setModal({ type: 'new-doc' }); return; }
        if (k === 'n' && e.shiftKey) { e.preventDefault(); menuHandlers.onNewRasterLayer(); return; }
        if (k === 'o') { e.preventDefault(); handleOpenDialog(); return; }
        if (k === 's' && !e.shiftKey) { e.preventDefault(); handleSave(); return; }
        if (k === 's' && e.shiftKey) { e.preventDefault(); handleSaveAs(); return; }
        if (k === 'a' && !inTextInput) { e.preventDefault(); menuHandlers.onSelectAll(); return; }
        if (k === 'd' && !inTextInput) { e.preventDefault(); menuHandlers.onSelectNone(); return; }
        if (k === 'i' && e.shiftKey && !inTextInput) { e.preventDefault(); menuHandlers.onInvertSelection(); return; }
        if (k === 'e' && !inTextInput) { e.preventDefault(); pasteAsNewSelection(); return; }
        if (k === 'j' && !inTextInput) { e.preventDefault(); menuHandlers.onDuplicateLayer(); return; }
        if (k === 'l' && !inTextInput) { e.preventDefault(); pasteAsNewLayer(); return; }
        if (k === 'm' && !inTextInput) { e.preventDefault(); menuHandlers.onOpenCurves(); return; }
        if (k === 'g' && e.shiftKey) { e.preventDefault(); menuHandlers.onOpenSwarmStudioMode('inpaint'); return; }
        if (k === 'p' && e.shiftKey && !inTextInput) { e.preventDefault(); menuHandlers.onPromoteSelection(); return; }
        if (k === 'x' && !inTextInput) { e.preventDefault(); copyPixels(false, true); return; }
        if (k === 'c' && !inTextInput) { e.preventDefault(); copyPixels(e.shiftKey, false); return; }
        if (k === '0') { e.preventDefault(); menuHandlers.onZoomFit(); return; }
        if (k === '1') { e.preventDefault(); menuHandlers.onZoom100(); return; }
        if (e.altKey && k === 'r') { e.preventDefault(); setShowRulers((v) => !v); return; }
        if (e.altKey && k === 'g') { e.preventDefault(); setShowGrid((v) => !v); return; }
        return;
      }

      const inAnyControl =
        inTextInput || e.target instanceof HTMLSelectElement;
      if (inAnyControl || modal.type !== 'none') return;

      if (e.shiftKey) {
        const sk = e.key.toLowerCase();
        if (sk === 'b') { e.preventDefault(); menuHandlers.onOpenFilter('brightness-contrast'); return; }
        if (sk === 'h') { e.preventDefault(); menuHandlers.onOpenFilter('hue-saturation'); return; }
        if (sk === 'l') { e.preventDefault(); menuHandlers.onOpenLevels(); return; }
        if (sk === 'g') { e.preventDefault(); menuHandlers.onOpenFilter('gamma'); return; }
        if (sk === 's') { e.preventDefault(); menuHandlers.onOpenResize(); return; }
        if (sk === 'r') { e.preventDefault(); menuHandlers.onCropToSelection(); return; }
        if (sk === 'i') { e.preventDefault(); menuHandlers.onOpenImageInfo(); return; }
      }

      if (e.key === 'F1') { e.preventDefault(); setModal({ type: 'shortcuts' }); return; }
      if (e.key === 'F3') { e.preventDefault(); menuHandlers.onTogglePaletteModule('history'); return; }
      if (e.key === 'F4') { e.preventDefault(); menuHandlers.onToggleBar('toolOptions'); return; }
      if (e.key === 'F6') { e.preventDefault(); menuHandlers.onTogglePaletteModule('materials'); return; }
      if (e.key === 'F8') { e.preventDefault(); menuHandlers.onTogglePaletteModule('layers'); return; }
      if (e.key === 'F9') { e.preventDefault(); menuHandlers.onTogglePaletteModule('overview'); return; }
      if (e.key === 'F10') { e.preventDefault(); menuHandlers.onTogglePaletteModule('aiStudio'); return; }
      if (e.key === 'Delete') { e.preventDefault(); menuHandlers.onClearSelectionPixels(); return; }
      if (e.key === '+' || e.key === '=') { menuHandlers.onZoomIn(); return; }
      if (e.key === '-') { menuHandlers.onZoomOut(); return; }
      if (e.key === '[') {
        setToolSettings((s) => ({
          ...s,
          brushSize: Math.max(1, s.brushSize - 4),
          aiMaskSize: Math.max(4, s.aiMaskSize - 6),
          warpSize: Math.max(4, s.warpSize - 12),
          scratchWidth: Math.max(4, s.scratchWidth - 4),
        }));
        return;
      }
      if (e.key === ']') {
        setToolSettings((s) => ({
          ...s,
          brushSize: Math.min(512, s.brushSize + 4),
          aiMaskSize: Math.min(512, s.aiMaskSize + 6),
          warpSize: Math.min(512, s.warpSize + 12),
          scratchWidth: Math.min(512, s.scratchWidth + 4),
        }));
        return;
      }

      // Single-key tool shortcuts
      const toolKeyMap: Record<string, ToolId> = {
        h: 'pan',
        z: 'zoom',
        m: 'pick',
        c: 'crop',
        s: 'select-rect',
        l: 'select-lasso',
        w: 'magic-wand',
        e: 'dropper',
        b: 'brush',
        q: 'warp',
        r: 'clone',
        k: 'scratch-remover',
        x: 'eraser',
        f: 'fill',
        g: 'gradient',
        t: 'text',
        u: 'shape',
        i: 'ai-mask',
      };
      const t = toolKeyMap[e.key.toLowerCase()];
      if (t) {
        if (t === 'dropper') {
          if (activeTool !== 'dropper') {
            dropperReturnToolRef.current = activeTool;
          }
        } else {
          dropperReturnToolRef.current = null;
        }
        setActiveTool(t);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // =========================================================================
  // MODULAR DRAG-AND-DROP, DOCKING, FLOATING & LOCKING FOR PALETTES
  // =========================================================================
  const bringPaletteToFront = useCallback((id: PaletteModuleId) => {
    floatZRef.current += 1;
    const z = floatZRef.current;
    setPaletteLayouts((prev) => ({
      ...prev,
      [id]: { ...prev[id], zIndex: z },
    }));
  }, []);

  const togglePaletteCollapse = useCallback((id: PaletteModuleId) => {
    setPaletteLayouts((prev) => ({
      ...prev,
      [id]: { ...prev[id], collapsed: !prev[id].collapsed },
    }));
  }, []);

  const togglePaletteFloatDock = useCallback(
    (id: PaletteModuleId) => {
      if (layoutLocked) return;
      floatZRef.current += 1;
      const z = floatZRef.current;
      setPaletteLayouts((prev) => {
        const cur = prev[id];
        if (cur.dock === 'floating') {
          const rightCount = (Object.values(prev) as PaletteModuleLayout[]).filter(
            (p) => p.dock === 'right' && p.id !== id
          ).length;
          return {
            ...prev,
            [id]: { ...cur, dock: 'right', order: rightCount },
          };
        }
        return {
          ...prev,
          [id]: {
            ...cur,
            dock: 'floating',
            floatX: Math.max(60, Math.min(window.innerWidth - 310, cur.floatX || window.innerWidth - 360)),
            floatY: Math.max(76, Math.min(window.innerHeight - 220, cur.floatY || 100)),
            zIndex: z,
          },
        };
      });
    },
    [layoutLocked]
  );

  const computeDropSlotIndex = (dockEl: HTMLDivElement | null, clientY: number, draggingId: PaletteModuleId): number => {
    if (!dockEl) return 0;
    const items = Array.from(dockEl.querySelectorAll<HTMLElement>('[data-palette-id]')).filter(
      (el) => el.dataset.paletteId !== draggingId
    );
    let idx = items.length;
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        idx = i;
        break;
      }
    }
    return idx;
  };

  const handlePaletteHeaderPointerDown = useCallback(
    (e: React.PointerEvent, id: PaletteModuleId) => {
      if (e.button !== 0 || layoutLocked) return;
      const curLayout = paletteLayouts[id];
      const startX = e.clientX;
      const startY = e.clientY;
      const origFloatX = curLayout.floatX;
      const origFloatY = curLayout.floatY;
      const isFloatingStart = curLayout.dock === 'floating';
      let dragging = false;
      let latestTarget: { zone: DockZone; index: number; clientX: number; clientY: number } = {
        zone: curLayout.dock,
        index: curLayout.order,
        clientX: startX,
        clientY: startY,
      };

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) < 6) return;
        dragging = true;

        const winW = window.innerWidth;
        const leftThreshold = isFloatingStart ? 90 : 250;
        const rightThreshold = isFloatingStart ? winW - 90 : winW - 285;

        let targetZone: DockZone = 'floating';
        let targetIndex = 0;
        if (ev.clientX < leftThreshold) {
          targetZone = 'left';
          targetIndex = computeDropSlotIndex(leftDockRef.current, ev.clientY, id);
        } else if (ev.clientX > rightThreshold) {
          targetZone = 'right';
          targetIndex = computeDropSlotIndex(rightDockRef.current, ev.clientY, id);
        }

        latestTarget = { zone: targetZone, index: targetIndex, clientX: ev.clientX, clientY: ev.clientY };

        if (isFloatingStart) {
          const nextX = Math.max(0, Math.min(winW - 120, origFloatX + dx));
          const nextY = Math.max(26, Math.min(window.innerHeight - 40, origFloatY + dy));
          setPaletteLayouts((prev) => ({
            ...prev,
            [id]: { ...prev[id], floatX: Math.round(nextX), floatY: Math.round(nextY) },
          }));
        }

        setDragInfo({
          id,
          title: PALETTE_META[id].title,
          clientX: ev.clientX,
          clientY: ev.clientY,
          targetZone,
          targetIndex,
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDragInfo(null);

        if (!dragging) return;

        const { zone, index, clientX, clientY } = latestTarget;
        if (zone === 'left' || zone === 'right') {
          setPaletteLayouts((prev) => {
            const next = { ...prev };
            const siblings = (Object.values(next) as PaletteModuleLayout[])
              .filter((p) => p.dock === zone && p.id !== id)
              .sort((a, b) => a.order - b.order);
            const clamped = Math.max(0, Math.min(siblings.length, index));
            siblings.splice(clamped, 0, { ...next[id], dock: zone });
            siblings.forEach((p, idx) => {
              next[p.id] = { ...p, dock: zone, order: idx };
            });
            return next;
          });
          flashStatus(`Docked ${PALETTE_META[id].title} to ${zone === 'left' ? 'Left' : 'Right'} Dock`);
        } else if (!isFloatingStart) {
          floatZRef.current += 1;
          const z = floatZRef.current;
          const fx = Math.max(40, Math.min(window.innerWidth - 290, Math.round(clientX - 130)));
          const fy = Math.max(54, Math.min(window.innerHeight - 160, Math.round(clientY - 12)));
          setPaletteLayouts((prev) => ({
            ...prev,
            [id]: { ...prev[id], dock: 'floating', floatX: fx, floatY: fy, zIndex: z },
          }));
          flashStatus(`Undocked ${PALETTE_META[id].title} (floating)`);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [layoutLocked, paletteLayouts, flashStatus]
  );

  const leftDockedPalettes = (Object.values(paletteLayouts) as PaletteModuleLayout[])
    .filter((p) => p.visible && p.dock === 'left')
    .sort((a, b) => a.order - b.order);

  const rightDockedPalettes = (Object.values(paletteLayouts) as PaletteModuleLayout[])
    .filter((p) => p.visible && p.dock === 'right')
    .sort((a, b) => a.order - b.order);

  const floatingPalettes = (Object.values(paletteLayouts) as PaletteModuleLayout[])
    .filter((p) => p.visible && p.dock === 'floating')
    .sort((a, b) => a.zIndex - b.zIndex);

  const showLeftDock = leftDockedPalettes.length > 0 || dragInfo?.targetZone === 'left';
  const showRightDock = rightDockedPalettes.length > 0 || dragInfo?.targetZone === 'right';

  const renderPaletteModule = (layout: PaletteModuleLayout) => {
    const id = layout.id;
    let body: React.ReactNode = null;
    let headerStyle: React.CSSProperties | undefined;
    let icon: React.ReactNode | undefined;
    let extraHeaderButtons: React.ReactNode | undefined;

    const aiHeaderStyle: React.CSSProperties = {
      background: `linear-gradient(90deg, ${aiProviderConfig.gradStart}, ${aiProviderConfig.gradEnd})`,
      color: '#ffffff',
    };

    if (id === 'aiStudio') {
      headerStyle = aiHeaderStyle;
      icon = <Sparkles size={11} style={{ flexShrink: 0 }} />;
      extraHeaderButtons = (
        <button
          type="button"
          className="psp-win-btn"
          style={{ width: 15, height: 14 }}
          title="AI & SwarmUI Settings"
          onClick={(e) => {
            e.stopPropagation();
            if (aiProvider === 'swarm') {
              setModal({ type: 'swarm-settings' });
            } else {
              setModal({ type: 'ai-provider-settings', payload: { providerId: aiProvider } });
            }
          }}
        >
          <Settings size={10} />
        </button>
      );
      body = <SwarmPrompterPalette />;
    } else if (id === 'prompterVault') {
      headerStyle = aiHeaderStyle;
      icon = (
        <img
          src={prompterIconUrl}
          alt="Prompter"
          style={{ width: 13, height: 13, flexShrink: 0, display: 'block', borderRadius: 2 }}
        />
      );
      body = <PrompterVaultPalette />;
    } else if (id === 'swarmSettings') {
      if (!aiProviderConfig.hasGenerationSettings) return null;
      headerStyle = aiHeaderStyle;
      icon = <Sparkles size={11} style={{ flexShrink: 0 }} />;
      body = <SwarmSettingsPalette />;
    } else if (id === 'swarmModels') {
      if (!aiProviderConfig.hasModelsLoras) return null;
      headerStyle = aiHeaderStyle;
      icon = <Sparkles size={11} style={{ flexShrink: 0 }} />;
      body = <SwarmModelsPalette />;
    } else if (id === 'swarmBatch') {
      headerStyle = aiHeaderStyle;
      icon = <Sparkles size={11} style={{ flexShrink: 0 }} />;
      body = <SwarmBatchPalette />;
    } else if (id === 'swarmHistory') {
      headerStyle = aiHeaderStyle;
      icon = <Sparkles size={11} style={{ flexShrink: 0 }} />;
      body = <SwarmHistoryPalette />;
    } else if (id === 'materials') {
      body = <MaterialsPalette materials={materials} onChange={setMaterials} />;
    } else if (id === 'layers') {
      body = (
        <LayersPalette
          doc={activeDoc}
          renderVersion={renderVersion}
          onSelectLayer={(layerId, editMask) => {
            if (!activeDoc) return;
            updateDocLive(activeDoc.id, (d) => {
              d.activeLayerId = layerId;
              d.layers.forEach((l) => {
                l.editingMask = l.id === layerId ? Boolean(editMask && l.mask) : false;
              });
            });
          }}
          onToggleVisibility={(layerId) => {
            if (!activeDoc) return;
            updateDocLive(
              activeDoc.id,
              (d) => {
                const l = d.layers.find((x) => x.id === layerId);
                if (l) l.visible = !l.visible;
              },
              true
            );
          }}
          onChangeOpacity={(layerId, opacity) => {
            if (!activeDoc) return;
            updateDocLive(
              activeDoc.id,
              (d) => {
                const l = d.layers.find((x) => x.id === layerId);
                if (l) l.opacity = opacity;
              },
              true
            );
          }}
          onChangeBlendMode={(layerId, mode: BlendMode) => {
            if (!activeDoc) return;
            updateDocLive(
              activeDoc.id,
              (d) => {
                const l = d.layers.find((x) => x.id === layerId);
                if (l) l.blendMode = mode;
              },
              true
            );
          }}
          onToggleLockAlpha={(layerId) => {
            if (!activeDoc) return;
            updateDocLive(activeDoc.id, (d) => {
              const l = d.layers.find((x) => x.id === layerId);
              if (l) l.lockedAlpha = !l.lockedAlpha;
            });
          }}
          onRenameLayer={(layerId, name) => {
            if (!activeDoc) return;
            updateDocLive(activeDoc.id, (d) => {
              const l = d.layers.find((x) => x.id === layerId);
              if (l) l.name = name;
            });
          }}
          onNewLayer={menuHandlers.onNewRasterLayer}
          onDuplicateLayer={menuHandlers.onDuplicateLayer}
          onDeleteLayer={menuHandlers.onDeleteLayer}
          onMergeDown={menuHandlers.onFlattenAll}
          onAddMask={() => menuHandlers.onAddMask(true)}
          onMoveLayer={(dir) => menuHandlers.onMoveLayerOrder(dir)}
        />
      );
    } else if (id === 'overview') {
      body = (
        <OverviewPalette
          doc={activeDoc}
          renderVersion={renderVersion}
        />
      );
    } else if (id === 'history') {
      body = <HistoryPalette doc={activeDoc} onJumpToHistory={jumpToHistory} />;
    }

    return (
      <DockablePaletteFrame
        key={id}
        layout={layout}
        title={PALETTE_META[id].title}
        icon={icon}
        headerStyle={headerStyle}
        extraHeaderButtons={extraHeaderButtons}
        locked={layoutLocked}
        isDraggingThis={dragInfo?.id === id}
        onToggleCollapse={() => togglePaletteCollapse(id)}
        onToggleFloatDock={() => togglePaletteFloatDock(id)}
        onClose={() => menuHandlers.onTogglePaletteModule(id)}
        onBringToFront={() => bringPaletteToFront(id)}
        onHeaderPointerDown={handlePaletteHeaderPointerDown}
        onResizeFloatingWidth={(w) =>
          setPaletteLayouts((prev) => ({
            ...prev,
            [id]: { ...prev[id], floatWidth: w },
          }))
        }
      >
        {body}
      </DockablePaletteFrame>
    );
  };

  const renderDockList = (list: PaletteModuleLayout[], zone: 'left' | 'right') => {
    const isTargetingThisDock = dragInfo?.targetZone === zone;
    const elements: React.ReactNode[] = [];
    list.forEach((p, idx) => {
      if (isTargetingThisDock && dragInfo.targetIndex === idx) {
        elements.push(<div key={`slot-${zone}-${idx}`} className="psp-drop-slot-bar" />);
      }
      elements.push(renderPaletteModule(p));
    });
    if (isTargetingThisDock && dragInfo.targetIndex >= list.length) {
      elements.push(<div key={`slot-${zone}-end`} className="psp-drop-slot-bar" />);
    }
    if (list.length === 0 && isTargetingThisDock) {
      elements.push(
        <div
          key={`hint-${zone}`}
          style={{
            padding: 12,
            textAlign: 'center',
            color: 'var(--accent)',
            fontWeight: 700,
            fontSize: 10.5,
          }}
        >
          Drop here to dock on {zone === 'left' ? 'Left' : 'Right'}
        </div>
      );
    }
    return elements;
  };

  // =========================================================================
  // MOVABLE / DOCKABLE / FLOATING TOOLBARS (Standard, Tool Options, Tools)
  // =========================================================================
  const bringToolbarToFront = useCallback((id: ToolbarId) => {
    floatZRef.current += 1;
    const z = floatZRef.current;
    setToolbarLayouts((prev) => ({
      ...prev,
      [id]: { ...prev[id], zIndex: z },
    }));
  }, []);

  const toggleToolbarFloatDock = useCallback(
    (id: ToolbarId) => {
      if (layoutLocked) return;
      floatZRef.current += 1;
      const z = floatZRef.current;
      setToolbarLayouts((prev) => {
        const cur = prev[id];
        if (cur.dock === 'floating') {
          const defDock = DEFAULT_TOOLBAR_LAYOUTS[id].dock;
          return {
            ...prev,
            [id]: { ...cur, dock: defDock, order: DEFAULT_TOOLBAR_LAYOUTS[id].order },
          };
        }
        return {
          ...prev,
          [id]: {
            ...cur,
            dock: 'floating',
            floatX: Math.max(48, Math.min(window.innerWidth - 360, cur.floatX || 140)),
            floatY: Math.max(54, Math.min(window.innerHeight - 120, cur.floatY || 110)),
            zIndex: z,
          },
        };
      });
    },
    [layoutLocked]
  );

  const handleToolbarGripPointerDown = useCallback(
    (e: React.PointerEvent, id: ToolbarId) => {
      if (e.button !== 0 || layoutLocked) return;
      e.preventDefault();
      const cur = toolbarLayouts[id];
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = cur.floatX;
      const origY = cur.floatY;
      const isFloatingStart = cur.dock === 'floating';
      let dragging = false;
      let latestZone: ToolbarDockZone = cur.dock;
      let lastClientX = startX;
      let lastClientY = startY;

      const detectToolbarZone = (cx: number, cy: number): ToolbarDockZone => {
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        if (cy < 98) return 'top';
        if (cy > winH - 72) return 'bottom';
        // Check Above-Canvas center region before side edges
        const centerRect = centerColumnRef.current?.getBoundingClientRect();
        if (
          centerRect &&
          cx >= centerRect.left + 32 &&
          cx <= centerRect.right - 32 &&
          cy >= centerRect.top - 14 &&
          cy <= centerRect.top + 56
        ) {
          return 'canvas-top';
        }
        if (id === 'toolsToolbar') {
          if (cx < 72 || (centerRect && Math.abs(cx - centerRect.left) < 42)) return 'left';
          if (cx > winW - 72 || (centerRect && Math.abs(cx - centerRect.right) < 42)) return 'right';
        }
        return 'floating';
      };

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!dragging && Math.hypot(dx, dy) < 6) return;
        dragging = true;
        lastClientX = ev.clientX;
        lastClientY = ev.clientY;
        latestZone = detectToolbarZone(ev.clientX, ev.clientY);

        if (isFloatingStart) {
          const nx = Math.max(8, Math.min(window.innerWidth - 140, origX + dx));
          const ny = Math.max(24, Math.min(window.innerHeight - 44, origY + dy));
          setToolbarLayouts((prev) => ({
            ...prev,
            [id]: { ...prev[id], floatX: Math.round(nx), floatY: Math.round(ny) },
          }));
        }

        setToolbarDragInfo({
          id,
          title: TOOLBAR_META[id].title,
          clientX: ev.clientX,
          clientY: ev.clientY,
          targetZone: latestZone,
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setToolbarDragInfo(null);
        if (!dragging) return;

        if (latestZone !== 'floating') {
          setToolbarLayouts((prev) => {
            const next = { ...prev };
            const siblings = (Object.values(next) as ToolbarLayout[])
              .filter((t) => t.dock === latestZone && t.id !== id)
              .sort((a, b) => a.order - b.order);
            siblings.push({ ...next[id], dock: latestZone });
            siblings.forEach((t, idx) => {
              next[t.id] = { ...t, dock: latestZone, order: idx };
            });
            return next;
          });
          const zoneLabels: Record<ToolbarDockZone, string> = {
            top: 'Top Toolbar Area',
            'canvas-top': 'Above Canvas',
            bottom: 'Bottom Toolbar Area',
            left: 'Left Side of Canvas',
            right: 'Right Side of Canvas',
            floating: 'Floating',
          };
          flashStatus(`Docked ${TOOLBAR_META[id].title} to ${zoneLabels[latestZone]}`);
        } else if (!isFloatingStart) {
          floatZRef.current += 1;
          const z = floatZRef.current;
          const fx = Math.max(16, Math.min(window.innerWidth - 280, Math.round(lastClientX - 40)));
          const fy = Math.max(30, Math.min(window.innerHeight - 80, Math.round(lastClientY - 12)));
          setToolbarLayouts((prev) => ({
            ...prev,
            [id]: { ...prev[id], dock: 'floating', floatX: fx, floatY: fy, zIndex: z },
          }));
          flashStatus(`Undocked ${TOOLBAR_META[id].title} (floating)`);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [layoutLocked, toolbarLayouts, flashStatus]
  );

  const renderToolbarModule = (layout: ToolbarLayout) => {
    const id = layout.id;
    if (!bars[id]) return null;
    const isVertical = layout.dock === 'left' || layout.dock === 'right';
    let inner: React.ReactNode = null;

    if (id === 'standardToolbar') {
      inner = (
        <StandardToolbar
          hasDoc={Boolean(activeDoc)}
          canUndo={Boolean(activeDoc && activeDoc.historyIndex > 0)}
          canRedo={Boolean(activeDoc && activeDoc.historyIndex < activeDoc.history.length - 1)}
          hasClipboard={Boolean(clipboardCanvas)}
          showRulers={showRulers}
          showGrid={showGrid}
          layoutLocked={layoutLocked}
          windowMode={windowMode}
          theme={theme}
          zoom={activeDoc?.zoom ?? 1}
          swarmConnected={swarmAvailableModels.length > 0}
          onNew={menuHandlers.onNew}
          onOpen={menuHandlers.onOpen}
          onSave={menuHandlers.onSave}
          onExport={menuHandlers.onExport}
          onCut={menuHandlers.onCut}
          onCopy={menuHandlers.onCopy}
          onPaste={menuHandlers.onPasteAsLayer}
          onUndo={menuHandlers.onUndo}
          onRedo={menuHandlers.onRedo}
          onZoomOut={menuHandlers.onZoomOut}
          onZoom100={menuHandlers.onZoom100}
          onZoomFit={menuHandlers.onZoomFit}
          onZoomIn={menuHandlers.onZoomIn}
          onToggleRulers={menuHandlers.onToggleRulers}
          onToggleGrid={menuHandlers.onToggleGrid}
          onToggleLayoutLock={menuHandlers.onToggleLayoutLock}
          onToggleWindowMode={() => menuHandlers.onSetWindowMode(windowMode === 'mdi' ? 'tabbed' : 'mdi')}
          onOneStepPhotoFix={menuHandlers.onOneStepPhotoFix}
          onOpenSwarmGenerate={() => menuHandlers.onOpenSwarmStudioMode('generate')}
          onSetTheme={setTheme}
        />
      );
    } else if (id === 'toolOptions') {
      inner = (
        <ToolOptionsBar
          activeTool={activeTool}
          settings={toolSettings}
          activeDoc={activeDoc}
          cropBox={cropBox}
          onChange={(partial) => setToolSettings((s) => ({ ...s, ...partial }))}
          onCropBoxChange={setCropBox}
          onApplyCrop={() => cropBox && applyCropRect(cropBox)}
          onCancelCrop={() => setCropBox(null)}
          onSelectNone={menuHandlers.onSelectNone}
          onInvertSelection={menuHandlers.onInvertSelection}
          onSelectionToAiMask={menuHandlers.onSelectionToAiMask}
          onClearAiMask={menuHandlers.onClearAiMask}
          onOpenAiStudio={() => menuHandlers.onOpenSwarmStudioMode('inpaint')}
          swarmCreativity={swarmCreativity}
          onSwarmCreativityChange={handleSwarmCreativityChange}
          objectOverlayEnabled={objectOverlayEnabled}
          objectTagsAlwaysOn={objectTagsAlwaysOn}
          objectDetectBusy={objectDetectBusy}
          onToggleObjectOverlay={(enabled) => {
            setObjectOverlayEnabled(enabled);
            localStorage.setItem('hivebrush_object_overlay', String(enabled));
          }}
          onToggleObjectTagsAlwaysOn={(alwaysOn) => {
            setObjectTagsAlwaysOn(alwaysOn);
            localStorage.setItem('hivebrush_object_tags_always_on', String(alwaysOn));
          }}
          onDetectObjects={handleDetectObjects}
          onMoveActiveLayer={(x, y) => {
            if (!activeDoc) return;
            updateDocLive(
              activeDoc.id,
              (d) => {
                const l = d.layers.find((item) => item.id === d.activeLayerId);
                if (l) {
                  l.x = x;
                  l.y = y;
                }
              },
              true
            );
          }}
          onFlipActiveLayer={(axis) => flipMirrorDocument(axis, true)}
          hasActiveWarp={hasActiveWarp}
          onApplyWarp={() => {
            setWarpCommand({ kind: 'apply', seq: Date.now() });
            flashStatus('Applied Warp Brush deformation');
          }}
          onCancelWarp={() => {
            setWarpCommand({ kind: 'cancel', seq: Date.now() });
            flashStatus('Cancelled Warp Brush session');
          }}
        />
      );
    } else if (id === 'toolsToolbar') {
      inner = (
        <ToolsToolbar
          activeTool={activeTool}
          orientation={isVertical ? 'vertical' : 'horizontal'}
          onSelectTool={(t) => {
            dropperReturnToolRef.current = null;
            setActiveTool(t);
          }}
        />
      );
    }

    return (
      <DockableToolbarFrame
        key={id}
        layout={layout}
        title={TOOLBAR_META[id].title}
        locked={layoutLocked}
        isDraggingThis={toolbarDragInfo?.id === id}
        onGripPointerDown={handleToolbarGripPointerDown}
        onToggleFloatDock={toggleToolbarFloatDock}
        onClose={(barId) => menuHandlers.onToggleBar(barId)}
        onBringToFront={bringToolbarToFront}
      >
        {inner}
      </DockableToolbarFrame>
    );
  };

  const getToolbarsInZone = (zone: ToolbarDockZone) =>
    (Object.values(toolbarLayouts) as ToolbarLayout[])
      .filter((t) => bars[t.id] && t.dock === zone)
      .sort((a, b) => a.order - b.order);

  const topToolbars = getToolbarsInZone('top');
  const canvasTopToolbars = getToolbarsInZone('canvas-top');
  const leftToolbars = getToolbarsInZone('left');
  const rightToolbars = getToolbarsInZone('right');
  const bottomToolbars = getToolbarsInZone('bottom');
  const floatingToolbars = (Object.values(toolbarLayouts) as ToolbarLayout[])
    .filter((t) => bars[t.id] && t.dock === 'floating')
    .sort((a, b) => a.zIndex - b.zIndex);

  return (
    <SwarmStudioProvider
      aiProvider={aiProvider}
      onAiProviderChange={handleAiProviderChange}
      onOpenAiSettings={() => {
        if (aiProvider === 'swarm') {
          setModal({ type: 'swarm-settings' });
        } else {
          setModal({ type: 'ai-provider-settings', payload: { providerId: aiProvider } });
        }
      }}
      doc={activeDoc}
      activeTool={activeTool}
      swarmUrl={swarmUrl}
      swarmToken={swarmToken}
      swarmMode={swarmMode}
      swarmCreativity={swarmCreativity}
      swarmModel={swarmModel}
      swarmLoras={swarmLoras}
      swarmAvailableModels={visibleSwarmModels}
      swarmAvailableLoras={visibleSwarmLoras}
      swarmVersion={swarmVersion}
      onSwarmModeChange={setSwarmMode}
      onSwarmCreativityChange={handleSwarmCreativityChange}
      onSwarmModelChange={(m) => {
        setSwarmModel(m);
        localStorage.setItem('hivebrush_swarm_model', m);
        window.hivebrushAPI?.saveSettings({ swarmModel: m }).catch(() => {});
      }}
      onSwarmLorasChange={(next) => {
        setSwarmLoras(next);
        localStorage.setItem('hivebrush_swarm_loras', JSON.stringify(next));
      }}
      onSwarmAssetsLoaded={(models, loras, ver) => {
        setSwarmAvailableModels(models);
        setSwarmAvailableLoras(loras);
        setSwarmVersion(ver);
        flashStatus(`SwarmUI: loaded ${models.length} model(s) & ${loras.length} LoRA(s)`);
      }}
      onSelectInpaintMaskBrush={() => setActiveTool('ai-mask')}
      onSelectionToInpaintMask={menuHandlers.onSelectionToAiMask}
      onClearInpaintMask={menuHandlers.onClearAiMask}
      onOpenGeneratedAsNewDoc={(canvas, promptLabel, w, h) => {
        const safeSlug = promptLabel
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 28);
        const docName = `${safeSlug || 'SwarmUI_Gen'}_${w}x${h}.png`;
        const bgLayer: Layer = {
          ...createLayer(w, h, 'Background'),
          canvas,
        };
        const offset = (documents.length % 6) * 28;
        const newDoc: EditorDocument = {
          id: genId('doc'),
          name: docName,
          filePath: null,
          width: w,
          height: h,
          dpi: 72,
          layers: [bgLayer],
          activeLayerId: bgLayer.id,
          selection: null,
          aiMask: null,
          zoom: w > 960 || h > 680 ? Number(Math.min(0.85, Math.min(820 / w, 580 / h)).toFixed(3)) : 1,
          panX: 0,
          panY: 0,
          dirty: true,
          history: [],
          historyIndex: 0,
          mdiRect: {
            x: 24 + offset,
            y: 18 + offset,
            width: Math.min(860, Math.max(540, w + 48)),
            height: Math.min(620, Math.max(420, h + 64)),
            maximized: false,
            minimized: false,
            zIndex: zCounterRef.current + 1,
          },
          guides: [],
          cloneSource: null,
        };
        newDoc.history = [createHistoryEntry(newDoc, `SwarmUI Generate (${w}×${h})`)];
        addDocument(newDoc);
        flashStatus(`Opened generated ${w}×${h} image: ${docName}`);
      }}
      onOpenDataUrlAsNewDoc={(dataUrl, docName) => {
        createDocumentFromImageUrl(dataUrl, docName, null, documents.length).then((newDoc) => {
          addDocument(newDoc);
          flashStatus(`Opened from Generation History: ${docName}`);
        });
      }}
      onOpenFilePathAsNewDoc={(filePath) => {
        void handleOpenRecentPath(filePath);
      }}
      onCommitResult={({ canvas, asNewLayer, promptLabel }) => {
        if (!activeDoc) return;
        if (asNewLayer) {
          commitDocMutation(`SwarmUI (${promptLabel.slice(0, 22)})`, (doc) => {
            const existingIdx = doc.layers.findIndex((l) => l.name === 'Generated');
            if (existingIdx >= 0) {
              const existing = doc.layers[existingIdx];
              existing.canvas = canvas;
              existing.x = 0;
              existing.y = 0;
              existing.visible = true;
              existing.opacity = 1;
              doc.activeLayerId = existing.id;
            } else {
              const layer: Layer = {
                ...createLayer(doc.width, doc.height, 'Generated'),
                canvas,
              };
              const maskIdx = doc.layers.findIndex((l) => l.name === 'Mask');
              if (maskIdx >= 0) {
                doc.layers.splice(maskIdx, 0, layer);
              } else {
                doc.layers.push(layer);
              }
              doc.activeLayerId = layer.id;
            }
            doc.aiMask = null;
          });
        } else {
          commitDocMutation(`Apply Generated (${promptLabel.slice(0, 22)})`, (doc) => {
            const bg = doc.layers.find((x) => x.name === 'Background') || doc.layers[0];
            if (bg) {
              bg.canvas.getContext('2d')!.drawImage(canvas, -bg.x, -bg.y);
              doc.activeLayerId = bg.id;
            }
            doc.layers = doc.layers.filter((x) => x.name !== 'Generated');
            doc.aiMask = null;
          });
        }
      }}
    >
      <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Hidden fallback browser file input */}
      <input
        ref={hiddenFileInputRef}
        type="file"
        multiple
        accept=".hivebrush,image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files) openFilesFromList(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Frameless Retro Windows XP/2000 Title Bar */}
      <TitleBar
        docName={activeDoc?.name || null}
        docDirty={Boolean(activeDoc?.dirty)}
        theme={theme}
        aiProviderConfig={aiProviderConfig}
        swarmConnected={swarmAvailableModels.length > 0}
        onOpenSwarmSettings={() => {
          if (aiProvider === 'swarm') {
            setModal({ type: 'swarm-settings' });
          } else {
            setModal({ type: 'ai-provider-settings', payload: { providerId: aiProvider } });
          }
        }}
        onRequestClose={requestAppExit}
      />

      {/* Classic PSP 8 Menu Bar */}
      <MenuBar
        activeDoc={activeDoc}
        documents={documents}
        theme={theme}
        aiProviderConfig={aiProviderConfig}
        showRulers={showRulers}
        showGrid={showGrid}
        objectOverlayEnabled={objectOverlayEnabled}
        objectTagsAlwaysOn={objectTagsAlwaysOn}
        windowMode={windowMode}
        paletteLayouts={paletteLayouts}
        bars={bars}
        layoutLocked={layoutLocked}
        canUndo={Boolean(activeDoc && activeDoc.historyIndex > 0)}
        canRedo={Boolean(activeDoc && activeDoc.historyIndex < activeDoc.history.length - 1)}
        hasClipboard={Boolean(clipboardCanvas)}
        handlers={menuHandlers}
      />

      {/* Top Docked Toolbars (Standard Toolbar, Tool Options, etc.) */}
      {toolbarDragInfo?.targetZone === 'top' && <div className="psp-drop-slot-bar" style={{ margin: 0 }} />}
      {topToolbars.map((t) => renderToolbarModule(t))}

      {/* Main Editor Area: Left Dock + Center (Above-Canvas Toolbars + Canvas Row) + Right Dock */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        {/* Left Docked Palettes Column */}
        {showLeftDock && (
          <div
            ref={leftDockRef}
            className={`psp-dock-column dock-left ${dragInfo?.targetZone === 'left' ? 'psp-dock-drop-highlight' : ''}`}
          >
            {renderDockList(leftDockedPalettes, 'left')}
          </div>
        )}

        {/* Center Column: Above-Canvas Toolbars + Optional Left/Right Vertical Toolbars + MDI Workspace */}
        <div
          ref={centerColumnRef}
          style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        >
          {toolbarDragInfo?.targetZone === 'canvas-top' && <div className="psp-drop-slot-bar" style={{ margin: 0 }} />}
          {canvasTopToolbars.map((t) => renderToolbarModule(t))}

          <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
            {leftToolbars.map((t) => renderToolbarModule(t))}

            <MDIWorkspace
              documents={documents}
              activeDocId={activeDoc?.id || null}
              windowMode={windowMode}
              renderVersion={renderVersion}
              activeTool={activeTool}
              aiProviderConfig={aiProviderConfig}
              settings={toolSettings}
              materials={materials}
              showRulers={showRulers}
              showGrid={showGrid}
              gridSize={gridSize}
              cropBox={cropBox}
              onCropBoxChange={setCropBox}
              onSelectDoc={selectDoc}
              onCloseDoc={(id) => {
                const next = documents.filter((d) => d.id !== id);
                setDocuments(next);
                if (activeDocId === id) setActiveDocId(next[next.length - 1]?.id || null);
              }}
              onUpdateMdiRect={(id, patch) => {
                setDocuments((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, mdiRect: { ...d.mdiRect, ...patch } } : d))
                );
              }}
              onCursorMove={setCursorInfo}
              onSampleColor={(hex, target) => {
                setMaterials((m) => ({
                  ...m,
                  [target]: { ...m[target], type: 'color', color: hex },
                }));
                flashStatus(`Sampled ${target}: ${hex.toUpperCase()}`);
                if (dropperReturnToolRef.current) {
                  const prevTool = dropperReturnToolRef.current;
                  dropperReturnToolRef.current = null;
                  setActiveTool(prevTool);
                }
              }}
              onCommitCanvasEdit={(label) => commitDocMutation(label)}
              onUpdateDocLive={updateDocLive}
              onUpdateToolSettings={(patch) => setToolSettings((s) => ({ ...s, ...patch }))}
              onRequestTextInput={(x, y) => setModal({ type: 'text-input', payload: { x, y } })}
              onDropFiles={openFilesFromList}
              onNewDoc={menuHandlers.onNew}
              onOpenFile={menuHandlers.onOpen}
              onOpenRecentPath={handleOpenRecentPath}
              recentFiles={recentFiles}
              onOpenSample={menuHandlers.onOpenSampleLandscape}
              onOpenSwarmGenerate={() => menuHandlers.onOpenSwarmStudioMode('generate')}
              swarmConnected={swarmAvailableModels.length > 0}
              warpCommand={warpCommand}
              onWarpSessionChange={setHasActiveWarp}
              objectOverlayEnabled={objectOverlayEnabled}
              objectTagsAlwaysOn={objectTagsAlwaysOn}
              onClickDetectedObject={(docId, seg, additive, subtract) =>
                applyDetectedObjectToMask(docId, seg, additive, subtract)
              }
            />

            {rightToolbars.map((t) => renderToolbarModule(t))}
          </div>
        </div>

        {/* Right Docked Palettes Column */}
        {showRightDock && (
          <div
            ref={rightDockRef}
            className={`psp-dock-column dock-right ${dragInfo?.targetZone === 'right' ? 'psp-dock-drop-highlight' : ''}`}
          >
            {renderDockList(rightDockedPalettes, 'right')}
          </div>
        )}
      </div>

      {/* Bottom Docked Toolbars */}
      {toolbarDragInfo?.targetZone === 'bottom' && <div className="psp-drop-slot-bar" style={{ margin: 0 }} />}
      {bottomToolbars.map((t) => renderToolbarModule(t))}

      {/* Floating Undocked Toolbars */}
      {floatingToolbars.map((t) => renderToolbarModule(t))}

      {/* Live Drag Ghost Preview while dragging a docked toolbar */}
      {toolbarDragInfo && toolbarLayouts[toolbarDragInfo.id].dock !== 'floating' && (
        <div
          className="psp-palette-drag-ghost"
          style={{
            left: Math.max(8, Math.min(window.innerWidth - 260, toolbarDragInfo.clientX - 90)),
            top: Math.max(26, Math.min(window.innerHeight - 40, toolbarDragInfo.clientY - 10)),
            width: 254,
          }}
        >
          <div className="psp-palette-header" style={{ pointerEvents: 'none' }}>
            <span>{toolbarDragInfo.title}</span>
            <span style={{ fontSize: 9.5, opacity: 0.92 }}>
              {toolbarDragInfo.targetZone === 'floating'
                ? 'Release to Float'
                : toolbarDragInfo.targetZone === 'canvas-top'
                  ? 'Dock Above Canvas'
                  : `Dock ${toolbarDragInfo.targetZone.charAt(0).toUpperCase() + toolbarDragInfo.targetZone.slice(1)}`}
            </span>
          </div>
        </div>
      )}

      {/* Floating Undocked Palettes */}
      {floatingPalettes.map((layout) => renderPaletteModule(layout))}

      {/* Live Drag Ghost Preview while dragging a docked palette */}
      {dragInfo && paletteLayouts[dragInfo.id].dock !== 'floating' && (
        <div
          className="psp-palette-drag-ghost"
          style={{
            left: Math.max(8, Math.min(window.innerWidth - 248, dragInfo.clientX - 110)),
            top: Math.max(30, Math.min(window.innerHeight - 44, dragInfo.clientY - 10)),
          }}
        >
          <div className="psp-palette-header" style={{ pointerEvents: 'none' }}>
            <span>{dragInfo.title}</span>
            <span style={{ fontSize: 9.5, opacity: 0.9 }}>
              {dragInfo.targetZone === 'floating'
                ? 'Release to Float'
                : `Dock ${dragInfo.targetZone === 'left' ? 'Left' : 'Right'}`}
            </span>
          </div>
        </div>
      )}

      {/* Classic Sunken Status Bar */}
      {bars.statusBar && (
        <StatusBar
          activeDoc={activeDoc}
          activeTool={activeTool}
          cursorInfo={cursorInfo}
          statusMessage={statusMessage}
        />
      )}

      {/* =================================================================
          MODALS
         ================================================================= */}
      {modal.type === 'new-doc' && (
        <NewImageModal
          onCreate={(name, w, h, bg, dpi) => {
            addDocument(createBlankDocument(name, w, h, bg, dpi, documents.length));
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'resize' && activeDoc && (
        <ResizeModal
          doc={activeDoc}
          onApply={(nw, nh, pixelated) => {
            commitDocMutation(`Resize (${nw}×${nh})`, (doc) => {
              const sx = nw / doc.width;
              const sy = nh / doc.height;
              doc.layers = doc.layers.map((l) => {
                const nc = createCanvas(nw, nh);
                const ctx = nc.getContext('2d')!;
                ctx.imageSmoothingEnabled = !pixelated;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(l.canvas, l.x * sx, l.y * sy, l.canvas.width * sx, l.canvas.height * sy);
                let nm: HTMLCanvasElement | null = null;
                if (l.mask) {
                  nm = createCanvas(nw, nh);
                  nm.getContext('2d')!.drawImage(l.mask, 0, 0, nw, nh);
                }
                return { ...l, x: 0, y: 0, canvas: nc, mask: nm };
              });
              doc.width = nw;
              doc.height = nh;
              doc.selection = null;
              doc.aiMask = null;
            });
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'canvas-size' && activeDoc && (
        <CanvasSizeModal
          doc={activeDoc}
          onApply={(nw, nh, ax, ay) => {
            commitDocMutation(`Canvas Size (${nw}×${nh})`, (doc) => {
              const dx = Math.round(((nw - doc.width) * ax) / 2);
              const dy = Math.round(((nh - doc.height) * ay) / 2);
              doc.layers = doc.layers.map((l) => {
                const nc = createCanvas(nw, nh);
                nc.getContext('2d')!.drawImage(l.canvas, l.x + dx, l.y + dy);
                let nm: HTMLCanvasElement | null = null;
                if (l.mask) {
                  nm = createCanvas(nw, nh, '#000000');
                  nm.getContext('2d')!.drawImage(l.mask, dx, dy);
                }
                return { ...l, x: 0, y: 0, canvas: nc, mask: nm };
              });
              doc.width = nw;
              doc.height = nh;
              doc.selection = null;
              doc.aiMask = null;
            });
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'rotate' && activeDoc && (
        <FreeRotateModal
          onApply={(deg) => {
            rotateWholeDocument(deg);
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'export' && activeDoc && (
        <ExportModal
          doc={activeDoc}
          onExport={handleExport}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'filter' && activeDoc && activeLayer && (
        <FilterPreviewModal
          filterId={String(modal.payload?.filterId || 'brightness-contrast')}
          sourceCanvas={activeLayer.canvas}
          onApply={(filter: FilterDefinition, params) => {
            applyPixelOpToActiveLayer(filter.name, (img) => filter.apply(img, params));
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'levels' && activeDoc && activeLayer && (
        <LevelsModal
          sourceCanvas={activeLayer.canvas}
          onApply={(opts) => {
            applyPixelOpToActiveLayer('Levels Adjustment', (img) => applyLevelsAdjustment(img, opts));
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'curves' && activeDoc && activeLayer && (
        <CurvesModal
          sourceCanvas={activeLayer.canvas}
          onApply={(luts) => {
            applyPixelOpToActiveLayer('Tone Curves', (img) => applyCurvesAdjustment(img, luts));
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'convolution' && activeDoc && activeLayer && (
        <ConvolutionModal
          sourceCanvas={activeLayer.canvas}
          onApply={(matrix, divisor, bias) => {
            applyPixelOpToActiveLayer('User Defined Filter', (img) =>
              applyConvolutionMatrix(img, matrix, 3, divisor, bias, true)
            );
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'ai-provider-settings' && (
        <AiProviderSettingsModal
          providerId={(modal.payload?.providerId as AiProviderId) || aiProvider}
          onSave={({ providerId }) => {
            setModal({ type: 'none' });
            flashStatus(`${getAiProviderConfig(providerId).shortLabel} settings saved`);
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'swarm-settings' && (
        <SwarmSettingsModal
          swarmUrl={swarmUrl}
          swarmToken={swarmToken}
          swarmModel={swarmModel}
          initialModels={swarmAvailableModels}
          initialLoras={swarmAvailableLoras}
          initialExcludedModels={swarmExcludedModels}
          initialExcludedLoraFolders={swarmExcludedLoraFolders}
          initialExtraFolders={swarmExtraFolders}
          onSave={(saved) => {
            setSwarmUrl(saved.swarmUrl);
            setSwarmToken(saved.swarmToken);
            if (saved.swarmModel) setSwarmModel(saved.swarmModel);
            if (saved.swarmModels) setSwarmAvailableModels(saved.swarmModels);
            if (saved.swarmLoras) setSwarmAvailableLoras(saved.swarmLoras);
            if (saved.swarmVersion) setSwarmVersion(saved.swarmVersion);
            setSwarmExcludedModels(saved.excludedModels);
            setSwarmExcludedLoraFolders(saved.excludedLoraFolders);
            setSwarmExtraFolders(saved.extraFolders);

            localStorage.setItem('hivebrush_swarm_url', saved.swarmUrl);
            localStorage.setItem('hivebrush_swarm_token', saved.swarmToken);
            if (saved.swarmModel) localStorage.setItem('hivebrush_swarm_model', saved.swarmModel);
            localStorage.setItem(
              'hivebrush_swarm_visibility_v1',
              JSON.stringify({
                excludedModels: saved.excludedModels,
                excludedLoraFolders: saved.excludedLoraFolders,
                extraFolders: saved.extraFolders,
              })
            );

            window.hivebrushAPI
              ?.saveSettings({
                swarmUrl: saved.swarmUrl,
                swarmToken: saved.swarmToken,
                swarmModel: saved.swarmModel || swarmModel,
                swarmExcludedModels: saved.excludedModels,
                swarmExcludedLoraFolders: saved.excludedLoraFolders,
                swarmExtraFolders: saved.extraFolders,
              })
              .catch(() => {});
            setModal({ type: 'none' });
            flashStatus('SwarmUI settings saved');
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'text-input' && activeDoc && (
        <TextEntryModal
          settings={toolSettings}
          onApply={(text) => {
            const x = Number(modal.payload?.x ?? 40);
            const y = Number(modal.payload?.y ?? 40);
            commitDocMutation('Add Text Layer', (doc) => {
              const l = createLayer(doc.width, doc.height, `Text: ${text.slice(0, 14)}`, undefined, 'text');
              l.textMeta = {
                text,
                x,
                y,
                font: toolSettings.textFont,
                size: toolSettings.textSize,
                bold: toolSettings.textBold,
                italic: toolSettings.textItalic,
                underline: toolSettings.textUnderline,
                align: toolSettings.textAlign,
                fillColor: materials.background.type === 'none' ? 'transparent' : materials.background.color,
                strokeColor: materials.foreground.type === 'none' ? 'transparent' : materials.foreground.color,
                strokeWidth: toolSettings.textStrokeWidth,
              };
              renderTextMetaToCanvas(l.canvas, l.textMeta);
              doc.layers.push(l);
              doc.activeLayerId = l.id;
            });
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {modal.type === 'selection-modify' && activeDoc?.selection && (
        <SelectionModifyModal
          op={(modal.payload?.op as 'expand' | 'contract' | 'feather' | 'border') || 'feather'}
          onApply={(amount) => {
            const op = (modal.payload?.op as 'expand' | 'contract' | 'feather' | 'border') || 'feather';
            updateDocLive(activeDoc.id, (d) => {
              if (d.selection) d.selection = modifySelectionMask(d.selection, op, amount);
            });
            flashStatus(`Selection ${op} (${amount}px)`);
            setModal({ type: 'none' });
          }}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {(modal.type === 'image-info' || modal.type === 'shortcuts' || modal.type === 'about') && (
        <InfoDialogModal kind={modal.type} doc={activeDoc} onClose={() => setModal({ type: 'none' })} />
      )}

      {showUnsavedExitModal && (
        <UnsavedExitModal
          dirtyDocNames={dirtyDocuments.length > 0 ? dirtyDocuments.map((d) => d.name) : [activeDoc?.name || 'Untitled']}
          busy={exitSaveBusy}
          onSaveAndExit={handleSaveAllAndExit}
          onExitWithoutSaving={handleDiscardAndExit}
          onCancel={() => {
            if (!exitSaveBusy) setShowUnsavedExitModal(false);
          }}
        />
      )}
    </div>
    </SwarmStudioProvider>
  );
};

// Keep genId reference clean if needed by strict checks
void genId;
export default App;
