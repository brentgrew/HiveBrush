import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  EditorDocument,
  SwarmAssetInfo,
  SwarmGenerateSize,
  SwarmLoraEntry,
  SwarmMode,
  ToolId,
} from '../types/editor';
import { compositeDocument } from '../engine/canvasEngine';
import { listSwarmAssets, runSwarmInpaint, SwarmInpaintOutput } from '../services/swarmService';

export interface SwarmHistoryEntry {
  id: string;
  timestamp: number;
  mode: SwarmMode;
  prompt: string;
  model: string;
  width: number;
  height: number;
  dataUrl: string;
  filePath?: string;
  savedImagePath?: string;
}

export interface SwarmProgressState {
  percent: number;
  statusText: string;
  previewDataUrl?: string;
}

export interface SwarmStudioContextValue {
  // From App
  doc: EditorDocument | null;
  activeTool: ToolId;
  swarmUrl: string;
  swarmToken: string;
  swarmMode: SwarmMode;
  swarmCreativity: number;
  swarmModel: string;
  swarmLoras: SwarmLoraEntry[];
  swarmAvailableModels: SwarmAssetInfo[];
  swarmAvailableLoras: SwarmAssetInfo[];
  swarmVersion: string;
  onSwarmModeChange: (m: SwarmMode) => void;
  onSwarmCreativityChange: (creativity: number) => void;
  onSwarmModelChange: (m: string) => void;
  onSwarmLorasChange: (loras: SwarmLoraEntry[]) => void;
  onSelectInpaintMaskBrush: () => void;
  onSelectionToInpaintMask: () => void;
  onClearInpaintMask: () => void;

  // Shared Prompt & Generation Settings
  prompt: string;
  setPrompt: React.Dispatch<React.SetStateAction<string>>;
  negativePrompt: string;
  setNegativePrompt: React.Dispatch<React.SetStateAction<string>>;
  generateSize: SwarmGenerateSize;
  setGenerateSize: React.Dispatch<React.SetStateAction<SwarmGenerateSize>>;
  featherPx: number;
  setFeatherPx: React.Dispatch<React.SetStateAction<number>>;
  asNewLayer: boolean;
  setAsNewLayer: React.Dispatch<React.SetStateAction<boolean>>;
  autoApplyInpaint: boolean;
  setAutoApplyInpaint: (v: boolean) => void;
  initResetToNorm: number;
  setInitResetToNorm: React.Dispatch<React.SetStateAction<number>>;
  initNoise: number;
  setInitNoise: React.Dispatch<React.SetStateAction<number>>;
  swarmSteps: number;
  setSwarmSteps: React.Dispatch<React.SetStateAction<number>>;
  swarmCfg: number;
  setSwarmCfg: React.Dispatch<React.SetStateAction<number>>;
  swarmSeed: number;
  setSwarmSeed: React.Dispatch<React.SetStateAction<number>>;
  swarmSampler: string;
  setSwarmSampler: (v: string) => void;
  swarmScheduler: string;
  setSwarmScheduler: (v: string) => void;
  swarmOnlyMasked: boolean;
  setSwarmOnlyMasked: React.Dispatch<React.SetStateAction<boolean>>;
  swarmMaskShrinkGrow: number;
  setSwarmMaskShrinkGrow: React.Dispatch<React.SetStateAction<number>>;
  swarmMaskBlur: number;
  setSwarmMaskBlur: React.Dispatch<React.SetStateAction<number>>;
  swarmMaskGrow: number;
  setSwarmMaskGrow: React.Dispatch<React.SetStateAction<number>>;

  // Asset refresh & run state
  swarmRefreshing: boolean;
  handleRefreshSwarmAssets: () => Promise<void>;
  isRunning: boolean;
  genProgress: SwarmProgressState | null;
  errorMsg: string | null;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  pendingSwarm: { output: SwarmInpaintOutput; mode: SwarmMode } | null;
  setPendingSwarm: React.Dispatch<React.SetStateAction<{ output: SwarmInpaintOutput; mode: SwarmMode } | null>>;
  hasMask: boolean;
  hasSelection: boolean;
  canRun: boolean;
  handleRunSwarm: () => Promise<void>;
  handleOpenPendingAsNewDoc: () => void;
  handleCommitPendingToCanvas: () => void;

