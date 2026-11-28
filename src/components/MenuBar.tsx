import React, { useEffect, useRef, useState } from 'react';
import {
  AI_PROVIDERS,
  AiProviderConfig,
  AiProviderId,
  BarVisibility,
  EditorDocument,
  PaletteModuleId,
  PaletteModuleLayout,
  ThemeId,
  THEMES,
} from '../types/editor';

export interface MenuActionHandlers {
  onNew: () => void;
  onOpen: () => void;
  onOpenSampleLandscape: () => void;
  onOpenSampleStudio: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onExport: () => void;
  onCloseDoc: () => void;
  onCloseAll: () => void;
  onExit: () => void;
  // Edit
  onUndo: () => void;
  onRedo: () => void;
  onCut: () => void;
  onCopy: () => void;
  onCopyMerged: () => void;
  onPasteAsLayer: () => void;
  onPasteAsNewSelection: () => void;
  onPasteAsNewImage: () => void;
  onClearSelectionPixels: () => void;
  onFillForeground: () => void;
  onFillBackground: () => void;
  // View & Modules
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoom100: () => void;
  onZoomFit: () => void;
  onToggleRulers: () => void;
  onToggleGrid: () => void;
  onDetectObjects: () => void;
  onToggleObjectOverlay: () => void;
  onToggleObjectTagsAlwaysOn: () => void;
  onTogglePaletteModule: (id: PaletteModuleId) => void;
  onToggleBar: (bar: 'standardToolbar' | 'toolOptions' | 'toolsToolbar' | 'statusBar') => void;
  onToggleLayoutLock: () => void;
  onShowAllModules: () => void;
  onDockAllPalettes: () => void;
  onResetLayout: () => void;
  onSetTheme: (t: ThemeId) => void;
  onSetWindowMode: (m: 'mdi' | 'tabbed') => void;
  onCascadeWindows: () => void;
  onTileWindows: (dir: 'h' | 'v') => void;
  // Image
  onFlipVertical: () => void;
  onMirrorHorizontal: () => void;
  onRotate90: (dir: 'cw' | 'ccw' | '180') => void;
  onOpenFreeRotate: () => void;
  onOpenResize: () => void;
  onOpenCanvasSize: () => void;
  onCropToSelection: () => void;
  onGrayscale: () => void;
  onNegative: () => void;
  onOpenImageInfo: () => void;
  // Adjust & Effects
  onOneStepPhotoFix: () => void;
  onAutoWhiteBalance: () => void;
  onOpenFilter: (filterId: string) => void;
  onOpenLevels: () => void;
  onOpenCurves: () => void;
  onOpenConvolution: () => void;
  onQuickFilter: (kind: 'blur' | 'blur-more' | 'sharpen' | 'sharpen-more') => void;
  // Layers
  onNewRasterLayer: () => void;
  onDuplicateLayer: () => void;
  onDeleteLayer: () => void;
  onMergeDown: () => void;
  onMergeVisible: () => void;
  onFlattenAll: () => void;
  onPromoteSelection: () => void;
  onAddMask: (showAll: boolean | 'selection') => void;
  onInvertLayerMask: () => void;
  onDeleteLayerMask: () => void;
  onMoveLayerOrder: (dir: 'top' | 'up' | 'down' | 'bottom') => void;
  // Selections
  onSelectAll: () => void;
  onSelectNone: () => void;
  onInvertSelection: () => void;
  onOpenModifySelection: (op: 'expand' | 'contract' | 'feather' | 'border') => void;
  onSelectionToAiMask: () => void;
  onAiMaskToSelection: () => void;
  onClearAiMask: () => void;
  // AI Settings & Generation
  onOpenSwarmStudioMode: (mode: 'generate' | 'inpaint') => void;
  onOpenSwarmSettings: () => void;
  onOpenAiProviderSettings: (providerId: AiProviderId) => void;
  // Window & Help
  onSelectDoc: (id: string) => void;
  onOpenShortcuts: () => void;
  onOpenAbout: () => void;
}

