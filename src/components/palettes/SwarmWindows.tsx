import React, { useMemo, useState } from 'react';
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
  AI_PROVIDERS,
  AiProviderId,
  SWARM_GENERATE_SIZES,
  SWARM_SAMPLERS,
  SWARM_SCHEDULERS,
  SwarmGenerateSize,
  SwarmMode,
} from '../../types/editor';
import { useSwarmStudio } from '../../contexts/SwarmStudioContext';
import { NumericInput } from '../NumericInput';

const MODE_TOOLTIPS: Record<SwarmMode, string> = {
  generate: 'Generate a brand-new image from scratch using text prompt, selected model, LoRAs, and chosen resolution',
  inpaint: 'Regenerate ONLY the masked area of your open image while keeping the rest untouched',
};

// =========================================================================
// 1. PROMPTER WINDOW
// =========================================================================
export const SwarmPrompterPalette: React.FC = () => {
  const {
    aiProvider,
    aiProviderConfig,
    onAiProviderChange,
    aiCloudModel,
    setAiCloudModel,
    onOpenAiSettings,
    doc,
    activeTool,
    swarmMode,
    onSwarmModeChange,
    onSelectInpaintMaskBrush,
    onSelectionToInpaintMask,
    onClearInpaintMask,
    prompt,
    setPrompt,
    negativePrompt,
    setNegativePrompt,
    generateSize,
    setGenerateSize,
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
    handleDiscardPendingSwarm,
  } = useSwarmStudio();

  const isGenerate = swarmMode === 'generate';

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
      {/* AI Provider / Type Switcher */}
      <div className="psp-sunken" style={{ padding: '4px 5px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ fontSize: 10, fontWeight: 700, flexShrink: 0 }}>AI Type:</span>
          <select
            className="psp-select"
            value={aiProvider}
            onChange={(e) => onAiProviderChange(e.target.value as AiProviderId)}
            style={{ flex: 1, fontSize: 10, minWidth: 0 }}
            title="Switch active AI image generation provider and theme"
          >
            {AI_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {!aiProviderConfig.isLocal && aiProviderConfig.models.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 9.5, color: 'var(--text-muted)', flexShrink: 0 }}>Model:</span>
            <select
              className="psp-select"
              value={aiCloudModel}
              onChange={(e) => setAiCloudModel(e.target.value)}
              style={{ flex: 1, fontSize: 9.5, minWidth: 0 }}
            >
              {aiProviderConfig.models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="psp-btn"
              style={{ padding: '1px 5px', fontSize: 9.5, flexShrink: 0 }}
              onClick={onOpenAiSettings}
              title={`Configure ${aiProviderConfig.shortLabel} API key & settings`}
            >
              Key
            </button>
          </div>
        )}
      </div>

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

      {/* Prompt & Negative Prompt */}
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
            rows={3}
            title="Describe what you want SwarmUI to generate (Press Enter to Generate, Shift+Enter for a new line)"
            placeholder={
              isGenerate
                ? 'Describe the new image to generate...'
                : 'Describe what to generate inside the mask...'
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

      {/* Generate Action Button */}
      <button
        type="button"
        className="psp-btn"
        disabled={!canRun}
        onClick={handleRunSwarm}
        title={
          isGenerate
            ? `Generate a brand-new ${generateSize}×${generateSize} image on SwarmUI`
            : 'Generate masked inpaint on your local SwarmUI server'
        }
        style={{
          padding: '5px 8px',
          background: `linear-gradient(90deg, ${aiProviderConfig.gradStart}, ${aiProviderConfig.gradMid}, ${aiProviderConfig.gradEnd})`,
          color: '#ffffff',
          fontWeight: 700,
        }}
      >
        <Sparkles size={12} />
        <span>{isRunning ? 'Generating...' : 'Generate'}</span>
      </button>

      {/* Monotonic AI-Themed Progress Bar */}
      <div
        className="psp-sunken"
        style={{
          padding: '4px 6px',
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
        }}
        title={`Live ${aiProviderConfig.shortLabel} generation progress indicator`}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 9.5 }}>
          <span style={{ color: isRunning ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: isRunning ? 700 : 400 }}>
            {isRunning ? 'Generating...' : 'Idle — Ready'}
          </span>
          <span style={{ fontWeight: 700, color: isRunning ? aiProviderConfig.gradEnd : 'var(--text-muted)' }}>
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
              background: `linear-gradient(90deg, ${aiProviderConfig.gradStart}, ${aiProviderConfig.gradMid}, ${aiProviderConfig.gradEnd})`,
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

      {/* Image Size Selector (Generation Mode) */}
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

      {/* Pending Result Preview & Commit / Open as New Document */}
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
            className="psp-checkerboard"
            style={{ width: '100%', maxHeight: 140, objectFit: 'contain', border: '1px solid var(--bevel-shadow)' }}
          />
          {pendingSwarm.output.savedImagePath && (
            <div
              style={{
                fontSize: 9,
                color: '#1f8a4c',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`Auto-saved in SwarmUI Output folder: ${pendingSwarm.output.savedImagePath}`}
            >
              ✓ Saved: {pendingSwarm.output.savedImagePath}
            </div>
          )}

          {pendingSwarm.mode === 'generate' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <button
                type="button"
                className="psp-btn psp-btn-primary"
                style={{ width: '100%' }}
                onClick={handleOpenPendingAsNewDoc}
              >
                <FilePlus2 size={11} /> Open as New Image Document
              </button>
              <div style={{ display: 'flex', gap: 4 }}>
                {doc && (
                  <button
                    type="button"
                    className="psp-btn"
                    style={{ flex: 1, fontSize: 10 }}
                    onClick={handleCommitPendingToCanvas}
                  >
                    <Layers size={10} /> Add as Layer
                  </button>
                )}
                <button
                  type="button"
                  className="psp-btn"
                  style={{ fontSize: 10 }}
                  title="Discard preview and delete image from disk"
                  onClick={() => void handleDiscardPendingSwarm()}
                >
                  Discard
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="psp-btn psp-btn-primary"
                style={{ flex: 1 }}
                onClick={handleCommitPendingToCanvas}
              >
                <Check size={11} /> Apply to Canvas
              </button>
              <button
                type="button"
                className="psp-btn"
                title="Open generated output as a separate new image document"
                onClick={handleOpenPendingAsNewDoc}
              >
                <FilePlus2 size={11} />
              </button>
              <button
                type="button"
                className="psp-btn"
                title="Discard preview and delete image from disk"
                onClick={() => void handleDiscardPendingSwarm()}
              >
                Discard
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 2. GENERATION SETTINGS WINDOW
// =========================================================================
export const SwarmSettingsPalette: React.FC = () => {
  const {
    swarmMode,
    swarmCreativity,
    onSwarmCreativityChange,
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
  } = useSwarmStudio();

  const isGenerate = swarmMode === 'generate';

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div
        className="psp-sunken"
        style={{ padding: '5px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 5, fontSize: 10 }}
      >
        <label
          style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
          title="Diffusion Sampler algorithm"
        >
          <span style={{ fontWeight: 600 }}>Sampler:</span>
          <select
            className="psp-select"
            value={swarmSampler}
            onChange={(e) => setSwarmSampler(e.target.value)}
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
          title="Noise Schedule curve paired with Sampler"
        >
          <span style={{ fontWeight: 600 }}>Scheduler:</span>
          <select
            className="psp-select"
            value={swarmScheduler}
            onChange={(e) => setSwarmScheduler(e.target.value)}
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
          title="Sampling Steps (default: 50)"
        >
          <span>Steps:</span>
          <NumericInput
            min={1}
            max={120}
            fallback={50}
            value={swarmSteps}
            onChange={setSwarmSteps}
            style={{ width: '100%', minWidth: 0 }}
          />
        </label>

        <label
          style={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0 }}
          title="Classifier-Free Guidance (CFG Scale)"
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
          title="Random noise seed (-1 picks a fresh random seed every run)"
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
            title="Reset Seed to -1 (Random Seed)"
            onClick={() => setSwarmSeed(-1)}
          >
            Rand
          </button>
        </label>

        {!isGenerate && (
          <>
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
                <span style={{ fontWeight: 700 }}>Init Image Creativity:</span>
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
                  onChange={onSwarmCreativityChange}
                  style={{ width: 46, fontSize: 10, padding: '1px 3px' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 2 }}>
                {(
                  [
                    [0.35, 'Subtle'],
                    [0.45, '0.45'],
                    [0.75, 'Strong'],
                    [1.0, 'Full 1.0'],
                  ] as [number, string][]
                ).map(([val, label]) => (
                  <button
                    key={label}
                    type="button"
                    className={`psp-btn ${Math.abs(swarmCreativity - val) < 0.015 ? 'active' : ''}`}
                    style={{ padding: '1px 2px', fontSize: 9.5 }}
                    onClick={() => onSwarmCreativityChange(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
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
            <label style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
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

            <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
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
                  onChange={setSwarmMaskShrinkGrow}
                  style={{ width: 48, padding: '1px 3px' }}
                />
              </div>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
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

            <label style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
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

            <label style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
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

      {!isGenerate && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 10 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={autoApplyInpaint}
              onChange={(e) => setAutoApplyInpaint(e.target.checked)}
            />
            <span style={{ fontWeight: 700, color: '#9d5df0' }}>Automatically Apply to Canvas</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={asNewLayer}
              onChange={(e) => setAsNewLayer(e.target.checked)}
            />
            <span>Output to New Non-Destructive Layer</span>
          </label>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 3. MODELS & LORAS WINDOW
// =========================================================================
export const SwarmModelsPalette: React.FC = () => {
  const {
    swarmUrl,
    swarmModel,
    swarmLoras,
    swarmAvailableModels,
    swarmAvailableLoras,
    swarmVersion,
    swarmRefreshing,
    onSwarmModelChange,
    onSwarmLorasChange,
    handleRefreshSwarmAssets,
    setPrompt,
  } = useSwarmStudio();

  const [modelFilter, setModelFilter] = useState('');
  const [loraFilter, setLoraFilter] = useState('');
  const [selectedLoraToAdd, setSelectedLoraToAdd] = useState('');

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

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div className="psp-sunken" style={{ padding: '5px', display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, fontSize: 10 }}>
          <span
            style={{
              color: swarmAvailableModels.length > 0 ? '#1f8a4c' : 'var(--text-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={`SwarmUI server: ${swarmUrl} — ${swarmAvailableModels.length} checkpoints, ${swarmAvailableLoras.length} LoRAs`}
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
            title="Reconnect to SwarmUI and reload Checkpoint Models and LoRAs"
          >
            <RefreshCw size={10} /> {swarmRefreshing ? '...' : 'Refresh'}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, fontSize: 10 }}>Checkpoint Model:</span>
            {swarmAvailableModels.length > 8 && (
              <input
                type="text"
                className="psp-input"
                placeholder="Filter..."
                value={modelFilter}
                onChange={(e) => setModelFilter(e.target.value)}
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
              style={{ width: '100%', fontSize: 10 }}
            />
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, fontSize: 10 }}>
              LoRAs ({swarmLoras.filter((l) => l.enabled).length} active):
            </span>
            {swarmAvailableLoras.length > 8 && (
              <input
                type="text"
                className="psp-input"
                placeholder="Filter LoRA..."
                value={loraFilter}
                onChange={(e) => setLoraFilter(e.target.value)}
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
                maxHeight: 130,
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
                      title="Remove LoRA"
                      onClick={() => onSwarmLorasChange(swarmLoras.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, paddingLeft: 16 }}>
                    <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>Wt:</span>
                    <input
                      type="range"
                      className="psp-slider"
                      min={-2}
                      max={2}
                      step={0.05}
                      value={lora.weight}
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
    </div>
  );
};

// =========================================================================
// 4. GENERATION HISTORY THUMBNAIL LOG WINDOW (64x64 thumbnails from output folder)
// =========================================================================
export const SwarmHistoryPalette: React.FC = () => {
  const {
    generationHistory,
    historyLoading,
    refreshOutputHistory,
    openHistoryEntryInWorkspace,
    deleteHistoryEntryFromDisk,
  } = useSwarmStudio();

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10 }}>
        <span style={{ color: 'var(--text-muted)' }}>
          {historyLoading
            ? 'Loading output folder...'
            : generationHistory.length === 0
              ? 'No images in output folder'
              : `${generationHistory.length} image(s) — double-click to open`}
        </span>
        <button
          type="button"
          className="psp-btn"
          style={{ padding: '1px 5px', fontSize: 9.5 }}
          disabled={historyLoading}
          title="Refresh thumbnails from SwarmUI HiveBrush output folder"
          onClick={() => void refreshOutputHistory()}
        >
          <RefreshCw size={10} />
        </button>
      </div>

      {generationHistory.length > 0 ? (
        <div
          className="psp-inset"
          style={{
            background: 'var(--bg-list)',
            padding: 4,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            maxHeight: 240,
            overflowY: 'auto',
          }}
        >
          {generationHistory.map((entry) => (
            <div
              key={entry.id}
              className="psp-sunken"
              onDoubleClick={() => openHistoryEntryInWorkspace(entry)}
              title={`Double-click to open in workspace\n${entry.prompt}`}
              style={{
                width: 68,
                padding: 2,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                position: 'relative',
              }}
            >
              <img
                src={entry.dataUrl}
                alt={entry.prompt}
                className="psp-checkerboard"
                style={{
                  width: 64,
                  height: 64,
                  objectFit: 'cover',
                  display: 'block',
                  border: '1px solid var(--bevel-shadow)',
                }}
              />
              <button
                type="button"
                className="psp-win-btn"
                title="Delete image from disk"
                onClick={(e) => {
                  e.stopPropagation();
                  void deleteHistoryEntryFromDisk(entry);
                }}
                style={{
                  position: 'absolute',
                  right: 3,
                  bottom: 3,
                  width: 16,
                  height: 16,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(18, 12, 28, 0.82)',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.35)',
                }}
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="psp-inset"
          style={{
            background: 'var(--bg-list)',
            padding: '10px 6px',
            textAlign: 'center',
            fontSize: 10,
            color: 'var(--text-muted)',
          }}
        >
          Output folder images appear here (64×64). Double-click any thumbnail to open it in the workspace.
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 5. BATCH WINDOW (Current session's generated images only — 64x64 thumbnails)
// =========================================================================
export const SwarmBatchPalette: React.FC = () => {
  const {
    sessionBatch,
    openHistoryEntryInWorkspace,
    removeBatchEntry,
    clearSessionBatch,
  } = useSwarmStudio();

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10 }}>
        <span style={{ color: 'var(--text-muted)' }}>
          {sessionBatch.length === 0
            ? 'No images this session'
            : `${sessionBatch.length} image(s) — double-click to open`}
        </span>
        {sessionBatch.length > 0 && (
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 5px', fontSize: 9.5 }}
            title="Clear current session batch list"
            onClick={clearSessionBatch}
          >
            Clear
          </button>
        )}
      </div>

      {sessionBatch.length > 0 ? (
        <div
          className="psp-inset"
          style={{
            background: 'var(--bg-list)',
            padding: 4,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 4,
            maxHeight: 240,
            overflowY: 'auto',
          }}
        >
          {sessionBatch.map((entry) => (
            <div
              key={entry.id}
              className="psp-sunken"
              onDoubleClick={() => openHistoryEntryInWorkspace(entry)}
              title={`Double-click to open in workspace\n${entry.mode === 'inpaint' ? 'Inpaint' : 'Generation'} • ${entry.width}×${entry.height}\n${entry.prompt}`}
              style={{
                width: 68,
                padding: 2,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                position: 'relative',
              }}
            >
              <img
                src={entry.dataUrl}
                alt={entry.prompt}
                className="psp-checkerboard"
                style={{
                  width: 64,
                  height: 64,
                  objectFit: 'cover',
                  display: 'block',
                  border: '1px solid var(--bevel-shadow)',
                }}
              />
              <button
                type="button"
                className="psp-win-btn"
                title="Remove from batch"
                onClick={(e) => {
                  e.stopPropagation();
                  removeBatchEntry(entry.id);
                }}
                style={{
                  position: 'absolute',
                  top: 3,
                  right: 3,
                  width: 14,
                  height: 14,
                  fontSize: 9,
                  opacity: 0.85,
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="psp-inset"
          style={{
            background: 'var(--bg-list)',
            padding: '10px 6px',
            textAlign: 'center',
            fontSize: 10,
            color: 'var(--text-muted)',
          }}
        >
          Images generated during this session appear here (64×64). Double-click any thumbnail to open it.
        </div>
      )}
    </div>
  );
};