  // Generation Thumbnail History (Output Folder) & Current Session Batch
  generationHistory: SwarmHistoryEntry[];
  sessionBatch: SwarmHistoryEntry[];
  historyLoading: boolean;
  refreshOutputHistory: () => Promise<void>;
  openHistoryEntryInWorkspace: (entry: SwarmHistoryEntry) => void;
  removeHistoryEntry: (id: string) => void;
  clearGenerationHistory: () => void;
  removeBatchEntry: (id: string) => void;
  clearSessionBatch: () => void;
}

const SwarmStudioContext = createContext<SwarmStudioContextValue | null>(null);

export function useSwarmStudio(): SwarmStudioContextValue {
  const ctx = useContext(SwarmStudioContext);
  if (!ctx) throw new Error('useSwarmStudio must be used inside SwarmStudioProvider');
  return ctx;
}

interface SwarmStudioProviderProps {
  doc: EditorDocument | null;
  activeTool: ToolId;
  swarmUrl: string;
  swarmToken: string;
  swarmMode: SwarmMode;
  swarmCreativity: number;
  swarmModel: string;
  swarmLoras: SwarmLoraEntry[];
  swarmAvailableModels: SwarmAssetInfo[];
  swarmAvailableLoras: SwarmAssetInfo[];
  swarmVersion: string;
  onSwarmModeChange: (m: SwarmMode) => void;
  onSwarmCreativityChange: (creativity: number) => void;
  onSwarmModelChange: (m: string) => void;
  onSwarmLorasChange: (loras: SwarmLoraEntry[]) => void;
  onSwarmAssetsLoaded: (models: SwarmAssetInfo[], loras: SwarmAssetInfo[], version: string) => void;
  onSelectInpaintMaskBrush: () => void;
  onSelectionToInpaintMask: () => void;
  onClearInpaintMask: () => void;
  onOpenGeneratedAsNewDoc: (canvas: HTMLCanvasElement, promptLabel: string, width: number, height: number) => void;
  onOpenDataUrlAsNewDoc: (dataUrl: string, name: string) => void;
  onOpenFilePathAsNewDoc: (filePath: string) => void;
  onCommitResult: (result: { canvas: HTMLCanvasElement; asNewLayer: boolean; promptLabel: string }) => void;
  children: React.ReactNode;
}