interface MenuBarProps {
  activeDoc: EditorDocument | null;
  documents: EditorDocument[];
  theme: ThemeId;
  aiProviderConfig: AiProviderConfig;
  showRulers: boolean;
  showGrid: boolean;
  objectOverlayEnabled: boolean;
  objectTagsAlwaysOn: boolean;
  windowMode: 'mdi' | 'tabbed';
  paletteLayouts: Record<PaletteModuleId, PaletteModuleLayout>;
  bars: BarVisibility;
  layoutLocked: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasClipboard: boolean;
  handlers: MenuActionHandlers;
}

interface MenuItemSpec {
  type?: 'item' | 'sep';
  label?: string;
  tooltip?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  keepOpen?: boolean;
  onClick?: () => void;
  submenu?: MenuItemSpec[];
  swatch?: string;
}

export const MenuBar: React.FC<MenuBarProps> = ({
  activeDoc,
  documents,
  theme,
  aiProviderConfig,
  showRulers,
  showGrid,
  objectOverlayEnabled,
  objectTagsAlwaysOn,
  windowMode,
  paletteLayouts,
  bars,
  layoutLocked,
  canUndo,
  canRedo,
  hasClipboard,
  handlers,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  // Path of open submenu keys by depth: e.g. ['view-18'] so hovering items INSIDE a submenu NEVER closes its parent!
  const [openSubPath, setOpenSubPath] = useState<string[]>([]);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setOpenSubPath([]);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const hasDoc = Boolean(activeDoc);
  const hasSel = Boolean(activeDoc?.selection);

  const menus: { id: string; label: string; items: MenuItemSpec[] }[] = [
    {
      id: 'file',
      label: 'File',
      items: [
        { label: 'New...', shortcut: 'Ctrl+N', onClick: handlers.onNew },
        { label: 'Open...', shortcut: 'Ctrl+O', onClick: handlers.onOpen },
        {
          label: 'Open Sample Image',
          submenu: [
            { label: 'Alpine Sunset (5 Layers)', onClick: handlers.onOpenSampleLandscape },
            { label: 'Studio Color Spheres (2 Layers)', onClick: handlers.onOpenSampleStudio },
          ],
        },
        { type: 'sep' },
        { label: 'Save', shortcut: 'Ctrl+S', disabled: !hasDoc, onClick: handlers.onSave },
        { label: 'Save As...', shortcut: 'Ctrl+Shift+S', disabled: !hasDoc, onClick: handlers.onSaveAs },
        { label: 'Export Image (PNG/JPG/WebP/BMP)...', disabled: !hasDoc, onClick: handlers.onExport },
        { type: 'sep' },
        { label: 'Close', shortcut: 'Ctrl+W', disabled: !hasDoc, onClick: handlers.onCloseDoc },
        { label: 'Close All', disabled: documents.length === 0, onClick: handlers.onCloseAll },
        { type: 'sep' },
        { label: 'Exit', shortcut: 'Alt+F4', onClick: handlers.onExit },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !canUndo, onClick: handlers.onUndo },
        { label: 'Redo', shortcut: 'Ctrl+Y', disabled: !canRedo, onClick: handlers.onRedo },
        { type: 'sep' },
        { label: 'Cut', shortcut: 'Ctrl+X', disabled: !hasDoc, onClick: handlers.onCut },
        { label: 'Copy', shortcut: 'Ctrl+C', disabled: !hasDoc, onClick: handlers.onCopy },
        { label: 'Copy Merged', shortcut: 'Ctrl+Shift+C', disabled: !hasDoc, onClick: handlers.onCopyMerged },
        { label: 'Paste As New Image', shortcut: 'Ctrl+V', disabled: !hasClipboard, onClick: handlers.onPasteAsNewImage },
        { label: 'Paste As New Selection', shortcut: 'Ctrl+E', disabled: !hasDoc || !hasClipboard, onClick: handlers.onPasteAsNewSelection },
        { label: 'Paste As New Layer', shortcut: 'Ctrl+L', disabled: !hasDoc || !hasClipboard, onClick: handlers.onPasteAsLayer },
        { type: 'sep' },
        { label: 'Clear / Delete Pixels', shortcut: 'Del', disabled: !hasDoc, onClick: handlers.onClearSelectionPixels },
        { label: 'Fill with Foreground Color', disabled: !hasDoc, onClick: handlers.onFillForeground },
        { label: 'Fill with Background Color', disabled: !hasDoc, onClick: handlers.onFillBackground },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { label: 'Zoom In', shortcut: '+', disabled: !hasDoc, onClick: handlers.onZoomIn },
        { label: 'Zoom Out', shortcut: '-', disabled: !hasDoc, onClick: handlers.onZoomOut },
        { label: 'Normal Viewing (100%)', shortcut: 'Ctrl+1', disabled: !hasDoc, onClick: handlers.onZoom100 },
        { label: 'Fit to Window', shortcut: 'Ctrl+0', disabled: !hasDoc, onClick: handlers.onZoomFit },
        { type: 'sep' },
        // Complete checkmarked list of ALL toggleable bars, palettes & guides
        { label: 'Standard Toolbar', checked: bars.standardToolbar, keepOpen: true, onClick: () => handlers.onToggleBar('standardToolbar') },
        { label: 'Tool Options Bar', shortcut: 'F4', checked: bars.toolOptions, keepOpen: true, onClick: () => handlers.onToggleBar('toolOptions') },
        { label: 'Tools Toolbar', checked: bars.toolsToolbar, keepOpen: true, onClick: () => handlers.onToggleBar('toolsToolbar') },
        { label: 'Status Bar', checked: bars.statusBar, keepOpen: true, onClick: () => handlers.onToggleBar('statusBar') },
        { type: 'sep' },
        { label: 'AI Generation (F10)', shortcut: 'F10', checked: paletteLayouts.aiStudio.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('aiStudio') },
        { label: 'Prompter (Prompt Vault)', checked: paletteLayouts.prompterVault.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('prompterVault') },
        {
          label: 'Generation Settings',
          checked: aiProviderConfig.hasGenerationSettings && paletteLayouts.swarmSettings.visible,
          disabled: !aiProviderConfig.hasGenerationSettings,
          tooltip: aiProviderConfig.hasGenerationSettings
            ? 'Toggle Generation Settings window'
            : `Not available for ${aiProviderConfig.shortLabel} — switch to SwarmUI or ComfyUI to use`,
          keepOpen: true,
          onClick: () => handlers.onTogglePaletteModule('swarmSettings'),
        },
        {
          label: 'Models & LoRAs',
          checked: aiProviderConfig.hasModelsLoras && paletteLayouts.swarmModels.visible,
          disabled: !aiProviderConfig.hasModelsLoras,
          tooltip: aiProviderConfig.hasModelsLoras
            ? 'Toggle Models & LoRAs window'
            : `Not available for ${aiProviderConfig.shortLabel} — switch to SwarmUI or ComfyUI to use`,
          keepOpen: true,
          onClick: () => handlers.onTogglePaletteModule('swarmModels'),
        },
        { label: 'Batch (Current Session)', checked: paletteLayouts.swarmBatch.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('swarmBatch') },
        { label: 'Generation History', checked: paletteLayouts.swarmHistory.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('swarmHistory') },
        { type: 'sep' },
        { label: 'Materials Palette', shortcut: 'F6', checked: paletteLayouts.materials.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('materials') },
        { label: 'Layers Palette', shortcut: 'F8', checked: paletteLayouts.layers.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('layers') },
        { label: 'Overview & Histogram', shortcut: 'F9', checked: paletteLayouts.overview.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('overview') },
        { label: 'History Palette', shortcut: 'F3', checked: paletteLayouts.history.visible, keepOpen: true, onClick: () => handlers.onTogglePaletteModule('history') },
        { type: 'sep' },
        { label: 'Rulers', shortcut: 'Ctrl+Alt+R', checked: showRulers, keepOpen: true, onClick: handlers.onToggleRulers },
        { label: 'Pixel Grid', shortcut: 'Ctrl+Alt+G', checked: showGrid, keepOpen: true, onClick: handlers.onToggleGrid },
        { type: 'sep' },
        { label: 'Lock Modules in Place', checked: layoutLocked, keepOpen: true, onClick: handlers.onToggleLayoutLock },
        { label: 'Show All Modules', onClick: handlers.onShowAllModules },
        { label: 'Dock All Floating Palettes', onClick: handlers.onDockAllPalettes },
        { label: 'Reset Workspace Layout', onClick: handlers.onResetLayout },
        { type: 'sep' },
        {
          label: 'Themes',
          submenu: THEMES.map((t) => ({
            label: t.label,
            checked: theme === t.id,
            swatch: t.swatch,
            onClick: () => handlers.onSetTheme(t.id),
          })),
        },
      ],
    },
    {
      id: 'image',
      label: 'Image',
      items: [
        { label: 'Flip (Vertical)', disabled: !hasDoc, onClick: handlers.onFlipVertical },
        { label: 'Mirror (Horizontal)', disabled: !hasDoc, onClick: handlers.onMirrorHorizontal },
        {
          label: 'Rotate',
          disabled: !hasDoc,
          submenu: [
            { label: 'Rotate Right 90°', onClick: () => handlers.onRotate90('cw') },
            { label: 'Rotate Left 90°', onClick: () => handlers.onRotate90('ccw') },
            { label: 'Rotate 180°', onClick: () => handlers.onRotate90('180') },
            { type: 'sep' },
            { label: 'Free Rotate...', onClick: handlers.onOpenFreeRotate },
          ],
        },
        { type: 'sep' },
        { label: 'Resize...', shortcut: 'Shift+S', disabled: !hasDoc, onClick: handlers.onOpenResize },
        { label: 'Canvas Size...', disabled: !hasDoc, onClick: handlers.onOpenCanvasSize },
        { label: 'Crop to Selection', shortcut: 'Shift+R', disabled: !hasSel, onClick: handlers.onCropToSelection },
        { type: 'sep' },
        { label: 'Grayscale', disabled: !hasDoc, onClick: handlers.onGrayscale },
        { label: 'Negative Image (Invert)', disabled: !hasDoc, onClick: handlers.onNegative },
        { type: 'sep' },
        { label: 'Image Information...', shortcut: 'Shift+I', disabled: !hasDoc, onClick: handlers.onOpenImageInfo },
      ],
    },
    {
      id: 'adjust',
      label: 'Adjust',
      items: [
        { label: 'One Step Photo Fix', disabled: !hasDoc, onClick: handlers.onOneStepPhotoFix },
        { label: 'Automatic White Balance', disabled: !hasDoc, onClick: handlers.onAutoWhiteBalance },
        { type: 'sep' },
        { label: 'Brightness and Contrast...', shortcut: 'Shift+B', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('brightness-contrast') },
        { label: 'Hue / Saturation / Lightness...', shortcut: 'Shift+H', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('hue-saturation') },
        { label: 'Levels (Histogram Adjustment)...', shortcut: 'Shift+L', disabled: !hasDoc, onClick: handlers.onOpenLevels },
        { label: 'Curves...', shortcut: 'Ctrl+M', disabled: !hasDoc, onClick: handlers.onOpenCurves },
        { label: 'Color Balance...', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('color-balance') },
        { label: 'Highlight / Midtone / Shadow...', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('shadows-highlights') },
        { label: 'Vibrance & White Balance...', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('vibrance-temp') },
        { label: 'Gamma Correction...', shortcut: 'Shift+G', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('gamma') },
        { type: 'sep' },
        {
          label: 'Blur',
          disabled: !hasDoc,
          submenu: [
            { label: 'Blur', onClick: () => handlers.onQuickFilter('blur') },
            { label: 'Blur More', onClick: () => handlers.onQuickFilter('blur-more') },
            { label: 'Gaussian Blur...', onClick: () => handlers.onOpenFilter('gaussian-blur') },
            { label: 'Motion Blur...', onClick: () => handlers.onOpenFilter('motion-blur') },
            { label: 'Radial Blur...', onClick: () => handlers.onOpenFilter('radial-blur') },
          ],
        },
        {
          label: 'Sharpness',
          disabled: !hasDoc,
          submenu: [
            { label: 'Sharpen', onClick: () => handlers.onQuickFilter('sharpen') },
            { label: 'Sharpen More', onClick: () => handlers.onQuickFilter('sharpen-more') },
            { label: 'Unsharp Mask...', onClick: () => handlers.onOpenFilter('unsharp-mask') },
          ],
        },
        {
          label: 'Add/Remove Noise',
          disabled: !hasDoc,
          submenu: [
            { label: 'Add Noise...', onClick: () => handlers.onOpenFilter('add-noise') },
            { label: 'Median Filter (Despeckle)...', onClick: () => handlers.onOpenFilter('median-despeckle') },
          ],
        },
        { type: 'sep' },
        { label: 'Threshold...', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('threshold') },
        { label: 'Posterize...', disabled: !hasDoc, onClick: () => handlers.onOpenFilter('posterize') },
      ],
    },
    {
      id: 'effects',
      label: 'Effects',
      items: [
        {
          label: '3D Effects',
          disabled: !hasDoc,
          submenu: [
            { label: 'Drop Shadow...', onClick: () => handlers.onOpenFilter('drop-shadow') },
            { label: 'Inner Bevel...', onClick: () => handlers.onOpenFilter('inner-bevel') },
          ],
        },
        {
          label: 'Artistic Effects',
          disabled: !hasDoc,
          submenu: [
            { label: 'Oil Painting...', onClick: () => handlers.onOpenFilter('oil-painting') },
            { label: 'Charcoal / Pencil Sketch...', onClick: () => handlers.onOpenFilter('charcoal-sketch') },
            { label: 'Halftone Print Screen...', onClick: () => handlers.onOpenFilter('halftone') },
            { label: 'Solarize...', onClick: () => handlers.onOpenFilter('solarize') },
          ],
        },
        {
          label: 'Edge Effects',
          disabled: !hasDoc,
          submenu: [
            { label: 'Find All Edges (Sobel)...', onClick: () => handlers.onOpenFilter('find-edges') },
            { label: 'Emboss...', onClick: () => handlers.onOpenFilter('emboss') },
          ],
        },
        {
          label: 'Geometric Effects',
          disabled: !hasDoc,
          submenu: [
            { label: 'Pixelate / Mosaic...', onClick: () => handlers.onOpenFilter('pixelate') },
            { label: 'Twirl / Swirl...', onClick: () => handlers.onOpenFilter('swirl') },
            { label: 'Pinch / Punch (Spherize)...', onClick: () => handlers.onOpenFilter('pinch-bulge') },
            { label: 'Wave / Ripple...', onClick: () => handlers.onOpenFilter('wave') },
            { label: 'Kaleidoscope...', onClick: () => handlers.onOpenFilter('kaleidoscope') },
          ],
        },
        {
          label: 'Photo & Illumination Effects',
          disabled: !hasDoc,
          submenu: [
            { label: 'Sunburst / Lens Flare...', onClick: () => handlers.onOpenFilter('sunburst') },
            { label: 'Vignette...', onClick: () => handlers.onOpenFilter('vignette') },
            { label: 'Sepia Toning & Vintage...', onClick: () => handlers.onOpenFilter('sepia') },
            { label: 'Duotone Gradient Map...', onClick: () => handlers.onOpenFilter('duotone') },
          ],
        },
        {
          label: 'Texture Effects',
          disabled: !hasDoc,
          submenu: [
            { label: 'Canvas Weave...', onClick: () => handlers.onOpenFilter('canvas-weave') },
            { label: 'CRT Scanlines / Blinds...', onClick: () => handlers.onOpenFilter('scanlines') },
          ],
        },
        { type: 'sep' },
        { label: 'User Defined Filter (Convolution Matrix)...', disabled: !hasDoc, onClick: handlers.onOpenConvolution },
      ],
    },
    {
      id: 'layers',
      label: 'Layers',
      items: [
        { label: 'New Raster Layer', shortcut: 'Ctrl+Shift+N', disabled: !hasDoc, onClick: handlers.onNewRasterLayer },
        { label: 'Duplicate Layer', shortcut: 'Ctrl+J', disabled: !hasDoc, onClick: handlers.onDuplicateLayer },
        { label: 'Delete Layer', disabled: !hasDoc || (activeDoc?.layers.length ?? 0) <= 1, onClick: handlers.onDeleteLayer },
        { type: 'sep' },
        {
          label: 'New Mask Layer',
          disabled: !hasDoc,
          submenu: [
            { label: 'Show All (White Mask)', onClick: () => handlers.onAddMask(true) },
            { label: 'Hide All (Black Mask)', onClick: () => handlers.onAddMask(false) },
            { label: 'From Selection', disabled: !hasSel, onClick: () => handlers.onAddMask('selection') },
            { type: 'sep' },
            { label: 'Invert Layer Mask', onClick: handlers.onInvertLayerMask },
            { label: 'Delete Layer Mask', onClick: handlers.onDeleteLayerMask },
          ],
        },
        { label: 'Promote Selection to Layer', shortcut: 'Ctrl+Shift+P', disabled: !hasSel, onClick: handlers.onPromoteSelection },
        { type: 'sep' },
        {
          label: 'Arrange',
          disabled: !hasDoc,
          submenu: [
            { label: 'Bring to Top', onClick: () => handlers.onMoveLayerOrder('top') },
            { label: 'Move Up', onClick: () => handlers.onMoveLayerOrder('up') },
            { label: 'Move Down', onClick: () => handlers.onMoveLayerOrder('down') },
            { label: 'Send to Bottom', onClick: () => handlers.onMoveLayerOrder('bottom') },
          ],
        },
        { type: 'sep' },
        { label: 'Merge Down (one layer)', disabled: !hasDoc, onClick: handlers.onMergeDown },
        { label: 'Merge Visible', disabled: !hasDoc, onClick: handlers.onMergeVisible },
        { label: 'Merge All (Flatten)', disabled: !hasDoc, onClick: handlers.onFlattenAll },
      ],
    },
    {
      id: 'selections',
      label: 'Selections',
      items: [
        { label: 'Select All', shortcut: 'Ctrl+A', disabled: !hasDoc, onClick: handlers.onSelectAll },
        { label: 'Select None', shortcut: 'Ctrl+D', disabled: !hasSel, onClick: handlers.onSelectNone },
        { label: 'Invert Selection', shortcut: 'Ctrl+Shift+I', disabled: !hasDoc, onClick: handlers.onInvertSelection },
        { type: 'sep' },
        {
          label: 'Modify',
          disabled: !hasSel,
          submenu: [
            { label: 'Expand...', onClick: () => handlers.onOpenModifySelection('expand') },
            { label: 'Contract...', onClick: () => handlers.onOpenModifySelection('contract') },
            { label: 'Feather...', onClick: () => handlers.onOpenModifySelection('feather') },
            { label: 'Select Selection Borders...', onClick: () => handlers.onOpenModifySelection('border') },
          ],
        },
        { type: 'sep' },
        { label: 'Promote Selection to Layer', shortcut: 'Ctrl+Shift+P', disabled: !hasSel, onClick: handlers.onPromoteSelection },
        { label: 'Convert Selection → White Inpaint Mask', disabled: !hasSel, onClick: handlers.onSelectionToAiMask },
        { label: 'Convert Inpaint Mask → Selection', disabled: !activeDoc?.aiMask, onClick: handlers.onAiMaskToSelection },
        { label: 'Clear Inpaint Mask', disabled: !activeDoc?.aiMask, onClick: handlers.onClearAiMask },
      ],
    },
    {
      id: 'swarmui',
      label: 'AI Settings',
      items: [
        ...AI_PROVIDERS.map((p) => ({
          label: `${p.label} Settings...`,
          checked: aiProviderConfig.id === p.id,
          onClick: () => handlers.onOpenAiProviderSettings(p.id),
        })),
        { type: 'sep' as const },
        {
          label: 'AI Generate New Image (512–2048px)...',
          tooltip: 'Open AI Generation panel in Generation mode',
          onClick: () => handlers.onOpenSwarmStudioMode('generate'),
        },
        {
          label: 'AI Masked Inpaint...',
          tooltip: 'Paint a mask over your image and regenerate only that masked region',
          shortcut: 'Ctrl+Shift+G',
          disabled: !hasDoc,
          onClick: () => handlers.onOpenSwarmStudioMode('inpaint'),
        },
        { type: 'sep' as const },
        { label: 'Convert Selection to White Inpaint Mask', disabled: !hasSel, onClick: handlers.onSelectionToAiMask },
        { label: 'Clear Inpaint Mask', disabled: !activeDoc?.aiMask, onClick: handlers.onClearAiMask },
      ],
    },
    {
      id: 'window',
      label: 'Window',
      items: [
        { label: 'Classic MDI Windows Mode', checked: windowMode === 'mdi', onClick: () => handlers.onSetWindowMode('mdi') },
        { label: 'Tabbed Documents Mode', checked: windowMode === 'tabbed', onClick: () => handlers.onSetWindowMode('tabbed') },
        { type: 'sep' },
        { label: 'Cascade Windows', disabled: windowMode !== 'mdi' || documents.length === 0, onClick: handlers.onCascadeWindows },
        { label: 'Tile Horizontally', disabled: windowMode !== 'mdi' || documents.length === 0, onClick: () => handlers.onTileWindows('h') },
        { label: 'Tile Vertically', disabled: windowMode !== 'mdi' || documents.length === 0, onClick: () => handlers.onTileWindows('v') },
        ...(documents.length > 0
          ? [
              { type: 'sep' as const },
              ...documents.map((d, idx) => ({
                label: `${idx + 1}  ${d.name}${d.dirty ? ' *' : ''}`,
                checked: d.id === activeDoc?.id,
                onClick: () => handlers.onSelectDoc(d.id),
              })),
            ]
          : []),
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        { label: 'Keyboard Shortcuts & Tool Guide...', shortcut: 'F1', onClick: handlers.onOpenShortcuts },
        { type: 'sep' },
        { label: 'About HiveBrush...', onClick: handlers.onOpenAbout },
      ],
    },
  ];

  const renderItems = (items: MenuItemSpec[], keyPrefix: string, depth = 0) =>
    items.map((item, idx) => {
      const k = `${keyPrefix}-${idx}`;
      if (item.type === 'sep') {
        return <div key={k} className="psp-dropdown-sep" />;
      }
      const hasSub = Boolean(item.submenu && item.submenu.length > 0);
      const isSubOpen = hasSub && openSubPath[depth] === k;

      return (
        <div
          key={k}
          className={`psp-dropdown-item ${item.disabled ? 'disabled' : ''}`}
          title={
            item.tooltip ||
            (item.label
              ? `${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}${
                  item.checked !== undefined ? (item.checked ? ' — Currently ON' : ' — Currently OFF') : ''
                }`
              : undefined)
          }
          onMouseEnter={() => {
            setOpenSubPath((prev) => {
              const next = prev.slice(0, depth);
              if (hasSub && !item.disabled) {
                next[depth] = k;
              }
              return next;
            });
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (item.disabled) return;
            if (hasSub) {
              setOpenSubPath((prev) => {
                const next = prev.slice(0, depth);
                next[depth] = k;
                return next;
              });
              return;
            }
            item.onClick?.();
            if (!item.keepOpen) {
              setOpenMenu(null);
              setOpenSubPath([]);
            }
          }}
        >
          {item.checked && <span className="psp-dropdown-check">✓</span>}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {item.swatch && (
              <span
                style={{
                  width: 10,
                  height: 10,
                  background: item.swatch,
                  border: '1px solid var(--bevel-shadow)',
                  display: 'inline-block',
                }}
              />
            )}
            <span>{item.label}</span>
          </span>
          {hasSub ? (
            <span style={{ fontSize: 9 }}>▶</span>
          ) : item.shortcut ? (
            <span className="psp-dropdown-shortcut">{item.shortcut}</span>
          ) : null}

          {isSubOpen && (
            <div
              className="psp-submenu"
              onMouseEnter={(e) => {
                e.stopPropagation();
              }}
            >
              {renderItems(item.submenu!, k, depth + 1)}
            </div>
          )}
        </div>
      );
    });

  return (
    <div className="psp-menubar" ref={barRef}>
      {menus.map((m) => {
        const isOpen = openMenu === m.id;
        return (
          <div key={m.id} style={{ position: 'relative' }}>
            <button
              type="button"
              className={`psp-menu-trigger ${isOpen ? 'open' : ''}`}
              title={`Open ${m.label} menu`}
              onClick={() => {
                setOpenMenu(isOpen ? null : m.id);
                setOpenSubPath([]);
              }}
              onMouseEnter={() => {
                if (openMenu && openMenu !== m.id) {
                  setOpenMenu(m.id);
                  setOpenSubPath([]);
                }
              }}
            >
              {m.label}
            </button>
            {isOpen && <div className="psp-dropdown">{renderItems(m.items, m.id, 0)}</div>}
          </div>
        );
      })}
    </div>
  );
};
