import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eraser,
  FilePlus2,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  DetectedObjectSegment,
  EditorDocument,
  SWARM_GENERATE_SIZES,
  SWARM_SAMPLERS,
  SWARM_SCHEDULERS,
  SwarmAssetInfo,
  SwarmGenerateSize,
  SwarmLoraEntry,
  SwarmMode,
  ToolId,
} from '../../types/editor';
import { compositeDocument } from '../../engine/canvasEngine';
import { listSwarmAssets, runSwarmInpaint, SwarmInpaintOutput } from '../../services/swarmService';
import { NumericInput } from '../NumericInput';

interface SwarmStudioPaletteProps {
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
  objectOverlayEnabled: boolean;
  objectTagsAlwaysOn: boolean;
  objectDetectBusy: boolean;
  objectDetectStatus: string | null;
  onToggleObjectOverlay: (enabled: boolean) => void;
  onToggleObjectTagsAlwaysOn: (alwaysOn: boolean) => void;
  onDetectObjects: () => void;
  onClearDetectedObjects: () => void;
  onApplyObjectSegmentToMask: (seg: DetectedObjectSegment, additive: boolean) => void;
  onOpenGeneratedAsNewDoc: (canvas: HTMLCanvasElement, promptLabel: string, width: number, height: number) => void;
  onCommitResult: (result: {
    canvas: HTMLCanvasElement;
    asNewLayer: boolean;
    promptLabel: string;
  }) => void;
}

const MODE_TOOLTIPS: Record<SwarmMode, string> = {
  generate: 'Generate a brand-new image from scratch using text prompt, selected model, LoRAs, and chosen resolution',
  inpaint: 'Regenerate ONLY the white-masked area of your open image while keeping the rest untouched',
};