export const SwarmStudioProvider: React.FC<SwarmStudioProviderProps> = ({
  doc,
  activeTool,
  swarmUrl,
  swarmToken,
  swarmMode,
  swarmCreativity,
  swarmModel,
  swarmLoras,
  swarmAvailableModels,
  swarmAvailableLoras,
  swarmVersion,
  onSwarmModeChange,
  onSwarmCreativityChange,
  onSwarmModelChange,
  onSwarmLorasChange,
  onSwarmAssetsLoaded,
  onSelectInpaintMaskBrush,
  onSelectionToInpaintMask,
  onClearInpaintMask,
  onOpenGeneratedAsNewDoc,
  onOpenDataUrlAsNewDoc,
  onOpenFilePathAsNewDoc,
  onCommitResult,
  children,
}) => {
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('blurry, low quality, artifacts, distorted, watermark');
  const [generateSize, setGenerateSize] = useState<SwarmGenerateSize>(1024);
  const [featherPx, setFeatherPx] = useState(8);
  const [asNewLayer, setAsNewLayer] = useState(true);
  const [autoApplyInpaint, setAutoApplyInpaintState] = useState<boolean>(() => {
    const saved = localStorage.getItem('hivebrush_swarm_auto_apply');
    return saved === null ? false : saved === 'true';
  });
  const setAutoApplyInpaint = useCallback((v: boolean) => {
    setAutoApplyInpaintState(v);
    localStorage.setItem('hivebrush_swarm_auto_apply', String(v));
  }, []);

  const [initResetToNorm, setInitResetToNorm] = useState(0);
  const [initNoise, setInitNoise] = useState(0);
  const [swarmSteps, setSwarmSteps] = useState(50);
  const [swarmCfg, setSwarmCfg] = useState(7);
  const [swarmSeed, setSwarmSeed] = useState(-1);
  const [swarmSampler, setSwarmSamplerState] = useState<string>(
    () => localStorage.getItem('hivebrush_swarm_sampler') || ''
  );
  const setSwarmSampler = useCallback((v: string) => {
    setSwarmSamplerState(v);
    localStorage.setItem('hivebrush_swarm_sampler', v);
  }, []);

  const [swarmScheduler, setSwarmSchedulerState] = useState<string>(
    () => localStorage.getItem('hivebrush_swarm_scheduler') || ''
  );
  const setSwarmScheduler = useCallback((v: string) => {
    setSwarmSchedulerState(v);
    localStorage.setItem('hivebrush_swarm_scheduler', v);
  }, []);

  const [swarmOnlyMasked, setSwarmOnlyMasked] = useState(true);
  const [swarmMaskShrinkGrow, setSwarmMaskShrinkGrow] = useState(30);
  const [swarmMaskBlur, setSwarmMaskBlur] = useState(4);
  const [swarmMaskGrow, setSwarmMaskGrow] = useState(0);

  const [swarmRefreshing, setSwarmRefreshing] = useState(false);
  const [swarmAttemptedLoad, setSwarmAttemptedLoad] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [genProgress, setGenProgress] = useState<SwarmProgressState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingSwarm, setPendingSwarm] = useState<{ output: SwarmInpaintOutput; mode: SwarmMode } | null>(null);
  const [generationHistory, setGenerationHistory] = useState<SwarmHistoryEntry[]>([]);
  const [sessionBatch, setSessionBatch] = useState<SwarmHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const refreshOutputHistory = useCallback(async () => {
    if (!window.hivebrushAPI?.swarmListOutputHistory) return;
    setHistoryLoading(true);
    try {
      const res = await window.hivebrushAPI.swarmListOutputHistory(150);
      if (res?.ok && Array.isArray(res.items)) {
        const diskEntries: SwarmHistoryEntry[] = res.items.map((it) => ({
          id: `disk_${it.filePath}`,
          timestamp: it.mtimeMs,
          mode: 'generate',
          prompt: it.name.replace(/\.[^.]+$/, ''),
          model: '',
          width: 64,
          height: 64,
          dataUrl: it.thumbDataUrl,
          filePath: it.filePath,
        }));
        setGenerationHistory(diskEntries);
      }
    } catch {
      // ignore
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshOutputHistory();
  }, [refreshOutputHistory]);

  const hasMask = Boolean(doc?.aiMask && doc.aiMask.some((v) => v > 0));
  const hasSelection = Boolean(doc?.selection);

  useEffect(() => {
    if (!window.hivebrushAPI?.onSwarmProgress) return;
    const unsub = window.hivebrushAPI.onSwarmProgress((prog) => {
      const incoming = Math.max(0, Math.min(100, Math.round((prog.overallPercent || 0) * 100)));
      setGenProgress((prev) => {
        const monotonicPct = Math.max(prev?.percent ?? 0, incoming);
        return {
          percent: monotonicPct,
          statusText: 'Generating...',
          previewDataUrl: prog.previewDataUrl || prev?.previewDataUrl,
        };
      });
    });
    return unsub;
  }, []);

  const handleRefreshSwarmAssets = useCallback(async () => {
    setSwarmRefreshing(true);
    setErrorMsg(null);
    const res = await listSwarmAssets(swarmUrl, swarmToken);
    setSwarmRefreshing(false);
    setSwarmAttemptedLoad(true);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not connect to SwarmUI.');
      return;
    }
    const models = res.models || [];
    const loras = res.loras || [];
    onSwarmAssetsLoaded(models, loras, res.version || '');
    if (!swarmModel && models.length > 0) {
      const loaded = models.find((m) => m.loaded);
      onSwarmModelChange(loaded ? loaded.name : models[0].name);
    }
  }, [swarmUrl, swarmToken, swarmModel, onSwarmAssetsLoaded, onSwarmModelChange]);

  useEffect(() => {
    if (!swarmAttemptedLoad && swarmAvailableModels.length === 0) {
      void handleRefreshSwarmAssets();
    }
  }, []);

  const handleRunSwarm = useCallback(async () => {
    const modeAtRun = swarmMode;
    setErrorMsg(null);
    if (!swarmModel.trim()) {
      setErrorMsg('Select a SwarmUI model first (click Refresh to load models from SwarmUI).');
      return;
    }
    if (modeAtRun === 'generate') {
      if (!prompt.trim()) {
        setErrorMsg('Enter a prompt describing the new image you want SwarmUI to generate.');
        return;
      }
    } else {
      if (!doc) {
        setErrorMsg('Open or create an image first, or switch to the Generation tab to create a new image.');
        return;
      }
      if (!hasMask && !hasSelection) {
        setErrorMsg('Paint an Inpaint Mask (I) or create a Selection before running Inpaint.');
        return;
      }
    }

    setIsRunning(true);
    setGenProgress({ percent: 0, statusText: 'Generating...' });
    try {
      const composite = modeAtRun === 'generate' || !doc ? null : compositeDocument(doc);
      const activeMask =
        modeAtRun === 'inpaint' && doc ? (hasMask ? doc.aiMask : doc.selection?.mask || null) : null;

      const result = await runSwarmInpaint({
        serverUrl: swarmUrl,
        token: swarmToken,
        mode: modeAtRun,
        model: swarmModel,
        loras: swarmLoras,
        prompt,
        negativePrompt,
        compositeCanvas: composite,
        mask: activeMask,
        generateWidth: generateSize,
        generateHeight: generateSize,
        creativity: swarmCreativity,
        initImageResetToNorm: initResetToNorm,
        initImageNoise: initNoise,
        steps: swarmSteps,
        cfgScale: swarmCfg,
        seed: swarmSeed,
        sampler: swarmSampler,
        scheduler: swarmScheduler,
        inpaintOnlyMasked: swarmOnlyMasked,
        maskShrinkGrow: swarmMaskShrinkGrow,
        maskBlur: swarmMaskBlur,
        maskGrow: swarmMaskGrow,
        useInpaintingEncode: false,
        clientFeatherPx: featherPx,
        clientExpandPx: 0,
      });

      if (!result.ok) {
        setErrorMsg(result.error || 'SwarmUI generation failed.');
        setPendingSwarm(null);
      } else {
        // Log every completed generation into the SwarmUI Generation History thumbnail log!
        const histCanvas = result.fullResultCanvas || result.blendedLayerCanvas;
        const histDataUrl =
          result.rawImageDataUrl || (histCanvas ? histCanvas.toDataURL('image/png') : undefined);
        if (histDataUrl) {
          const entry: SwarmHistoryEntry = {
            id: `sgh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: Date.now(),
            mode: modeAtRun,
            prompt: prompt.trim() || (modeAtRun === 'inpaint' ? 'Inpaint' : 'Generation'),
            model: swarmModel,
            width: histCanvas?.width || generateSize,
            height: histCanvas?.height || generateSize,
            dataUrl: histDataUrl,
            savedImagePath: result.savedImagePath,
          };
          setSessionBatch((prev) => [entry, ...prev].slice(0, 150));
          setGenerationHistory((prev) => [entry, ...prev].slice(0, 150));
          void refreshOutputHistory();
        }

        if (modeAtRun === 'inpaint' && autoApplyInpaint) {
          const outCanvas = result.blendedLayerCanvas || result.fullResultCanvas;
          if (outCanvas) {
            onCommitResult({
              canvas: outCanvas,
              asNewLayer,
              promptLabel: prompt.trim() || 'Inpaint',
            });
            setPendingSwarm(null);
          } else {
            setPendingSwarm({ output: result, mode: modeAtRun });
          }
        } else {
          setPendingSwarm({ output: result, mode: modeAtRun });
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
      setGenProgress(null);
    }
  }, [
    swarmMode,
    swarmModel,
    prompt,
    negativePrompt,
    doc,
    hasMask,
    hasSelection,
    swarmUrl,
    swarmToken,
    swarmLoras,
    generateSize,
    swarmCreativity,
    initResetToNorm,
    initNoise,
    swarmSteps,
    swarmCfg,
    swarmSeed,
    swarmSampler,
    swarmScheduler,
    swarmOnlyMasked,
    swarmMaskShrinkGrow,
    swarmMaskBlur,
    swarmMaskGrow,
    featherPx,
    autoApplyInpaint,
    asNewLayer,
    onCommitResult,
  ]);

  const handleOpenPendingAsNewDoc = useCallback(() => {
    if (!pendingSwarm) return;
    const canvas = pendingSwarm.output.fullResultCanvas || pendingSwarm.output.blendedLayerCanvas;
    if (!canvas) return;
    onOpenGeneratedAsNewDoc(canvas, prompt.trim() || 'SwarmUI', canvas.width, canvas.height);
    setPendingSwarm(null);
  }, [pendingSwarm, prompt, onOpenGeneratedAsNewDoc]);

  const handleCommitPendingToCanvas = useCallback(() => {
    if (!pendingSwarm) return;
    const canvas = pendingSwarm.output.blendedLayerCanvas || pendingSwarm.output.fullResultCanvas;
    if (!canvas) return;
    onCommitResult({
      canvas,
      asNewLayer: pendingSwarm.mode === 'generate' ? true : asNewLayer,
      promptLabel: prompt.trim() || pendingSwarm.mode,
    });
    setPendingSwarm(null);
  }, [pendingSwarm, asNewLayer, prompt, onCommitResult]);

  const openHistoryEntryInWorkspace = useCallback(
    (entry: SwarmHistoryEntry) => {
      if (entry.filePath) {
        onOpenFilePathAsNewDoc(entry.filePath);
        return;
      }
      const safeSlug = entry.prompt
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 28);
      const docName = `${safeSlug || 'SwarmUI'}_${entry.width}x${entry.height}.png`;
      onOpenDataUrlAsNewDoc(entry.dataUrl, docName);
    },
    [onOpenDataUrlAsNewDoc, onOpenFilePathAsNewDoc]
  );

  const removeHistoryEntry = useCallback((id: string) => {
    setGenerationHistory((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearGenerationHistory = useCallback(() => {
    setGenerationHistory([]);
  }, []);

  const removeBatchEntry = useCallback((id: string) => {
    setSessionBatch((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearSessionBatch = useCallback(() => {
    setSessionBatch([]);
  }, []);

  const canRun = !isRunning && (swarmMode === 'generate' || Boolean(doc));

  return (
    <SwarmStudioContext.Provider
      value={{
        doc,
        activeTool,
        swarmUrl,
        swarmToken,
        swarmMode,
        swarmCreativity,
        swarmModel,
        swarmLoras,
        swarmAvailableModels,
        swarmAvailableLoras,
        swarmVersion,
        onSwarmModeChange,
        onSwarmCreativityChange,
        onSwarmModelChange,
        onSwarmLorasChange,
        onSelectInpaintMaskBrush,
        onSelectionToInpaintMask,
        onClearInpaintMask,
        prompt,
        setPrompt,
        negativePrompt,
        setNegativePrompt,
        generateSize,
        setGenerateSize,
        featherPx,
        setFeatherPx,
        asNewLayer,
        setAsNewLayer,
        autoApplyInpaint,
        setAutoApplyInpaint,
        initResetToNorm,
        setInitResetToNorm,
        initNoise,
        setInitNoise,
        swarmSteps,
        setSwarmSteps,
        swarmCfg,
        setSwarmCfg,
        swarmSeed,
        setSwarmSeed,
        swarmSampler,
        setSwarmSampler,
        swarmScheduler,
        setSwarmScheduler,
        swarmOnlyMasked,
        setSwarmOnlyMasked,
        swarmMaskShrinkGrow,
        setSwarmMaskShrinkGrow,
        swarmMaskBlur,
        setSwarmMaskBlur,
        swarmMaskGrow,
        setSwarmMaskGrow,
        swarmRefreshing,
        handleRefreshSwarmAssets,
        isRunning,
        genProgress,
        errorMsg,
        setErrorMsg,
        pendingSwarm,
        setPendingSwarm,
        hasMask,
        hasSelection,
        canRun,
        handleRunSwarm,
        handleOpenPendingAsNewDoc,
        handleCommitPendingToCanvas,
        generationHistory,
        sessionBatch,
        historyLoading,
        refreshOutputHistory,
        openHistoryEntryInWorkspace,
        removeHistoryEntry,
        clearGenerationHistory,
        removeBatchEntry,
        clearSessionBatch,
      }}
    >
      {children}
    </SwarmStudioContext.Provider>
  );
};
