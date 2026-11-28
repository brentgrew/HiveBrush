import React from 'react';
import { NumericInput } from './NumericInput';
import {
  BLEND_MODES,
  BlendMode,
  BrushShape,
  EditorDocument,
  GradientKind,
  ScratchBoxStyle,
  SelectionOp,
  ShapeKind,
  ToolId,
  ToolSettings,
  WarpEdgeMode,
  WarpMode,
} from '../types/editor';

export interface CropBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ToolOptionsBarProps {
  activeTool: ToolId;
  settings: ToolSettings;
  activeDoc: EditorDocument | null;
  cropBox: CropBoxRect | null;
  onChange: (partial: Partial<ToolSettings>) => void;
  onCropBoxChange?: (box: CropBoxRect | null) => void;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  onSelectNone: () => void;
  onInvertSelection: () => void;
  onSelectionToAiMask: () => void;
  onClearAiMask: () => void;
  onOpenAiStudio: () => void;
  swarmCreativity: number;
  onSwarmCreativityChange: (creativity: number) => void;
  objectOverlayEnabled: boolean;
  objectTagsAlwaysOn: boolean;
  objectDetectBusy: boolean;
  onToggleObjectOverlay: (enabled: boolean) => void;
  onToggleObjectTagsAlwaysOn: (alwaysOn: boolean) => void;
  onDetectObjects: () => void;
  onMoveActiveLayer: (x: number, y: number) => void;
  onFlipActiveLayer: (axis: 'h' | 'v') => void;
  hasActiveWarp?: boolean;
  onApplyWarp?: () => void;
  onCancelWarp?: () => void;
}

const TOOL_LABELS: Record<ToolId, string> = {
  pan: 'Pan Tool',
  zoom: 'Zoom Tool',
  pick: 'Pick / Move Layer',
  crop: 'Crop Tool',
  'select-rect': 'Rectangle Selection',
  'select-ellipse': 'Ellipse Selection',
  'select-lasso': 'Freehand Lasso',
  'select-poly': 'Point-to-Point Lasso',
  'magic-wand': 'Magic Wand',
  dropper: 'Dropper',
  brush: 'Paint Brush',
  airbrush: 'Airbrush',
  pencil: 'Pixel Pencil',
  'color-replacer': 'Color Replacer',
  clone: 'Clone Brush',
  eraser: 'Eraser',
  'bg-eraser': 'Background Eraser',
  fill: 'Flood Fill',
  gradient: 'Gradient Tool',
  text: 'Text Tool',
  shape: 'Preset Shapes',
  'lighten-darken': 'Lighten / Darken',
  'dodge-burn': 'Dodge / Burn',
  'soften-sharpen': 'Soften / Sharpen',
  smudge: 'Smudge Brush',
  saturation: 'Saturation Brush',
  'red-eye': 'Red-Eye Removal',
  'scratch-remover': 'Scratch Remover',
  warp: 'Warp Brush',
  'ai-mask': 'Inpaint Mask Brush',
};

const FONT_FAMILIES = [
  'Tahoma',
  'Arial',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Trebuchet MS',
  'Impact',
  'Courier New',
  'Comic Sans MS',
  'Segoe UI',
];