export const SwarmStudioPalette: React.FC<SwarmStudioPaletteProps> = ({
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
  onCommitResult,
}) => {
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('blurry, low quality, artifacts, distorted, watermark');
  const [generateSize, setGenerateSize] = useState<SwarmGenerateSize>(1024);
  const [featherPx, setFeatherPx] = useState(8);
  const [asNewLayer, setAsNewLayer] = useState(true);
  const [autoApplyInpaint, setAutoApplyInpaint] = useState<boolean>(() => {
    const saved = localStorage.getItem('hivebrush_swarm_auto_apply');
    return saved === null ? false : saved === 'true';
  });

  // SwarmUI Init Image & Sampling parameters
  const [initResetToNorm, setInitResetToNorm] = useState(0);
  const [initNoise, setInitNoise] = useState(0);
  const [swarmSteps, setSwarmSteps] = useState(50);
  const [swarmCfg, setSwarmCfg] = useState(7);
  const [swarmSeed, setSwarmSeed] = useState(-1);
  const [swarmSampler, setSwarmSampler] = useState<string>(
    () => localStorage.getItem('hivebrush_swarm_sampler') || ''
  );
  const [swarmScheduler, setSwarmScheduler] = useState<string>(
    () => localStorage.getItem('hivebrush_swarm_scheduler') || ''
  );
  const [swarmOnlyMasked, setSwarmOnlyMasked] = useState(true);
  const [swarmMaskShrinkGrow, setSwarmMaskShrinkGrow] = useState(30); // Matches SwarmUI setup (30)
  const [swarmMaskBlur, setSwarmMaskBlur] = useState(4);
  const [swarmMaskGrow, setSwarmMaskGrow] = useState(0);

  const [modelFilter, setModelFilter] = useState('');
  const [loraFilter, setLoraFilter] = useState('');
  const [selectedLoraToAdd, setSelectedLoraToAdd] = useState('');
  const [swarmRefreshing, setSwarmRefreshing] = useState(false);
  const [swarmAttemptedLoad, setSwarmAttemptedLoad] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [genProgress, setGenProgress] = useState<{
    percent: number;
    statusText: string;
    previewDataUrl?: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingSwarm, setPendingSwarm] = useState<{ output: SwarmInpaintOutput; mode: SwarmMode } | null>(null);

  const hasMask = Boolean(doc?.aiMask && doc.aiMask.some((v) => v > 0));
  const hasSelection = Boolean(doc?.selection);

  // Subscribe to real-time SwarmUI WebSocket overall process progress streamed from Electron main process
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

  const handleRefreshSwarmAssets = async () => {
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
    if (!selectedLoraToAdd && loras.length > 0) {
      setSelectedLoraToAdd(loras[0].name);
    }
  };

  useEffect(() => {
    if (!swarmAttemptedLoad && swarmAvailableModels.length === 0) {
      handleRefreshSwarmAssets();
    }
  }, []);

  const filteredSwarmModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return swarmAvailableModels;
    return swarmAvailableModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.compatClass.toLowerCase().includes(q)
    );
  }, [swarmAvailableModels, modelFilter]);

  const filteredSwarmLoras = useMemo(() => {
    const q = loraFilter.trim().toLowerCase();
    if (!q) return swarmAvailableLoras;
    return swarmAvailableLoras.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        l.compatClass.toLowerCase().includes(q)
    );
  }, [swarmAvailableLoras, loraFilter]);

  const handleAddLora = () => {
    const targetName = selectedLoraToAdd || filteredSwarmLoras[0]?.name || '';
    if (!targetName) return;
    if (swarmLoras.some((l) => l.name === targetName)) return;
    const meta = swarmAvailableLoras.find((l) => l.name === targetName);
    onSwarmLorasChange([
      ...swarmLoras,
      {
        name: targetName,
        weight: 1.0,
        enabled: true,
        triggerPhrase: meta?.triggerPhrase || '',
        compatClass: meta?.compatClass || '',
      },
    ]);
  };

  const handleRunSwarm = async () => {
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
        setErrorMsg('Paint a white Inpaint Mask (I) or create a Selection before running Inpaint.');
        return;
      }
    }

    setIsRunning(true);
    setGenProgress({ percent: 0, statusText: 'Generating...' });
    try {
      // compositeDocument renders ONLY doc.layers — never the white overlay mask!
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
      } else if (modeAtRun === 'inpaint' && autoApplyInpaint) {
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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
      setGenProgress(null);
    }
  };

  const handleOpenPendingAsNewDoc = () => {
    if (!pendingSwarm) return;
    const canvas = pendingSwarm.output.fullResultCanvas || pendingSwarm.output.blendedLayerCanvas;
    if (!canvas) return;
    onOpenGeneratedAsNewDoc(canvas, prompt.trim() || 'SwarmUI', canvas.width, canvas.height);
    setPendingSwarm(null);
  };

  const handleCommitPendingToCanvas = () => {
    if (!pendingSwarm) return;
    const canvas = pendingSwarm.output.blendedLayerCanvas || pendingSwarm.output.fullResultCanvas;
    if (!canvas) return;
    onCommitResult({
      canvas,
      asNewLayer: pendingSwarm.mode === 'generate' ? true : asNewLayer,
      promptLabel: prompt.trim() || pendingSwarm.mode,
    });
    setPendingSwarm(null);
  };

  const isGenerate = swarmMode === 'generate';
  const canRun = !isRunning && (isGenerate || Boolean(doc));

  const handlePromptKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canRun) {
        void handleRunSwarm();
      }
    }
  };

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {/* Mode Tabs: Inpaint & Generation */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 3 }}>
        {(
          [
            ['inpaint', 'Inpaint'],
            ['generate', 'Generation'],
          ] as [SwarmMode, string][]
        ).map(([m, lbl]) => (
          <button
            key={m}
            type="button"
            className={`psp-btn ${swarmMode === m ? 'active' : ''}`}
            style={{ padding: '2px 4px', fontSize: 10.5, fontWeight: swarmMode === m ? 700 : 400 }}
            title={MODE_TOOLTIPS[m]}
            onClick={() => {
              onSwarmModeChange(m);
              if (m === 'inpaint') onSelectInpaintMaskBrush();
              setErrorMsg(null);
            }}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Prompt & Negative Prompt AT THE TOP */}
      <div className="psp-sunken" style={{ padding: '5px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div>
          <div
            style={{ fontWeight: 700, fontSize: 10, marginBottom: 2 }}
            title="Positive text prompt guiding what SwarmUI should generate"
          >
            Prompt:
          </div>
          <textarea
            className="psp-input"
            rows={2}
            title="Describe what you want SwarmUI to generate (Press Enter to Generate, Shift+Enter for a new line)"
            placeholder={
              isGenerate
                ? 'Describe the new image to generate...'
                : 'Describe what to generate inside the white mask...'
            }
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handlePromptKeyDown}
            style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }}
          />
        </div>

        <div>
          <span
            style={{ fontSize: 9.5, color: 'var(--text-muted)' }}
            title="Concepts, artifacts, or styles you want SwarmUI to avoid generating"
          >
            Negative Prompt:
          </span>
          <input
            type="text"
            className="psp-input"
            value={negativePrompt}
            onChange={(e) => setNegativePrompt(e.target.value)}
            onKeyDown={handlePromptKeyDown}
            title="Terms to steer SwarmUI away from (Press Enter to Generate)"
            style={{ width: '100%', fontSize: 10 }}
          />
        </div>
      </div>

      {/* Action Button — Directly under Prompt */}
      <button
        type="button"
        className="psp-btn"
        disabled={!canRun}
        onClick={handleRunSwarm}
        title={
          isGenerate
            ? `Generate a brand-new ${generateSize}×${generateSize} image on SwarmUI (auto-saved to SwarmUI Output/local/HiveBrush/YYYY-MM-DD)`
            : 'Generate masked inpaint on your local SwarmUI server (auto-saved to Output/local/HiveBrush/YYYY-MM-DD)'
        }
        style={{
          padding: '5px 8px',
          background: '#7a28cb',
          color: '#ffffff',
          fontWeight: 700,
        }}
      >
        <Sparkles size={12} />
        <span>{isRunning ? 'Generating...' : 'Generate'}</span>
      </button>

      {/* Progress Indicator Box directly underneath the Generate button */}
      <div
        className="psp-sunken"
        style={{
          padding: '4px 6px',
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
        title="Live SwarmUI generation progress indicator"
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 9.5 }}>
          <span style={{ color: isRunning ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: isRunning ? 700 : 400 }}>
            {isRunning ? 'Generating...' : 'Idle — Ready'}
          </span>
          <span style={{ fontWeight: 700, color: isRunning ? '#9d5df0' : 'var(--text-muted)' }}>
            {isRunning ? `${genProgress?.percent ?? 0}%` : '0%'}
          </span>
        </div>
        <div
          className="psp-inset"
          style={{
            height: 11,
            width: '100%',
            background: 'var(--bg-input)',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div
            className={isRunning ? 'psp-rainbow-progress-fill' : undefined}
            style={{
              height: '100%',
              width: `${isRunning ? Math.max(3, genProgress?.percent ?? 0) : 0}%`,
              transition: 'width 180ms ease-out',
            }}
          />
        </div>
      </div>

      {errorMsg && (
        <div
          className="psp-sunken"
          style={{
            padding: '4px 6px',
            background: 'rgba(195, 30, 45, 0.16)',
            color: 'var(--text-main)',
            fontSize: 10,
            lineHeight: 1.35,
          }}
        >
          <strong>Error:</strong> {errorMsg}
        </div>
      )}

      {/* Image Size Selector (Generation Mode — default 1024x1024) */}
      {isGenerate && (
        <div
          className="psp-sunken"
          style={{
            padding: '5px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 10 }}>
            <span
              style={{ fontWeight: 700, whiteSpace: 'nowrap' }}
              title="Output resolution (Width × Height in pixels) for newly generated images"
            >
              Image Size:
            </span>
            <select
              className="psp-select"
              value={generateSize}
              onChange={(e) => setGenerateSize(Number(e.target.value) as SwarmGenerateSize)}
              style={{ flex: 1, minWidth: 0, fontSize: 10.5, fontWeight: 600 }}
              title="Choose generated image dimensions (default 1024×1024)"
            >
              {SWARM_GENERATE_SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  {sz} × {sz} px{sz === 1024 ? ' (Default)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 2 }}>
            {SWARM_GENERATE_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                className={`psp-btn ${generateSize === sz ? 'active' : ''}`}
                style={{ padding: '1px 2px', fontSize: 9.5 }}
                title={`Set output size to ${sz}×${sz} pixels`}
                onClick={() => setGenerateSize(sz)}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mask Box (Inpaint Mode) */}
      {!isGenerate && (
        <div
          className="psp-sunken"
          style={{
            padding: '4px 5px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10 }}>
            <span
              style={{ fontWeight: 700 }}
              title="Indicates whether an inpaint mask or active selection is ready for SwarmUI"
            >
              Mask:{' '}
              {hasMask ? (
                <span style={{ color: '#1f8a4c' }}>Painted</span>
              ) : hasSelection ? (
                <span>Using Selection</span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>None yet</span>
              )}
            </span>
            {activeTool === 'ai-mask' && (
              <span
                style={{ fontSize: 9.5, fontWeight: 700, color: '#7a28cb' }}
                title="Strokes currently paint the overlay mask without altering image pixels"
              >
                ● Mask Brush Active
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 3 }}>
            <button
              type="button"
              className={`psp-btn ${activeTool === 'ai-mask' ? 'active' : ''}`}
              style={{
                flex: 1,
                padding: '2px 4px',
                fontSize: 10,
                fontWeight: activeTool === 'ai-mask' ? 700 : 400,
              }}
              title="Select Inpaint Mask Brush (I) — paints overlay mask without touching image pixels; Right-drag erases mask"
              onClick={onSelectInpaintMaskBrush}
            >
              <Wand2 size={10} /> Mask
            </button>
            <button
              type="button"
              className="psp-btn"
              style={{ padding: '2px 5px', fontSize: 10 }}
              disabled={!hasSelection}
              title="Convert the active marching-ants selection into an Inpaint Mask"
              onClick={onSelectionToInpaintMask}
            >
              From Sel
            </button>
            <button
              type="button"
              className="psp-btn"
              style={{ padding: '2px 5px', fontSize: 10 }}
              disabled={!hasMask}
              onClick={onClearInpaintMask}
              title="Clear the current Inpaint Mask (undoable with Ctrl+Z)"
            >
              <Eraser size={10} />
            </button>
          </div>
        </div>
      )}

      {/* Sampling + Init Image & Mask Options */}
      <div
        className="psp-sunken"
        style={{ padding: '5px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 5, fontSize: 10 }}
      >
        {/* Sampler & Scheduler Dropdowns */}
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
          title="Diffusion Sampler algorithm (Euler, DPM++ 2M, DPM++ 2M SDE, DDIM, UniPC, etc.)"
        >
          <span style={{ fontWeight: 600 }}>Sampler:</span>
          <select
            className="psp-select"
            value={swarmSampler}
            onChange={(e) => {
              setSwarmSampler(e.target.value);
              localStorage.setItem('hivebrush_swarm_sampler', e.target.value);
            }}
            style={{ width: '100%', minWidth: 0, fontSize: 10 }}
          >
            {SWARM_SAMPLERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
          title="Noise Schedule curve paired with Sampler (Normal, Karras, Exponential, DDIM Uniform, Simple, Beta, etc.)"
        >
          <span style={{ fontWeight: 600 }}>Scheduler:</span>
          <select
            className="psp-select"
            value={swarmScheduler}
            onChange={(e) => {
              setSwarmScheduler(e.target.value);
              localStorage.setItem('hivebrush_swarm_scheduler', e.target.value);
            }}
            style={{ width: '100%', minWidth: 0, fontSize: 10 }}
          >
            {SWARM_SCHEDULERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label
          style={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}
          title="Sampling Steps: more steps generally produce finer detail at the cost of slightly longer generation time (typical: 20–30)"
        >
          <span>Steps:</span>
          <NumericInput
            min={1}
            max={120}
            fallback={20}
            value={swarmSteps}
            onChange={setSwarmSteps}
            style={{ width: '100%', minWidth: 0 }}
          />
        </label>

        <label
          style={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}
          title="Classifier-Free Guidance (CFG Scale): how closely SwarmUI follows your prompt (typical: 5–8)"
        >
          <span>CFG:</span>
          <NumericInput
            min={0.5}
            max={25}
            step={0.5}
            allowDecimal
            fallback={7}
            value={swarmCfg}
            onChange={setSwarmCfg}
            style={{ width: '100%', minWidth: 0 }}
          />
        </label>

        <label
          style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}
          title="Random noise seed (-1 picks a fresh random seed every run; set a fixed integer to reproduce results)"
        >
          <span>Seed:</span>
          <NumericInput
            allowNegative
            fallback={-1}
            value={swarmSeed}
            onChange={setSwarmSeed}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 5px', fontSize: 9.5 }}
            title="Reset Seed to -1 (Random Seed on each generation)"
            onClick={() => setSwarmSeed(-1)}
          >
            Rand
          </button>
        </label>

        {!isGenerate && (
          <>
            {/* Creativity (Init Image Creativity) — Placed directly under Seed and above Mask Shrink/Grow! */}
            <div
              style={{
                gridColumn: '1 / -1',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                paddingTop: 3,
                borderTop: '1px solid var(--bevel-mid)',
                minWidth: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span
                  style={{ fontWeight: 700 }}
                  title="SwarmUI Init Image Creativity (Denoising Strength): lower values (0.25–0.45) closely preserve existing pixels; higher values (0.75–1.00) replace the masked region freely"
                >
                  Init Image Creativity:
                </span>
                <span style={{ fontWeight: 700, color: '#9d5df0' }}>
                  {swarmCreativity.toFixed(2)} ({Math.round(swarmCreativity * 100)}%)
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                <input
                  type="range"
                  className="psp-slider"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={swarmCreativity}
                  title={`Adjust Init Image Creativity (${Math.round(swarmCreativity * 100)}%)`}
                  onChange={(e) => onSwarmCreativityChange(Number(e.target.value))}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <NumericInput
                  min={0.05}
                  max={1}
                  step={0.05}
                  allowDecimal
                  fallback={0.45}
                  value={swarmCreativity}
                  title="Exact Init Image Creativity between 0.05 and 1.00"
                  onChange={onSwarmCreativityChange}
                  style={{ width: 46, fontSize: 10, padding: '1px 3px' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 2 }}>
                {(
                  [
                    [0.35, 'Subtle', 'Subtle (0.35): Keeps original colors, lighting, and structure'],
                    [0.45, '0.45', '0.45: Balanced detail refinement while preserving underlying pose/lighting'],
                    [0.75, 'Strong', 'Strong (0.75): Replaces most masked content while matching surrounding scene'],
                    [1.0, 'Full 1.0', 'Full (1.00): 100% creative replacement inside the white mask'],
                  ] as [number, string, string][]
                ).map(([val, label, tip]) => (
                  <button
                    key={label}
                    type="button"
                    className={`psp-btn ${Math.abs(swarmCreativity - val) < 0.015 ? 'active' : ''}`}
                    style={{ padding: '1px 2px', fontSize: 9.5 }}
                    title={tip}
                    onClick={() => onSwarmCreativityChange(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Init Image Reset To Norm & Init Image Noise (matching SwarmUI Init Image panel) */}
            <label
              style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
              title="SwarmUI Init Image Reset To Norm (0 to 1): merges the init image towards the latent norm, boosting creativity past 1.0 (0 = disabled)"
            >
              <span>Reset To Norm: {initResetToNorm.toFixed(2)}</span>
              <input
                type="range"
                className="psp-slider"
                min={0}
                max={1}
                step={0.05}
                value={initResetToNorm}
                onChange={(e) => setInitResetToNorm(Number(e.target.value))}
              />
            </label>
            <label
              style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
              title="SwarmUI Init Image Noise (0 to 1): adds non-latent Gaussian noise on top of the init image to encourage richer detail on flat areas (0 = disabled)"
            >
              <span>Init Image Noise: {initNoise.toFixed(2)}</span>
              <input
                type="range"
                className="psp-slider"
                min={0}
                max={1}
                step={0.05}
                value={initNoise}
                onChange={(e) => setInitNoise(Number(e.target.value))}
              />
            </label>

            {/* SwarmUI Mask Shrink Grow (Inpaint Only Masked Context Pad — 0 to 512 in increments of 5, default 30) */}
            <div
              style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}
              title="SwarmUI Mask Shrink Grow (Inpaint Only Masked): shrinks image to the mask + this many context pixels, generates at full detail, and composites back"
            >
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={swarmOnlyMasked}
                  onChange={(e) => setSwarmOnlyMasked(e.target.checked)}
                />
                <span style={{ fontWeight: 600 }}>Mask Shrink Grow (Pad): {swarmMaskShrinkGrow}px</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <input
                  type="range"
                  className="psp-slider"
                  min={0}
                  max={512}
                  step={5}
                  disabled={!swarmOnlyMasked}
                  value={swarmMaskShrinkGrow}
                  onChange={(e) => setSwarmMaskShrinkGrow(Number(e.target.value))}
                  style={{ flex: 1, minWidth: 0 }}
                />
                <NumericInput
                  min={0}
                  max={512}
                  step={5}
                  fallback={30}
                  disabled={!swarmOnlyMasked}
                  value={swarmMaskShrinkGrow}
                  title="SwarmUI Mask Shrink Grow context pixels (0 to 512 in increments of 5)"
                  onChange={setSwarmMaskShrinkGrow}
                  style={{ width: 48, padding: '1px 3px' }}
                />
              </div>
            </div>

            <label
              style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
              title="SwarmUI Mask Blur (default 4): blurs the mask transition boundary before diffusion"
            >
              <span>Mask Blur: {swarmMaskBlur}</span>
              <input
                type="range"
                className="psp-slider"
                min={0}
                max={64}
                value={swarmMaskBlur}
                onChange={(e) => setSwarmMaskBlur(Number(e.target.value))}
              />
            </label>

            <label
              style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
              title="SwarmUI Mask Grow (default 0): server-side mask expansion factor (0 = disabled)"
            >
              <span>Mask Grow: {swarmMaskGrow}</span>
              <input
                type="range"
                className="psp-slider"
                min={0}
                max={64}
                value={swarmMaskGrow}
                onChange={(e) => setSwarmMaskGrow(Number(e.target.value))}
              />
            </label>

            <label
              style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
              title="Client-side Edge Feather (px): feathers the alpha edge of the new inpainted layer when compositing into HiveBrush"
            >
              <span>Layer Edge Feather: {featherPx}px</span>
              <input
                type="range"
                className="psp-slider"
                min={0}
                max={48}
                value={featherPx}
                onChange={(e) => setFeatherPx(Number(e.target.value))}
              />
            </label>
          </>
        )}
      </div>

      {/* Output & Auto-Apply Checkboxes (Inpaint Mode) */}
      {!isGenerate && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 10 }}>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
            title="Automatically apply the finished SwarmUI inpaint result directly onto the canvas as soon as generation completes (fully undoable with Ctrl+Z)"
          >
            <input
              type="checkbox"
              checked={autoApplyInpaint}
              onChange={(e) => {
                setAutoApplyInpaint(e.target.checked);
                localStorage.setItem('hivebrush_swarm_auto_apply', String(e.target.checked));
              }}
            />
            <span style={{ fontWeight: 700, color: '#9d5df0' }}>Automatically Apply to Canvas</span>
          </label>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
            title="Place the SwarmUI result on a separate editable raster layer instead of overwriting the active layer"
          >
            <input
              type="checkbox"
              checked={asNewLayer}
              onChange={(e) => setAsNewLayer(e.target.checked)}
            />
            <span>Output to New Non-Destructive Layer</span>
          </label>
        </div>
      )}

      {/* SwarmUI Server, Checkpoint Model & Multi-LoRA Block (at bottom) */}
      <div
        className="psp-sunken"
        style={{ padding: '5px', display: 'flex', flexDirection: 'column', gap: 5 }}
      >
        {/* Server Status & Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, fontSize: 10 }}>
          <span
            style={{
              color: swarmAvailableModels.length > 0 ? '#1f8a4c' : 'var(--text-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={`SwarmUI server: ${swarmUrl} — ${swarmAvailableModels.length} checkpoints, ${swarmAvailableLoras.length} LoRAs discovered`}
          >
            {swarmAvailableModels.length > 0
              ? `● SwarmUI ${swarmVersion ? `v${swarmVersion.split('.')[0]}.${swarmVersion.split('.')[1]}` : 'Connected'} (${swarmAvailableModels.length}m / ${swarmAvailableLoras.length}L)`
              : `○ ${swarmUrl}`}
          </span>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 5px', fontSize: 9.5, flexShrink: 0 }}
            disabled={swarmRefreshing}
            onClick={handleRefreshSwarmAssets}
            title="Reconnect to SwarmUI and reload the list of installed Checkpoint Models and LoRAs"
          >
            <RefreshCw size={10} /> {swarmRefreshing ? '...' : 'Refresh'}
          </button>
        </div>

        {/* Checkpoint Model Selector */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{ fontWeight: 700, fontSize: 10 }}
              title="Base diffusion checkpoint model loaded by SwarmUI for image generation and inpainting"
            >
              Checkpoint Model:
            </span>
            {swarmAvailableModels.length > 8 && (
              <input
                type="text"
                className="psp-input"
                placeholder="Filter..."
                value={modelFilter}
                onChange={(e) => setModelFilter(e.target.value)}
                title="Filter the Checkpoint Model list by name or architecture"
                style={{ width: 92, padding: '0 4px', height: 16, fontSize: 9.5 }}
              />
            )}
          </div>
          {swarmAvailableModels.length > 0 ? (
            <select
              className="psp-select"
              style={{ width: '100%', minWidth: 0, fontSize: 10 }}
              value={swarmModel}
              onChange={(e) => onSwarmModelChange(e.target.value)}
              title="Select which SwarmUI Checkpoint Model to run (★ = currently loaded in VRAM)"
            >
              {!swarmModel && <option value="">-- Choose Model --</option>}
              {filteredSwarmModels.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.loaded ? '★ ' : ''}
                  {m.name}
                  {m.compatClass ? ` [${m.compatClass}]` : ''}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              className="psp-input"
              placeholder="Click Refresh or enter model name..."
              value={swarmModel}
              onChange={(e) => onSwarmModelChange(e.target.value)}
              title="Enter a SwarmUI Checkpoint Model filename or click Refresh to discover installed models"
              style={{ width: '100%', fontSize: 10 }}
            />
          )}
        </div>

        {/* Multi-LoRA Picker & Active LoRA Weights */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{ fontWeight: 700, fontSize: 10 }}
              title="Attach one or more LoRA adapters with individual weights to influence style or subject"
            >
              LoRAs ({swarmLoras.filter((l) => l.enabled).length} active):
            </span>
            {swarmAvailableLoras.length > 8 && (
              <input
                type="text"
                className="psp-input"
                placeholder="Filter LoRA..."
                value={loraFilter}
                onChange={(e) => setLoraFilter(e.target.value)}
                title="Filter available LoRAs by name or compatibility class"
                style={{ width: 92, padding: '0 4px', height: 16, fontSize: 9.5 }}
              />
            )}
          </div>

          <div style={{ display: 'flex', gap: 3, minWidth: 0, overflow: 'hidden' }}>
            <select
              className="psp-select"
              style={{ flex: 1, minWidth: 0, width: 0, fontSize: 10 }}
              value={selectedLoraToAdd}
              onChange={(e) => setSelectedLoraToAdd(e.target.value)}
              disabled={filteredSwarmLoras.length === 0}
              title="Choose a LoRA from your SwarmUI library, then click + Add to activate it"
            >
              {filteredSwarmLoras.length === 0 ? (
                <option value="">
                  {swarmAvailableLoras.length === 0 ? '(No LoRAs loaded — Refresh)' : '(No match)'}
                </option>
              ) : (
                filteredSwarmLoras.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                    {l.compatClass ? ` [${l.compatClass}]` : ''}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              className="psp-btn"
              style={{ padding: '1px 6px', fontSize: 10, flexShrink: 0 }}
              disabled={filteredSwarmLoras.length === 0}
              onClick={handleAddLora}
              title="Attach the selected LoRA to the active LoRA stack"
            >
              <Plus size={10} /> Add
            </button>
          </div>

          {swarmLoras.length > 0 && (
            <div
              className="psp-inset"
              style={{
                background: 'var(--bg-list)',
                padding: 3,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                maxHeight: 112,
                overflowY: 'auto',
              }}
            >
              {swarmLoras.map((lora, idx) => (
                <div
                  key={lora.name}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    paddingBottom: idx < swarmLoras.length - 1 ? 3 : 0,
                    borderBottom: idx < swarmLoras.length - 1 ? '1px solid var(--bevel-mid)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={lora.enabled}
                      title={lora.enabled ? 'Disable this LoRA without removing it' : 'Enable this LoRA'}
                      onChange={(e) => {
                        const next = [...swarmLoras];
                        next[idx] = { ...lora, enabled: e.target.checked };
                        onSwarmLorasChange(next);
                      }}
                    />
                    <span
                      title={`${lora.name}${lora.compatClass ? ` (${lora.compatClass})` : ''}`}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontSize: 10,
                        fontWeight: 600,
                        opacity: lora.enabled ? 1 : 0.5,
                      }}
                    >
                      {lora.name.split('/').pop()}
                    </span>
                    {lora.triggerPhrase && (
                      <button
                        type="button"
                        className="psp-btn"
                        style={{ padding: '0 3px', fontSize: 9, flexShrink: 0 }}
                        title={`Append LoRA trigger phrase to prompt: "${lora.triggerPhrase}"`}
                        onClick={() =>
                          setPrompt((p) =>
                            p.includes(lora.triggerPhrase!)
                              ? p
                              : p.trim()
                                ? `${p.trim()}, ${lora.triggerPhrase}`
                                : lora.triggerPhrase!
                          )
                        }
                      >
                        +Trig
                      </button>
                    )}
                    <button
                      type="button"
                      className="psp-tool-btn"
                      style={{ width: 16, height: 16, flexShrink: 0 }}
                      title="Remove this LoRA from the active stack"
                      onClick={() => onSwarmLorasChange(swarmLoras.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, paddingLeft: 16 }}>
                    <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }} title="LoRA strength / weight">
                      Wt:
                    </span>
                    <input
                      type="range"
                      className="psp-slider"
                      min={-2}
                      max={2}
                      step={0.05}
                      value={lora.weight}
                      title={`LoRA Weight (${lora.weight}) — typically 0.5 to 1.0`}
                      onChange={(e) => {
                        const next = [...swarmLoras];
                        next[idx] = { ...lora, weight: Number(e.target.value) };
                        onSwarmLorasChange(next);
                      }}
                      style={{ flex: 1 }}
                    />
                    <NumericInput
                      min={-5}
                      max={5}
                      step={0.05}
                      allowDecimal
                      allowNegative
                      fallback={1}
                      value={lora.weight}
                      title="Type exact LoRA weight value (-5.0 to 5.0)"
                      onChange={(nextW) => {
                        const next = [...swarmLoras];
                        next[idx] = { ...lora, weight: nextW };
                        onSwarmLorasChange(next);
                      }}
                      style={{ width: 42, fontSize: 9.5, padding: '1px 2px' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Result Preview & Commit / Open as New Document */}
      {pendingSwarm?.output.rawImageDataUrl && (
        <div className="psp-sunken" style={{ padding: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontWeight: 700, fontSize: 10 }}>
            SwarmUI Result Preview
            {pendingSwarm.output.fullResultCanvas
              ? ` (${pendingSwarm.output.fullResultCanvas.width}×${pendingSwarm.output.fullResultCanvas.height})`
              : ''}
            :
          </div>
          <img
            src={pendingSwarm.output.rawImageDataUrl}
            alt="SwarmUI Result Preview"
            title="Preview of the generated SwarmUI output (a copy is already saved in SwarmUI Output/local/HiveBrush)"
            className="psp-checkerboard"
            style={{ width: '100%', maxHeight: 140, objectFit: 'contain', border: '1px solid var(--bevel-shadow)' }}
          />
          {pendingSwarm.output.savedImagePath && (
            <div
              title={`Automatically archived by SwarmUI at: ${pendingSwarm.output.savedImagePath}`}
              style={{
                fontSize: 9,
                color: 'var(--text-muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              Saved: {pendingSwarm.output.savedImagePath.replace(/^View\/[^/]+\//, '')}
            </div>
          )}
          <div style={{ display: 'flex', gap: 4 }}>
            {pendingSwarm.mode === 'generate' ? (
              <>
                <button
                  type="button"
                  className="psp-btn psp-btn-primary"
                  style={{ flex: 1, fontSize: 10 }}
                  title="Open this generated image in a new HiveBrush document window"
                  onClick={handleOpenPendingAsNewDoc}
                >
                  <FilePlus2 size={11} /> Open as New Image
                </button>
                {doc && (
                  <button
                    type="button"
                    className="psp-btn"
                    style={{ fontSize: 10, padding: '2px 5px' }}
                    title="Insert this generated image as a new layer in the current document"
                    onClick={handleCommitPendingToCanvas}
                  >
                    <Layers size={11} /> +Layer
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                className="psp-btn psp-btn-primary"
                style={{ flex: 1 }}
                title="Commit this SwarmUI result onto your canvas (undoable with Ctrl+Z)"
                onClick={handleCommitPendingToCanvas}
              >
                <Check size={12} /> Commit to Canvas
              </button>
            )}
            <button
              type="button"
              className="psp-btn"
              title="Discard this preview without modifying your canvas"
              onClick={() => setPendingSwarm(null)}
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