export const ToolOptionsBar: React.FC<ToolOptionsBarProps> = ({
  activeTool,
  settings,
  activeDoc,
  cropBox,
  onChange,
  onCropBoxChange,
  onApplyCrop,
  onCancelCrop,
  onSelectNone,
  onInvertSelection,
  onSelectionToAiMask,
  onClearAiMask,
  onOpenAiStudio,
  swarmCreativity,
  onSwarmCreativityChange,
  objectOverlayEnabled,
  objectTagsAlwaysOn,
  objectDetectBusy,
  onToggleObjectOverlay,
  onToggleObjectTagsAlwaysOn,
  onDetectObjects,
  onMoveActiveLayer,
  onFlipActiveLayer,
  hasActiveWarp = false,
  onApplyWarp,
  onCancelWarp,
}) => {
  const activeLayer = activeDoc?.layers.find((l) => l.id === activeDoc.activeLayerId);

  const isBrushLike = [
    'brush',
    'airbrush',
    'pencil',
    'color-replacer',
    'clone',
    'eraser',
    'bg-eraser',
    'lighten-darken',
    'dodge-burn',
    'soften-sharpen',
    'smudge',
    'saturation',
    'red-eye',
  ].includes(activeTool);

  const isSelectionTool = [
    'select-rect',
    'select-ellipse',
    'select-lasso',
    'select-poly',
    'magic-wand',
  ].includes(activeTool);

  return (
    <div className="psp-toolbar-row" style={{ flex: 1, minHeight: 28, gap: 6, paddingLeft: 4, borderTop: 'none', borderBottom: 'none' }}>
      <span
        style={{
          fontWeight: 700,
          color: activeTool === 'ai-mask' ? 'var(--ai-accent)' : 'var(--accent)',
          marginRight: 4,
          whiteSpace: 'nowrap',
        }}
      >
        {TOOL_LABELS[activeTool]}:
      </span>

      {/* Brush-like Controls */}
      {isBrushLike && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Brush diameter in pixels (use [ and ] keys to shrink or grow quickly)"
          >
            <span>Size:</span>
            <input
              type="range"
              className="psp-slider"
              min={1}
              max={512}
              value={settings.brushSize}
              onChange={(e) => onChange({ brushSize: Number(e.target.value) })}
              style={{ width: 68 }}
            />
            <NumericInput
              min={1}
              max={512}
              fallback={1}
              value={settings.brushSize}
              onChange={(v) => onChange({ brushSize: v })}
              style={{ width: 44 }}
            />
          </label>

          {activeTool !== 'pencil' && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Brush edge hardness (0% = soft feathered edge, 100% = crisp hard edge)"
            >
              <span>Hardness:</span>
              <input
                type="range"
                className="psp-slider"
                min={0}
                max={100}
                value={settings.brushHardness}
                onChange={(e) => onChange({ brushHardness: Number(e.target.value) })}
                style={{ width: 56 }}
              />
              <span style={{ minWidth: 24 }}>{settings.brushHardness}%</span>
            </label>
          )}

          {['brush', 'airbrush', 'pencil', 'eraser', 'clone'].includes(activeTool) && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Stroke transparency/opacity (1% faint wash to 100% full solid coverage)"
            >
              <span>Opacity:</span>
              <input
                type="range"
                className="psp-slider"
                min={1}
                max={100}
                value={settings.brushOpacity}
                onChange={(e) => onChange({ brushOpacity: Number(e.target.value) })}
                style={{ width: 56 }}
              />
              <span style={{ minWidth: 26 }}>{settings.brushOpacity}%</span>
            </label>
          )}

          {['brush', 'airbrush', 'eraser'].includes(activeTool) && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Brush tip geometry (Round, Soft Air, Square, Calligraphy, Scatter, Star)"
            >
              <span>Shape:</span>
              <select
                className="psp-select"
                value={settings.brushShape}
                onChange={(e) => onChange({ brushShape: e.target.value as BrushShape })}
              >
                <option value="round">Round</option>
                <option value="soft">Soft Air</option>
                <option value="square">Square</option>
                <option value="calligraphy">Calligraphy</option>
                <option value="scatter">Scatter</option>
                <option value="star">Star</option>
              </select>
            </label>
          )}

          {activeTool === 'brush' && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Color blending mode applied as the brush stroke paints onto the active layer"
            >
              <span>Blend:</span>
              <select
                className="psp-select"
                value={settings.brushBlendMode}
                onChange={(e) => onChange({ brushBlendMode: e.target.value as BlendMode })}
              >
                {BLEND_MODES.slice(0, 10).map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {activeTool === 'airbrush' && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Airbrush paint flow density per dab (higher = faster build-up)"
            >
              <span>Density:</span>
              <input
                type="range"
                className="psp-slider"
                min={5}
                max={100}
                value={settings.brushDensity}
                onChange={(e) => onChange({ brushDensity: Number(e.target.value) })}
                style={{ width: 56 }}
              />
              <span>{settings.brushDensity}%</span>
            </label>
          )}

          {activeTool === 'clone' && (
            <>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                title="Sample pixels from the combined visible layers instead of only the active layer"
              >
                <input
                  type="checkbox"
                  checked={settings.cloneSampleMerged}
                  onChange={(e) => onChange({ cloneSampleMerged: e.target.checked })}
                />
                <span>Use All Layers</span>
              </label>
              <span
                style={{ color: 'var(--text-muted)' }}
                title="Right-click anywhere on the canvas to pick the clone source coordinates"
              >
                {activeDoc?.cloneSource
                  ? `Source: (${Math.round(activeDoc.cloneSource.x)}, ${Math.round(activeDoc.cloneSource.y)})`
                  : 'Right-click canvas to set clone source'}
              </span>
            </>
          )}

          {activeTool === 'bg-eraser' && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Color similarity tolerance for Background Eraser (higher removes wider color variations)"
            >
              <span>Tolerance:</span>
              <input
                type="range"
                className="psp-slider"
                min={2}
                max={100}
                value={settings.bgEraserTolerance}
                onChange={(e) => onChange({ bgEraserTolerance: Number(e.target.value) })}
                style={{ width: 64 }}
              />
              <span>{settings.bgEraserTolerance}</span>
            </label>
          )}

          {(activeTool === 'lighten-darken' || activeTool === 'dodge-burn') && (
            <>
              <select
                className="psp-select"
                title={
                  activeTool === 'lighten-darken'
                    ? 'Choose whether the brush lightens or darkens pixels (hold mouse down to continuously brighten/darken until mouse-up)'
                    : 'Choose whether the brush dodges (brightens highlights/midtones) or burns (deepens shadows/midtones)'
                }
                value={settings.retouchMode}
                onChange={(e) => onChange({ retouchMode: e.target.value as 'lighten' | 'darken' })}
              >
                {activeTool === 'lighten-darken' ? (
                  <>
                    <option value="lighten">Lighten</option>
                    <option value="darken">Darken</option>
                  </>
                ) : (
                  <>
                    <option value="lighten">Dodge</option>
                    <option value="darken">Burn</option>
                  </>
                )}
              </select>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                title="Intensity of the retouch effect"
              >
                <span>Strength:</span>
                <input
                  type="range"
                  className="psp-slider"
                  min={5}
                  max={100}
                  value={settings.retouchStrength}
                  onChange={(e) => onChange({ retouchStrength: Number(e.target.value) })}
                  style={{ width: 64 }}
                />
                <span>{settings.retouchStrength}%</span>
              </label>
            </>
          )}

          {activeTool === 'soften-sharpen' && (
            <>
              <select
                className="psp-select"
                title="Choose whether the brush blurs (Soften) or enhances local edge contrast (Sharpen)"
                value={settings.softenMode}
                onChange={(e) => onChange({ softenMode: e.target.value as 'soften' | 'sharpen' })}
              >
                <option value="soften">Soften (Blur)</option>
                <option value="sharpen">Sharpen</option>
              </select>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                title="Intensity of the Soften / Sharpen effect"
              >
                <span>Strength:</span>
                <input
                  type="range"
                  className="psp-slider"
                  min={5}
                  max={100}
                  value={settings.retouchStrength}
                  onChange={(e) => onChange({ retouchStrength: Number(e.target.value) })}
                  style={{ width: 64 }}
                />
                <span>{settings.retouchStrength}%</span>
              </label>
            </>
          )}

          {activeTool === 'saturation' && (
            <>
              <select
                className="psp-select"
                title="Choose whether to intensify color saturation (Up) or desaturate toward grayscale (Down)"
                value={settings.saturationMode}
                onChange={(e) => onChange({ saturationMode: e.target.value as 'up' | 'down' })}
              >
                <option value="up">Saturation Up (+)</option>
                <option value="down">Saturation Down (-)</option>
              </select>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                title="Intensity of saturation adjustment per brush stroke"
              >
                <span>Strength:</span>
                <input
                  type="range"
                  className="psp-slider"
                  min={5}
                  max={100}
                  value={settings.retouchStrength}
                  onChange={(e) => onChange({ retouchStrength: Number(e.target.value) })}
                  style={{ width: 64 }}
                />
                <span>{settings.retouchStrength}%</span>
              </label>
            </>
          )}

          {activeTool === 'smudge' && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title="Smudge carry strength (higher smears paint farther along the stroke)"
            >
              <span>Strength:</span>
              <input
                type="range"
                className="psp-slider"
                min={5}
                max={100}
                value={settings.retouchStrength}
                onChange={(e) => onChange({ retouchStrength: Number(e.target.value) })}
                style={{ width: 64 }}
              />
              <span>{settings.retouchStrength}%</span>
            </label>
          )}
        </>
      )}

      {/* Authentic PSP 8 Scratch Remover Options */}
      {activeTool === 'scratch-remover' && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Width of the inner red scratch strip in pixels (flanking outer bands sample clean pixels to heal the scratch; use [ and ] to resize)"
          >
            <span>Width:</span>
            <input
              type="range"
              className="psp-slider"
              min={4}
              max={512}
              value={settings.scratchWidth}
              onChange={(e) => onChange({ scratchWidth: Number(e.target.value) })}
              style={{ width: 78 }}
            />
            <NumericInput
              min={4}
              max={512}
              fallback={24}
              value={settings.scratchWidth}
              onChange={(v) => onChange({ scratchWidth: v })}
              style={{ width: 46 }}
            />
          </label>
          <div className="psp-sep-v" />
          <span style={{ color: 'var(--text-muted)' }}>Selection boxes:</span>
          {(
            [
              ['rect', 'Square-Ended Selection Box'],
              ['beveled', 'Beveled / Pointed Selection Box'],
            ] as [ScratchBoxStyle, string][]
          ).map(([styleId, tip]) => (
            <button
              key={styleId}
              type="button"
              className={`psp-tool-btn ${settings.scratchBoxStyle === styleId ? 'active' : ''}`}
              style={{ width: 28, height: 22 }}
              title={tip}
              onClick={() => onChange({ scratchBoxStyle: styleId })}
            >
              {styleId === 'rect' ? (
                <svg width="18" height="12" viewBox="0 0 18 12">
                  <rect x="2" y="2" width="14" height="8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              ) : (
                <svg width="18" height="12" viewBox="0 0 18 12">
                  <polygon
                    points="2,6 5,2 13,2 16,6 13,10 5,10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                </svg>
              )}
            </button>
          ))}
          <span style={{ color: 'var(--text-muted)', marginLeft: 4 }}>
            Click &amp; drag along a scratch to heal it using surrounding pixels
          </span>
        </>
      )}

      {/* Authentic PSP 8 Warp Brush Options (8 Modes + Size/Hardness/Strength/Step/Noise/Edge Mode + Apply/Cancel) */}
      {activeTool === 'warp' && (
        <>
          <button
            type="button"
            className="psp-tool-btn"
            style={{ width: 22, height: 22, color: hasActiveWarp ? '#1a7f37' : undefined, fontWeight: 700 }}
            disabled={!hasActiveWarp}
            title="Apply / Bake current warp deformation map"
            onClick={onApplyWarp}
          >
            ✓
          </button>
          <button
            type="button"
            className="psp-tool-btn"
            style={{ width: 22, height: 22, color: hasActiveWarp ? '#c62828' : undefined, fontWeight: 700 }}
            disabled={!hasActiveWarp}
            title="Cancel / Revert current warp session"
            onClick={onCancelWarp}
          >
            ✕
          </button>
          <div className="psp-sep-v" />
          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Modes:</span>
          {(
            [
              ['push', 'Push', '→'],
              ['contract', 'Contract (Pinch)', '⤡'],
              ['expand', 'Expand (Bloat)', '⤢'],
              ['twirl-ccw', 'Twirl Counter-Clockwise', '↺'],
              ['twirl-cw', 'Twirl Clockwise', '↻'],
              ['noise', 'Noise', '∷'],
              ['iron-out', 'Iron Out (Smooth)', '▬'],
              ['unwarp', 'Unwarp (Restore)', '⌫'],
            ] as [WarpMode, string, string][]
          ).map(([modeId, label, glyph]) => (
            <button
              key={modeId}
              type="button"
              className={`psp-tool-btn ${settings.warpMode === modeId ? 'active' : ''}`}
              style={{ width: 23, height: 22, fontSize: 12, fontWeight: 700 }}
              title={label}
              onClick={() => onChange({ warpMode: modeId })}
            >
              {glyph}
            </button>
          ))}
          <div className="psp-sep-v" />
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Warp brush diameter in pixels (4–512px; use [ and ] keys to resize)"
          >
            <span>Size:</span>
            <input
              type="range"
              className="psp-slider"
              min={4}
              max={512}
              value={settings.warpSize}
              onChange={(e) => onChange({ warpSize: Number(e.target.value) })}
              style={{ width: 64 }}
            />
            <NumericInput
              min={4}
              max={512}
              fallback={96}
              value={settings.warpSize}
              onChange={(v) => onChange({ warpSize: v })}
              style={{ width: 46 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Warp brush Hardness (0 = soft wide falloff, 100 = uniform strength across most of the brush)"
          >
            <span>Hard:</span>
            <NumericInput
              min={0}
              max={100}
              fallback={45}
              value={settings.warpHardness}
              onChange={(v) => onChange({ warpHardness: v })}
              style={{ width: 40 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Warp deformation Strength (1–100): higher values push, bloat, pinch, or twirl pixels more aggressively"
          >
            <span>Str:</span>
            <NumericInput
              min={1}
              max={100}
              fallback={50}
              value={settings.warpStrength}
              onChange={(v) => onChange({ warpStrength: v })}
              style={{ width: 40 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Warp Step spacing along brush drag (lower = denser smoother strokes)"
          >
            <span>Step:</span>
            <NumericInput
              min={1}
              max={100}
              fallback={25}
              value={settings.warpStep}
              onChange={(v) => onChange({ warpStep: v })}
              style={{ width: 38 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Warp Noise turbulence (0–100): adds organic jitter during warping or controls Noise mode intensity"
          >
            <span>Noise:</span>
            <NumericInput
              min={0}
              max={100}
              fallback={0}
              value={settings.warpNoise}
              onChange={(v) => onChange({ warpNoise: v })}
              style={{ width: 38 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Edge sampling behavior when pixels are pulled inward from outside canvas boundaries"
          >
            <span>Edge:</span>
            <select
              className="psp-select"
              value={settings.warpEdgeMode}
              onChange={(e) => onChange({ warpEdgeMode: e.target.value as WarpEdgeMode })}
              style={{ width: 92 }}
            >
              <option value="wraparound">Wraparound</option>
              <option value="repeat">Repeat</option>
              <option value="background">Background</option>
              <option value="transparent">Transparent</option>
            </select>
          </label>
        </>
      )}

      {/* Selection Tool Options */}
      {isSelectionTool && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="How new selections combine with an existing selection (Replace, Add with Shift, Remove with Ctrl)"
          >
            <span>Mode:</span>
            <select
              className="psp-select"
              value={settings.selectionOp}
              onChange={(e) => onChange({ selectionOp: e.target.value as SelectionOp })}
            >
              <option value="replace">Replace</option>
              <option value="add">Add (Shift)</option>
              <option value="subtract">Remove (Ctrl)</option>
            </select>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Soften selection borders by N pixels for smooth blended edits and copies"
          >
            <span>Feather:</span>
            <NumericInput
              min={0}
              max={64}
              fallback={0}
              value={settings.selectionFeather}
              onChange={(v) => onChange({ selectionFeather: v })}
              style={{ width: 44 }}
            />
            <span>px</span>
          </label>
          {activeTool === 'magic-wand' && (
            <>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                title="Magic Wand color match tolerance (0 = exact color only, 120 = broad similar tones)"
              >
                <span>Tolerance:</span>
                <input
                  type="range"
                  className="psp-slider"
                  min={0}
                  max={120}
                  value={settings.wandTolerance}
                  onChange={(e) => onChange({ wandTolerance: Number(e.target.value) })}
                  style={{ width: 64 }}
                />
                <span>{settings.wandTolerance}</span>
              </label>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                title="Only select connected neighboring pixels; uncheck to select matching colors everywhere in the image"
              >
                <input
                  type="checkbox"
                  checked={settings.wandContiguous}
                  onChange={(e) => onChange({ wandContiguous: e.target.checked })}
                />
                <span>Contiguous</span>
              </label>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                title="Sample colors from all visible layers combined instead of only the active layer"
              >
                <input
                  type="checkbox"
                  checked={settings.wandSampleMerged}
                  onChange={(e) => onChange({ wandSampleMerged: e.target.checked })}
                />
                <span>Use All Layers</span>
              </label>
            </>
          )}
          <div className="psp-sep-v" />
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 6px' }}
            disabled={!activeDoc?.selection}
            title="Clear the active marching-ants selection (Ctrl+D)"
            onClick={onSelectNone}
          >
            Select None
          </button>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 6px' }}
            disabled={!activeDoc}
            title="Invert selection so unselected areas become selected and vice versa (Ctrl+Shift+I)"
            onClick={onInvertSelection}
          >
            Invert
          </button>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 7px', background: '#7a28cb', color: '#ffffff', fontWeight: 700 }}
            disabled={!activeDoc?.selection}
            title="Convert the current selection into a White SwarmUI Inpaint Mask"
            onClick={onSelectionToAiMask}
          >
            Send to White Inpaint Mask
          </button>
        </>
      )}

      {/* Flood Fill Options */}
      {activeTool === 'fill' && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Choose Solid material fill or Linear / Radial gradient fill inside the matched region"
          >
            <span>Fill Style:</span>
            <select
              className="psp-select"
              value={settings.fillType}
              onChange={(e) =>
                onChange({ fillType: e.target.value as 'solid' | 'linear' | 'radial' | 'pattern' })
              }
            >
              <option value="solid">Material / Solid</option>
              <option value="linear">Linear Gradient (FG→BG)</option>
              <option value="radial">Radial Gradient (FG→BG)</option>
            </select>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Flood Fill color matching tolerance (higher fills across broader color shifts)"
          >
            <span>Tolerance:</span>
            <input
              type="range"
              className="psp-slider"
              min={0}
              max={150}
              value={settings.fillTolerance}
              onChange={(e) => onChange({ fillTolerance: Number(e.target.value) })}
              style={{ width: 64 }}
            />
            <span>{settings.fillTolerance}</span>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Flood Fill opacity (1% transparent tint to 100% solid fill)"
          >
            <span>Opacity:</span>
            <input
              type="range"
              className="psp-slider"
              min={1}
              max={100}
              value={settings.fillOpacity}
              onChange={(e) => onChange({ fillOpacity: Number(e.target.value) })}
              style={{ width: 56 }}
            />
            <span>{settings.fillOpacity}%</span>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Detect fill boundaries using all visible layers combined"
          >
            <input
              type="checkbox"
              checked={settings.fillSampleMerged}
              onChange={(e) => onChange({ fillSampleMerged: e.target.checked })}
            />
            <span>Use All Layers</span>
          </label>
        </>
      )}

      {/* Interactive Gradient Tool */}
      {activeTool === 'gradient' && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Gradient geometry along your drag vector (Linear, Radial, or Sunburst/Conic)"
          >
            <span>Style:</span>
            <select
              className="psp-select"
              value={settings.gradientKind}
              onChange={(e) => onChange({ gradientKind: e.target.value as GradientKind })}
            >
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
              <option value="conic">Sunburst / Conic</option>
            </select>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Gradient opacity (1% to 100%)"
          >
            <span>Opacity:</span>
            <input
              type="range"
              className="psp-slider"
              min={1}
              max={100}
              value={settings.fillOpacity}
              onChange={(e) => onChange({ fillOpacity: Number(e.target.value) })}
              style={{ width: 64 }}
            />
            <span>{settings.fillOpacity}%</span>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Swap Foreground and Background gradient direction"
          >
            <input
              type="checkbox"
              checked={settings.gradientReverse}
              onChange={(e) => onChange({ gradientReverse: e.target.checked })}
            />
            <span>Reverse FG/BG</span>
          </label>
        </>
      )}

      {/* Preset Shapes */}
      {activeTool === 'shape' && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Select the geometric Preset Shape to draw on drag"
          >
            <span>Shape:</span>
            <select
              className="psp-select"
              value={settings.shapeKind}
              onChange={(e) => onChange({ shapeKind: e.target.value as ShapeKind })}
            >
              <option value="rect">Rectangle</option>
              <option value="round-rect">Rounded Rectangle</option>
              <option value="ellipse">Ellipse / Circle</option>
              <option value="line">Straight Line</option>
              <option value="arrow">Arrow</option>
              <option value="polygon">Polygon</option>
              <option value="star">Star</option>
            </select>
          </label>
          {(settings.shapeKind === 'polygon' || settings.shapeKind === 'star') && (
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
              title="Number of sides or star points (3–12)"
            >
              <span>Sides:</span>
              <NumericInput
                min={3}
                max={12}
                fallback={5}
                value={settings.shapeSides}
                onChange={(v) => onChange({ shapeSides: v })}
                style={{ width: 40 }}
              />
            </label>
          )}
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Draw outline stroke using the Foreground material"
          >
            <input
              type="checkbox"
              checked={settings.shapeStroke}
              onChange={(e) => onChange({ shapeStroke: e.target.checked })}
            />
            <span>Stroke (FG)</span>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Fill shape interior using the Background material"
          >
            <input
              type="checkbox"
              checked={settings.shapeFill}
              onChange={(e) => onChange({ shapeFill: e.target.checked })}
            />
            <span>Fill (BG)</span>
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Shape outline stroke thickness in pixels"
          >
            <span>Width:</span>
            <NumericInput
              min={1}
              max={64}
              fallback={1}
              value={settings.shapeStrokeWidth}
              onChange={(v) => onChange({ shapeStrokeWidth: v })}
              style={{ width: 42 }}
            />
          </label>
          <select
            className="psp-select"
            title="Shape outline dash style (Solid, Dashed, Dotted)"
            value={settings.shapeDash}
            onChange={(e) => onChange({ shapeDash: e.target.value as 'solid' | 'dashed' | 'dotted' })}
          >
            <option value="solid">Solid</option>
            <option value="dashed">Dashed</option>
            <option value="dotted">Dotted</option>
          </select>
        </>
      )}

      {/* Text Tool Options */}
      {activeTool === 'text' && (
        <>
          <select
            className="psp-select"
            title="Choose font family for newly placed text layers"
            value={settings.textFont}
            onChange={(e) => onChange({ textFont: e.target.value })}
            style={{ width: 120 }}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Font size in pixels (8–260px)"
          >
            <span>Size:</span>
            <NumericInput
              min={8}
              max={260}
              fallback={32}
              value={settings.textSize}
              onChange={(v) => onChange({ textSize: v })}
              style={{ width: 48 }}
            />
          </label>
          <button
            type="button"
            className={`psp-btn ${settings.textBold ? 'active' : ''}`}
            title="Toggle Bold text weight"
            style={{ padding: '1px 6px', fontWeight: 700 }}
            onClick={() => onChange({ textBold: !settings.textBold })}
          >
            B
          </button>
          <button
            type="button"
            className={`psp-btn ${settings.textItalic ? 'active' : ''}`}
            title="Toggle Italic text style"
            style={{ padding: '1px 7px', fontStyle: 'italic' }}
            onClick={() => onChange({ textItalic: !settings.textItalic })}
          >
            I
          </button>
          <button
            type="button"
            className={`psp-btn ${settings.textUnderline ? 'active' : ''}`}
            title="Toggle Underlined text"
            style={{ padding: '1px 6px', textDecoration: 'underline' }}
            onClick={() => onChange({ textUnderline: !settings.textUnderline })}
          >
            U
          </button>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Text outline stroke thickness in pixels (0 = no outline)"
          >
            <span>Stroke:</span>
            <NumericInput
              min={0}
              max={20}
              fallback={0}
              value={settings.textStrokeWidth}
              onChange={(v) => onChange({ textStrokeWidth: v })}
              style={{ width: 40 }}
            />
          </label>
          <span style={{ color: 'var(--text-muted)' }}>Click canvas to place editable text layer</span>
        </>
      )}

      {/* Crop Tool Options */}
      {activeTool === 'crop' && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Lock the crop rectangle to a specific aspect ratio or Freeform"
          >
            <span>Aspect:</span>
            <select
              className="psp-select"
              value={settings.cropAspect}
              onChange={(e) => onChange({ cropAspect: e.target.value as ToolSettings['cropAspect'] })}
            >
              <option value="free">Freeform</option>
              <option value="1:1">1:1 Square</option>
              <option value="4:3">4:3 Classic</option>
              <option value="3:2">3:2 Photo</option>
              <option value="16:9">16:9 Widescreen</option>
              <option value="9:16">9:16 Portrait</option>
            </select>
          </label>
          {cropBox && (() => {
            const docW = activeDoc?.width ?? 0;
            const docH = activeDoc?.height ?? 0;
            const xInvalid = cropBox.x < 0 || cropBox.x >= docW;
            const yInvalid = cropBox.y < 0 || cropBox.y >= docH;
            const wInvalid = cropBox.w < 1 || cropBox.x + cropBox.w > docW;
            const hInvalid = cropBox.h < 1 || cropBox.y + cropBox.h > docH;
            const cropOutOfBounds = xInvalid || yInvalid || wInvalid || hInvalid;
            const errStyle = (bad: boolean): React.CSSProperties => ({
              width: 48,
              padding: '1px 3px',
              ...(bad ? { color: '#ff4d4f', borderColor: '#ff4d4f', fontWeight: 700 } : {}),
            });
            return (
              <>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <span>W:</span>
                  <NumericInput
                    min={1}
                    max={99999}
                    fallback={cropBox.w}
                    value={Math.round(cropBox.w)}
                    onChange={(v) => onCropBoxChange?.({ ...cropBox, w: v })}
                    title={`Crop width in pixels (max ${Math.max(1, docW - cropBox.x)}px)`}
                    style={errStyle(wInvalid)}
                  />
                  <span>× H:</span>
                  <NumericInput
                    min={1}
                    max={99999}
                    fallback={cropBox.h}
                    value={Math.round(cropBox.h)}
                    onChange={(v) => onCropBoxChange?.({ ...cropBox, h: v })}
                    title={`Crop height in pixels (max ${Math.max(1, docH - cropBox.y)}px)`}
                    style={errStyle(hInvalid)}
                  />
                  <span>at X:</span>
                  <NumericInput
                    allowNegative
                    min={-99999}
                    max={99999}
                    fallback={cropBox.x}
                    value={Math.round(cropBox.x)}
                    onChange={(v) => onCropBoxChange?.({ ...cropBox, x: v })}
                    title={`Crop left X offset (0 to ${Math.max(0, docW - 1)})`}
                    style={errStyle(xInvalid)}
                  />
                  <span>Y:</span>
                  <NumericInput
                    allowNegative
                    min={-99999}
                    max={99999}
                    fallback={cropBox.y}
                    value={Math.round(cropBox.y)}
                    onChange={(v) => onCropBoxChange?.({ ...cropBox, y: v })}
                    title={`Crop top Y offset (0 to ${Math.max(0, docH - 1)})`}
                    style={errStyle(yInvalid)}
                  />
                </span>
                <button
                  type="button"
                  className="psp-btn psp-btn-primary"
                  style={{ padding: '1px 8px', opacity: cropOutOfBounds ? 0.5 : 1 }}
                  disabled={cropOutOfBounds}
                  title={
                    cropOutOfBounds
                      ? 'Crop dimensions exceed the image boundaries — adjust red values to enable Apply Crop'
                      : 'Trim the document canvas and all layers to the crop box (undoable with Ctrl+Z)'
                  }
                  onClick={onApplyCrop}
                >
                  ✓ Apply Crop
                </button>
              </>
            );
          })()}
          {!cropBox && (
            <button
              type="button"
              className="psp-btn psp-btn-primary"
              style={{ padding: '1px 8px' }}
              disabled
              title="Draw a crop box on the canvas first"
              onClick={onApplyCrop}
            >
              ✓ Apply Crop
            </button>
          )}
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 7px' }}
            disabled={!cropBox}
            title="Cancel and clear the current crop rectangle (Esc)"
            onClick={onCancelCrop}
          >
            ✕ Cancel
          </button>
        </>
      )}

      {/* Pick / Move Layer Options */}
      {activeTool === 'pick' && activeLayer && (
        <>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Horizontal offset (X position in pixels) of the active layer"
          >
            <span>Layer X:</span>
            <NumericInput
              allowNegative
              fallback={0}
              value={Math.round(activeLayer.x)}
              onChange={(v) => onMoveActiveLayer(v, activeLayer.y)}
              style={{ width: 54 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="Vertical offset (Y position in pixels) of the active layer"
          >
            <span>Y:</span>
            <NumericInput
              allowNegative
              fallback={0}
              value={Math.round(activeLayer.y)}
              onChange={(v) => onMoveActiveLayer(activeLayer.x, v)}
              style={{ width: 54 }}
            />
          </label>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 6px' }}
            title="Reset active layer offset back to (0, 0)"
            onClick={() => onMoveActiveLayer(0, 0)}
          >
            Reset Offset
          </button>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 6px' }}
            title="Mirror (flip horizontally) only the active layer"
            onClick={() => onFlipActiveLayer('h')}
          >
            Mirror Layer
          </button>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 6px' }}
            title="Flip vertically only the active layer"
            onClick={() => onFlipActiveLayer('v')}
          >
            Flip Layer
          </button>
        </>
      )}

      {/* SwarmUI White Inpaint Mask Brush Options */}
      {activeTool === 'ai-mask' && (
        <>
          <button
            type="button"
            className={`psp-btn ${settings.aiMaskMode === 'paint' ? 'active' : ''}`}
            style={{ padding: '1px 8px' }}
            title="Paint overlay mask marking pixels for SwarmUI to regenerate"
            onClick={() => onChange({ aiMaskMode: 'paint' })}
          >
            Paint Mask
          </button>
          <button
            type="button"
            className={`psp-btn ${settings.aiMaskMode === 'erase' ? 'active' : ''}`}
            style={{ padding: '1px 8px' }}
            title="Erase portions of the white inpaint mask (you can also right-drag at any time)"
            onClick={() => onChange({ aiMaskMode: 'erase' })}
          >
            Erase Mask
          </button>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="White Inpaint Mask brush diameter in pixels (use [ and ] keys to resize)"
          >
            <span>Brush Size:</span>
            <input
              type="range"
              className="psp-slider"
              min={4}
              max={512}
              value={settings.aiMaskSize}
              onChange={(e) => onChange({ aiMaskSize: Number(e.target.value) })}
              style={{ width: 72 }}
            />
            <NumericInput
              min={4}
              max={512}
              fallback={42}
              value={settings.aiMaskSize}
              onChange={(v) => onChange({ aiMaskSize: v })}
              style={{ width: 44 }}
            />
          </label>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            title="Inpaint Mask overlay opacity (10%–100%, or Ctrl + Mouse Wheel over canvas)"
          >
            <span>Opacity:</span>
            <input
              type="range"
              className="psp-slider"
              min={10}
              max={100}
              value={settings.aiMaskOpacity}
              onChange={(e) => onChange({ aiMaskOpacity: Number(e.target.value) })}
              style={{ width: 60 }}
            />
            <NumericInput
              min={10}
              max={100}
              fallback={75}
              value={settings.aiMaskOpacity}
              onChange={(v) => onChange({ aiMaskOpacity: v })}
              style={{ width: 40 }}
            />
            <span>%</span>
          </label>
          <div className="psp-toolbar-sep" />
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 7px' }}
            disabled={!activeDoc?.selection}
            title="Copy the active marching-ants selection into the Inpaint Mask"
            onClick={onSelectionToAiMask}
          >
            From Selection
          </button>
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '1px 7px' }}
            disabled={!activeDoc?.aiMask}
            title="Clear the entire White Inpaint Mask (undoable with Ctrl+Z)"
            onClick={onClearAiMask}
          >
            Clear Mask
          </button>
        </>
      )}

      {(activeTool === 'pan' || activeTool === 'zoom' || activeTool === 'dropper') && (
        <span style={{ color: 'var(--text-muted)' }}>
          {activeTool === 'pan' && 'Drag canvas to scroll. Hold Spacebar with any tool to pan temporarily.'}
          {activeTool === 'zoom' && 'Left-click to zoom in, Right-click to zoom out. Mouse Wheel zooms in and out at cursor.'}
          {activeTool === 'dropper' && 'Left-click sets Foreground color, Right-click sets Background color.'}
        </span>
      )}
    </div>
  );
};
