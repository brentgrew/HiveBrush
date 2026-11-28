import React, { useMemo, useState } from 'react';
import {
  AiProviderId,
  EditorDocument,
  getAiProviderConfig,
  getSwarmAssetFolder,
  SwarmAssetInfo,
  SwarmExtraFolder,
  ToolSettings,
} from '../../types/editor';
import { listSwarmAssets } from '../../services/swarmService';

// =========================================================================
// NEW IMAGE MODAL
// =========================================================================
export const NewImageModal: React.FC<{
  onCreate: (name: string, width: number, height: number, bg: string, dpi: number) => void;
  onClose: () => void;
}> = ({ onCreate, onClose }) => {
  const [name, setName] = useState('Image1.png');
  const [widthStr, setWidthStr] = useState('1024');
  const [heightStr, setHeightStr] = useState('1024');
  const [dpiStr, setDpiStr] = useState('72');
  const [bg, setBg] = useState('#ffffff');

  const presets = [
    { label: '1024 × 1024 (Default Square)', w: 1024, h: 1024 },
    { label: '800 × 600 (Classic SVGA)', w: 800, h: 600 },
    { label: '1024 × 768 (XGA)', w: 1024, h: 768 },
    { label: '1920 × 1080 (Full HD)', w: 1920, h: 1080 },
    { label: '1080 × 1080 (Square)', w: 1080, h: 1080 },
    { label: '2048 × 2048 (2K Texture)', w: 2048, h: 2048 },
    { label: '512 × 512 (Icon / Sprite)', w: 512, h: 512 },
  ];

  const handleSubmit = () => {
    const finalW = Math.max(16, Math.min(8192, Math.round(Number(widthStr) || 16)));
    const finalH = Math.max(16, Math.min(8192, Math.round(Number(heightStr) || 16)));
    const finalDpi = Math.max(36, Math.min(600, Math.round(Number(dpiStr) || 72)));
    onCreate(name.trim() || 'Untitled.png', finalW, finalH, bg, finalDpi);
  };

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 390 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>New Image</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ display: 'grid', gridTemplateColumns: '96px 1fr', alignItems: 'center', gap: 6 }}>
            <span>Image Name:</span>
            <input className="psp-input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '96px 1fr', alignItems: 'center', gap: 6 }}>
            <span>Preset Size:</span>
            <select
              className="psp-select"
              onChange={(e) => {
                const p = presets[Number(e.target.value)];
                if (p) {
                  setWidthStr(String(p.w));
                  setHeightStr(String(p.h));
                }
              }}
              defaultValue="0"
            >
              {presets.map((p, i) => (
                <option key={p.label} value={i}>{p.label}</option>
              ))}
            </select>
          </label>
          <fieldset className="psp-fieldset">
            <legend>Image Dimensions</legend>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Width (px):</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="psp-input"
                  placeholder="16 – 8192"
                  title="Canvas width in pixels (clamped to 16–8192 when pressing OK)"
                  value={widthStr}
                  onChange={(e) => /^\d*$/.test(e.target.value) && setWidthStr(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Height (px):</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="psp-input"
                  placeholder="16 – 8192"
                  title="Canvas height in pixels (clamped to 16–8192 when pressing OK)"
                  value={heightStr}
                  onChange={(e) => /^\d*$/.test(e.target.value) && setHeightStr(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Resolution (DPI):</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className="psp-input"
                  placeholder="72"
                  title="Print resolution in dots per inch (clamped to 36–600 when pressing OK)"
                  value={dpiStr}
                  onChange={(e) => /^\d*$/.test(e.target.value) && setDpiStr(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Background:</span>
                <select className="psp-select" value={bg} onChange={(e) => setBg(e.target.value)}>
                  <option value="#ffffff">White</option>
                  <option value="transparent">Transparent</option>
                  <option value="#000000">Black</option>
                  <option value="#808080">Neutral Gray</option>
                </select>
              </label>
            </div>
          </fieldset>
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            onClick={handleSubmit}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// RESIZE IMAGE MODAL
// =========================================================================
export const ResizeModal: React.FC<{
  doc: EditorDocument;
  onApply: (width: number, height: number, pixelated: boolean) => void;
  onClose: () => void;
}> = ({ doc, onApply, onClose }) => {
  const [wStr, setWStr] = useState(String(doc.width));
  const [hStr, setHStr] = useState(String(doc.height));
  const [lock, setLock] = useState(true);
  const [pixelated, setPixelated] = useState(false);
  const ratio = doc.width / Math.max(1, doc.height);

  const handleSubmit = () => {
    const finalW = Math.max(8, Math.min(8192, Math.round(Number(wStr) || 8)));
    const finalH = Math.max(8, Math.min(8192, Math.round(Number(hStr) || 8)));
    onApply(finalW, finalH, pixelated);
  };

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 350 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Image — Resize</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ color: 'var(--text-muted)' }}>Original: {doc.width} × {doc.height} px</div>
          <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center' }}>
            <span>New Width:</span>
            <input
              type="text"
              inputMode="numeric"
              className="psp-input"
              placeholder="8 – 8192"
              value={wStr}
              onChange={(e) => {
                const raw = e.target.value;
                if (!/^\d*$/.test(raw)) return;
                setWStr(raw);
                if (lock && raw !== '') {
                  const nw = Number(raw);
                  if (nw > 0) setHStr(String(Math.max(1, Math.round(nw / ratio))));
                }
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            />
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center' }}>
            <span>New Height:</span>
            <input
              type="text"
              inputMode="numeric"
              className="psp-input"
              placeholder="8 – 8192"
              value={hStr}
              onChange={(e) => {
                const raw = e.target.value;
                if (!/^\d*$/.test(raw)) return;
                setHStr(raw);
                if (lock && raw !== '') {
                  const nh = Number(raw);
                  if (nh > 0) setWStr(String(Math.max(1, Math.round(nh * ratio))));
                }
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            />
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
            <span>Lock Aspect Ratio</span>
          </label>
          <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center' }}>
            <span>Resample:</span>
            <select className="psp-select" value={pixelated ? 'nearest' : 'smooth'} onChange={(e) => setPixelated(e.target.value === 'nearest')}>
              <option value="smooth">Bicubic / Smart Smooth</option>
              <option value="nearest">Pixel Resize (Nearest Neighbor)</option>
            </select>
          </label>
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={handleSubmit}>OK</button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// CANVAS SIZE MODAL (9-Point Anchor Grid)
// =========================================================================
export const CanvasSizeModal: React.FC<{
  doc: EditorDocument;
  onApply: (width: number, height: number, anchorX: number, anchorY: number) => void;
  onClose: () => void;
}> = ({ doc, onApply, onClose }) => {
  const [wStr, setWStr] = useState(String(doc.width));
  const [hStr, setHStr] = useState(String(doc.height));
  const [anchor, setAnchor] = useState<[number, number]>([1, 1]); // 0=left/top, 1=center, 2=right/bottom

  const handleSubmit = () => {
    const finalW = Math.max(16, Math.min(8192, Math.round(Number(wStr) || 16)));
    const finalH = Math.max(16, Math.min(8192, Math.round(Number(hStr) || 16)));
    onApply(finalW, finalH, anchor[0], anchor[1]);
  };

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 350 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Image — Canvas Size</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>New Width (px):</span>
              <input
                type="text"
                inputMode="numeric"
                className="psp-input"
                placeholder="16 – 8192"
                value={wStr}
                onChange={(e) => /^\d*$/.test(e.target.value) && setWStr(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>New Height (px):</span>
              <input
                type="text"
                inputMode="numeric"
                className="psp-input"
                placeholder="16 – 8192"
                value={hStr}
                onChange={(e) => /^\d*$/.test(e.target.value) && setHStr(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              />
            </label>
          </div>
          <fieldset className="psp-fieldset">
            <legend>Placement Anchor</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 32px)', gap: 4, justifyContent: 'center' }}>
              {[0, 1, 2].map((ay) =>
                [0, 1, 2].map((ax) => {
                  const sel = anchor[0] === ax && anchor[1] === ay;
                  return (
                    <button
                      key={`${ax}-${ay}`}
                      type="button"
                      className={`psp-btn ${sel ? 'active psp-btn-primary' : ''}`}
                      style={{ width: 32, height: 28 }}
                      onClick={() => setAnchor([ax, ay])}
                    >
                      {sel ? '●' : '·'}
                    </button>
                  );
                })
              )}
            </div>
          </fieldset>
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={handleSubmit}>OK</button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// FREE ROTATE MODAL
// =========================================================================
export const FreeRotateModal: React.FC<{
  onApply: (degrees: number) => void;
  onClose: () => void;
}> = ({ onApply, onClose }) => {
  const [degStr, setDegStr] = useState('15');
  const [dir, setDir] = useState<'right' | 'left'>('right');
  const parsedDeg = Number.isFinite(Number(degStr)) && degStr.trim() !== '' ? Number(degStr) : 0;

  const handleSubmit = () => {
    const finalDeg = Math.max(-360, Math.min(360, Number(degStr) || 0));
    onApply(dir === 'right' ? finalDeg : -finalDeg);
  };

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 320 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Image — Free Rotate</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <label><input type="radio" checked={dir === 'right'} onChange={() => setDir('right')} /> Right (Clockwise)</label>
            <label><input type="radio" checked={dir === 'left'} onChange={() => setDir('left')} /> Left (Counter-CW)</label>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>Degrees:</span>
            <input
              type="range"
              className="psp-slider"
              min={1}
              max={359}
              value={Math.max(1, Math.min(359, Math.round(Math.abs(parsedDeg)) || 1))}
              onChange={(e) => setDegStr(e.target.value)}
              style={{ flex: 1 }}
            />
            <input
              type="text"
              inputMode="decimal"
              className="psp-input"
              value={degStr}
              onChange={(e) => /^-?\d*\.?\d*$/.test(e.target.value) && setDegStr(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              style={{ width: 48 }}
            />
            <span>°</span>
          </label>
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={handleSubmit}>OK</button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// EXPORT IMAGE MODAL
// =========================================================================
export const ExportModal: React.FC<{
  doc: EditorDocument;
  onExport: (format: 'png' | 'jpg' | 'webp' | 'bmp', quality: number) => void;
  onClose: () => void;
}> = ({ doc, onExport, onClose }) => {
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp' | 'bmp'>('png');
  const [quality, setQuality] = useState(92);

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 370 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Export Image — {doc.name}</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr', alignItems: 'center' }}>
            <span>Format:</span>
            <select className="psp-select" value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg' | 'webp' | 'bmp')}>
              <option value="png">PNG (Lossless + Transparency)</option>
              <option value="jpg">JPEG (Compressed Photo)</option>
              <option value="webp">WebP (Modern Compact)</option>
              <option value="bmp">Windows Bitmap (.bmp)</option>
            </select>
          </label>
          {(format === 'jpg' || format === 'webp') && (
            <label style={{ display: 'grid', gridTemplateColumns: '90px 1fr 38px', alignItems: 'center', gap: 6 }}>
              <span>Quality:</span>
              <input type="range" className="psp-slider" min={10} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
              <span>{quality}%</span>
            </label>
          )}
          <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>
            Output Dimensions: {doc.width} × {doc.height} px · Tip: Use File → Save As (*.hivebrush) to preserve all layers and masks!
          </div>
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={() => onExport(format, quality / 100)}>
            Export...
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// SWARMUI SERVER SETTINGS & MODEL DISCOVERY MODAL
// =========================================================================
export const SwarmSettingsModal: React.FC<{
  swarmUrl: string;
  swarmToken: string;
  swarmModel: string;
  initialModels: SwarmAssetInfo[];
  initialLoras: SwarmAssetInfo[];
  initialExcludedModels: string[];
  initialExcludedLoraFolders: string[];
  initialExtraFolders: SwarmExtraFolder[];
  onSave: (payload: {
    swarmUrl: string;
    swarmToken: string;
    swarmModel: string;
    swarmModels?: SwarmAssetInfo[];
    swarmLoras?: SwarmAssetInfo[];
    swarmVersion?: string;
    excludedModels: string[];
    excludedLoraFolders: string[];
    extraFolders: SwarmExtraFolder[];
  }) => void;
  onClose: () => void;
}> = ({
  swarmUrl,
  swarmToken,
  swarmModel,
  initialModels,
  initialLoras,
  initialExcludedModels,
  initialExcludedLoraFolders,
  initialExtraFolders,
  onSave,
  onClose,
}) => {
  const [swarmUrlInput, setSwarmUrlInput] = useState(swarmUrl || 'http://localhost:7801');
  const [swarmTokenInput, setSwarmTokenInput] = useState(swarmToken);
  const [showSwarmToken, setShowSwarmToken] = useState(false);
  const [swarmModelInput, setSwarmModelInput] = useState(swarmModel);
  const [testingSwarm, setTestingSwarm] = useState(false);
  const [swarmStatusMsg, setSwarmStatusMsg] = useState<string | null>(null);
  const [swarmScannedModels, setSwarmScannedModels] = useState<SwarmAssetInfo[]>(initialModels);
  const [swarmScannedLoras, setSwarmScannedLoras] = useState<SwarmAssetInfo[]>(initialLoras);
  const [swarmVersion, setSwarmVersion] = useState('');

  const [excludedModels, setExcludedModels] = useState<Set<string>>(() => new Set(initialExcludedModels));
  const [excludedLoraFolders, setExcludedLoraFolders] = useState<Set<string>>(
    () => new Set(initialExcludedLoraFolders)
  );
  const [extraFolders, setExtraFolders] = useState<SwarmExtraFolder[]>(initialExtraFolders);
  const [manualFolderPath, setManualFolderPath] = useState('');
  const [manualFolderType, setManualFolderType] = useState<'models' | 'loras'>('loras');

  const loraFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of swarmScannedLoras) {
      const folder = getSwarmAssetFolder(l.name);
      counts.set(folder, (counts.get(folder) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [swarmScannedLoras]);

  const toggleModelIncluded = (modelName: string) => {
    setExcludedModels((prev) => {
      const next = new Set(prev);
      if (next.has(modelName)) next.delete(modelName);
      else next.add(modelName);
      return next;
    });
  };

  const toggleLoraFolderIncluded = (folder: string) => {
    setExcludedLoraFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folder)) next.delete(folder);
      else next.add(folder);
      return next;
    });
  };

  const handleBrowseExtraFolder = async (type: 'models' | 'loras') => {
    const picked = await window.hivebrushAPI?.selectFolderDialog?.(
      type === 'models' ? 'Select Extra Models Folder' : 'Select Extra LoRAs Folder'
    );
    if (!picked) return;
    setExtraFolders((prev) => {
      if (prev.some((f) => f.path.toLowerCase() === picked.toLowerCase() && f.type === type)) return prev;
      return [...prev, { path: picked, type, enabled: true }];
    });
  };

  const handleAddManualFolder = () => {
    const trimmed = manualFolderPath.trim();
    if (!trimmed) return;
    setExtraFolders((prev) => {
      if (prev.some((f) => f.path.toLowerCase() === trimmed.toLowerCase() && f.type === manualFolderType)) {
        return prev;
      }
      return [...prev, { path: trimmed, type: manualFolderType, enabled: true }];
    });
    setManualFolderPath('');
  };

  const handleTestSwarm = async () => {
    setTestingSwarm(true);
    setSwarmStatusMsg(null);
    const res = await listSwarmAssets(swarmUrlInput, swarmTokenInput);
    setTestingSwarm(false);
    if (!res.ok) {
      setSwarmStatusMsg(`Error: ${res.error}`);
    } else {
      const ms = res.models || [];
      const ls = res.loras || [];
      setSwarmScannedModels(ms);
      setSwarmScannedLoras(ls);
      setSwarmVersion(res.version || '');
      if (!swarmModelInput && ms.length > 0) {
        setSwarmModelInput(ms.find((m) => m.loaded)?.name || ms[0].name);
      }
      setSwarmStatusMsg(
        `Connected to SwarmUI ${res.version || ''} — discovered ${ms.length} model(s) and ${ls.length} LoRA(s)!`
      );
    }
  };

  const includedModelCount = swarmScannedModels.filter((m) => !excludedModels.has(m.name)).length;
  const includedLoraFolderCount = loraFolders.filter(([f]) => !excludedLoraFolders.has(f)).length;

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div
        className="psp-modal-window"
        style={{ width: 640, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className="psp-modal-titlebar"
          style={{
            background: 'linear-gradient(90deg, #4b1a8a, #9d5df0)',
            color: '#fff',
          }}
        >
          <span>SwarmUI Server Settings &amp; Models</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>

        <div
          className="psp-modal-body"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', flex: 1 }}
        >
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
            Connect to your running <strong>SwarmUI</strong> instance over its native HTTP API (default{' '}
            <code>http://localhost:7801</code>). Check/uncheck models and LoRA folders below to control what appears in
            the <strong>Models &amp; LoRAs</strong> window.
          </div>

          <fieldset className="psp-fieldset">
            <legend>SwarmUI Server Connection</legend>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ display: 'grid', gridTemplateColumns: '115px 1fr', alignItems: 'center', gap: 6 }}>
                <span>Server URL:</span>
                <input
                  type="text"
                  className="psp-input"
                  placeholder="http://localhost:7801"
                  value={swarmUrlInput}
                  onChange={(e) => setSwarmUrlInput(e.target.value)}
                  style={{ fontFamily: 'monospace' }}
                />
              </label>
              <label style={{ display: 'grid', gridTemplateColumns: '115px 1fr auto', alignItems: 'center', gap: 6 }}>
                <span>Auth Token (opt):</span>
                <input
                  type={showSwarmToken ? 'text' : 'password'}
                  className="psp-input"
                  placeholder="Only needed if SwarmUI accounts are enabled"
                  value={swarmTokenInput}
                  onChange={(e) => setSwarmTokenInput(e.target.value)}
                  style={{ fontFamily: 'monospace' }}
                />
                <button type="button" className="psp-btn" onClick={() => setShowSwarmToken((s) => !s)}>
                  {showSwarmToken ? 'Hide' : 'Show'}
                </button>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="psp-btn" disabled={testingSwarm} onClick={handleTestSwarm}>
                  {testingSwarm ? 'Connecting...' : 'Test Connection & Scan Models / LoRAs'}
                </button>
              </div>
              {swarmStatusMsg && (
                <div
                  style={{
                    fontSize: 10,
                    color: swarmStatusMsg.startsWith('Error') ? '#d02030' : '#1e8a4c',
                    lineHeight: 1.35,
                  }}
                >
                  {swarmStatusMsg}
                </div>
              )}
            </div>
          </fieldset>

          {/* Discovered Models with Include/Exclude Checkboxes */}
          <fieldset className="psp-fieldset">
            <legend>
              Models ({includedModelCount}/{swarmScannedModels.length} visible)
            </legend>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                Checked models are shown in the Models &amp; LoRAs window:
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ padding: '1px 6px', fontSize: 9.5 }}
                  onClick={() => setExcludedModels(new Set())}
                >
                  All
                </button>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ padding: '1px 6px', fontSize: 9.5 }}
                  onClick={() => setExcludedModels(new Set(swarmScannedModels.map((m) => m.name)))}
                >
                  None
                </button>
              </div>
            </div>
            <div className="psp-inset" style={{ maxHeight: 125, overflowY: 'auto', background: 'var(--bg-list)' }}>
              {swarmScannedModels.length === 0 ? (
                <div style={{ padding: 6, fontSize: 10, color: 'var(--text-muted)' }}>
                  Click &quot;Test Connection &amp; Scan Models / LoRAs&quot; to list models.
                </div>
              ) : (
                swarmScannedModels.map((m) => {
                  const included = !excludedModels.has(m.name);
                  return (
                    <div
                      key={m.name}
                      style={{
                        padding: '2px 6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        background: swarmModelInput === m.name ? 'var(--accent)' : 'transparent',
                        color: swarmModelInput === m.name ? 'var(--accent-text)' : 'var(--text-main)',
                        opacity: included ? 1 : 0.55,
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: 'pointer',
                          flex: 1,
                          minWidth: 0,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => toggleModelIncluded(m.name)}
                        />
                        <span
                          onClick={(e) => {
                            e.preventDefault();
                            setSwarmModelInput(m.name);
                          }}
                          style={{
                            fontFamily: 'monospace',
                            fontSize: 10,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={m.name}
                        >
                          {m.loaded ? '★ ' : ''}
                          {m.name}
                        </span>
                      </label>
                      <span style={{ fontSize: 9.5, opacity: 0.8, flexShrink: 0 }}>
                        {m.compatClass || m.architecture}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </fieldset>

          {/* Discovered LoRA Folders with Include/Exclude Checkboxes */}
          <fieldset className="psp-fieldset">
            <legend>
              LoRA Folders ({includedLoraFolderCount}/{loraFolders.length} visible — {swarmScannedLoras.length} LoRAs)
            </legend>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                Checked LoRA folders are shown in the Models &amp; LoRAs window:
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ padding: '1px 6px', fontSize: 9.5 }}
                  onClick={() => setExcludedLoraFolders(new Set())}
                >
                  All
                </button>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ padding: '1px 6px', fontSize: 9.5 }}
                  onClick={() => setExcludedLoraFolders(new Set(loraFolders.map(([f]) => f)))}
                >
                  None
                </button>
              </div>
            </div>
            <div className="psp-inset" style={{ maxHeight: 110, overflowY: 'auto', background: 'var(--bg-list)' }}>
              {loraFolders.length === 0 ? (
                <div style={{ padding: 6, fontSize: 10, color: 'var(--text-muted)' }}>
                  No LoRA folders scanned yet.
                </div>
              ) : (
                loraFolders.map(([folder, count]) => {
                  const included = !excludedLoraFolders.has(folder);
                  return (
                    <label
                      key={folder}
                      style={{
                        padding: '2px 6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        cursor: 'pointer',
                        opacity: included ? 1 : 0.55,
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => toggleLoraFolderIncluded(folder)}
                        />
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontSize: 10,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={folder}
                        >
                          {folder}
                        </span>
                      </span>
                      <span style={{ fontSize: 9.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                        {count} LoRA{count === 1 ? '' : 's'}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </fieldset>

          {/* Extra Folders from Other Locations */}
          <fieldset className="psp-fieldset">
            <legend>Additional Folders (Other Locations)</legend>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  onClick={() => handleBrowseExtraFolder('models')}
                >
                  + Browse Model Folder...
                </button>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  onClick={() => handleBrowseExtraFolder('loras')}
                >
                  + Browse LoRA Folder...
                </button>
              </div>
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <select
                  className="psp-select"
                  value={manualFolderType}
                  onChange={(e) => setManualFolderType(e.target.value as 'models' | 'loras')}
                  style={{ fontSize: 10, width: 76 }}
                >
                  <option value="models">Models</option>
                  <option value="loras">LoRAs</option>
                </select>
                <input
                  type="text"
                  className="psp-input"
                  placeholder="Or paste folder path (e.g. D:\AI\LoRAs)..."
                  value={manualFolderPath}
                  onChange={(e) => setManualFolderPath(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddManualFolder();
                    }
                  }}
                  style={{ flex: 1, fontFamily: 'monospace', fontSize: 10 }}
                />
                <button
                  type="button"
                  className="psp-btn"
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  onClick={handleAddManualFolder}
                >
                  Add
                </button>
              </div>
              {extraFolders.length > 0 && (
                <div className="psp-inset" style={{ maxHeight: 80, overflowY: 'auto', background: 'var(--bg-list)' }}>
                  {extraFolders.map((f, idx) => (
                    <div
                      key={`${f.type}:${f.path}`}
                      style={{
                        padding: '2px 6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        opacity: f.enabled ? 1 : 0.55,
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={f.enabled}
                          onChange={() =>
                            setExtraFolders((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, enabled: !item.enabled } : item))
                            )
                          }
                        />
                        <span
                          style={{
                            fontSize: 9,
                            padding: '0 4px',
                            borderRadius: 2,
                            background: f.type === 'models' ? '#4b1a8a' : '#2563eb',
                            color: '#fff',
                            flexShrink: 0,
                          }}
                        >
                          {f.type === 'models' ? 'Model' : 'LoRA'}
                        </span>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontSize: 10,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={f.path}
                        >
                          {f.path}
                        </span>
                      </label>
                      <button
                        type="button"
                        className="psp-btn"
                        style={{ padding: '0 4px', fontSize: 9.5 }}
                        title="Remove folder"
                        onClick={() => setExtraFolders((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </fieldset>
        </div>

        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            onClick={() =>
              onSave({
                swarmUrl: swarmUrlInput.trim() || 'http://localhost:7801',
                swarmToken: swarmTokenInput.trim(),
                swarmModel: swarmModelInput.trim(),
                swarmModels: swarmScannedModels.length > 0 ? swarmScannedModels : undefined,
                swarmLoras: swarmScannedLoras.length > 0 ? swarmScannedLoras : undefined,
                swarmVersion: swarmVersion || undefined,
                excludedModels: Array.from(excludedModels),
                excludedLoraFolders: Array.from(excludedLoraFolders),
                extraFolders,
              })
            }
          >
            Save SwarmUI Settings
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// PER-PROVIDER AI SETTINGS MODAL (Gemini, OpenAI, Grok, Stability, FLUX, ComfyUI)
// =========================================================================
export const AiProviderSettingsModal: React.FC<{
  providerId: AiProviderId;
  onSave: (payload: { providerId: AiProviderId; apiKey: string; baseUrl: string; defaultModel: string }) => void;
  onClose: () => void;
}> = ({ providerId, onSave, onClose }) => {
  const cfg = getAiProviderConfig(providerId);
  const storageKey = `hivebrush_ai_provider_settings_${providerId}`;
  const initial = useMemo(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return JSON.parse(raw) as { apiKey?: string; baseUrl?: string; defaultModel?: string };
    } catch {
      // ignore
    }
    return {};
  }, [storageKey]);

  const [apiKey, setApiKey] = useState(initial.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(
    initial.baseUrl || (providerId === 'comfyui' ? 'http://127.0.0.1:8188' : '')
  );
  const [defaultModel, setDefaultModel] = useState(
    initial.defaultModel || localStorage.getItem(`hivebrush_ai_model_${providerId}`) || cfg.defaultModel
  );
  const [modelsDir, setModelsDir] = useState(
    (initial as { modelsDir?: string }).modelsDir || ''
  );
  const [lorasDir, setLorasDir] = useState(
    (initial as { lorasDir?: string }).lorasDir || ''
  );

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 480 }} onMouseDown={(e) => e.stopPropagation()}>
        <div
          className="psp-modal-titlebar"
          style={{
            background: `linear-gradient(90deg, ${cfg.gradStart}, ${cfg.gradEnd})`,
            color: '#fff',
          }}
        >
          <span>{cfg.label} Settings</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>

        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
            Configure connection and credentials for <strong>{cfg.label}</strong>. Settings are stored separately for
            each AI provider.
          </div>

          <fieldset className="psp-fieldset">
            <legend>{cfg.isLocal ? 'Local Server Connection' : 'API Credentials'}</legend>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {cfg.isLocal ? (
                <label style={{ display: 'grid', gridTemplateColumns: '110px 1fr', alignItems: 'center', gap: 6 }}>
                  <span>Server URL:</span>
                  <input
                    type="text"
                    className="psp-input"
                    placeholder="http://127.0.0.1:8188"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    style={{ fontFamily: 'monospace' }}
                  />
                </label>
              ) : (
                <label style={{ display: 'grid', gridTemplateColumns: '110px 1fr auto', alignItems: 'center', gap: 6 }}>
                  <span>API Key:</span>
                  <input
                    type={showKey ? 'text' : 'password'}
                    className="psp-input"
                    placeholder={cfg.apiKeyPlaceholder || 'Enter API key...'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    style={{ fontFamily: 'monospace' }}
                  />
                  <button type="button" className="psp-btn" onClick={() => setShowKey((s) => !s)}>
                    {showKey ? 'Hide' : 'Show'}
                  </button>
                </label>
              )}

              {cfg.models.length > 0 && (
                <label style={{ display: 'grid', gridTemplateColumns: '110px 1fr', alignItems: 'center', gap: 6 }}>
                  <span>Default Model:</span>
                  <select
                    className="psp-select"
                    value={defaultModel}
                    onChange={(e) => setDefaultModel(e.target.value)}
                  >
                    {cfg.models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {!cfg.isLocal && (
                <label style={{ display: 'grid', gridTemplateColumns: '110px 1fr', alignItems: 'center', gap: 6 }}>
                  <span>Base URL (opt):</span>
                  <input
                    type="text"
                    className="psp-input"
                    placeholder="Leave blank for official API endpoint"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    style={{ fontFamily: 'monospace' }}
                  />
                </label>
              )}
            </div>
          </fieldset>

          {providerId === 'comfyui' && (
            <fieldset className="psp-fieldset">
              <legend>ComfyUI Models &amp; LoRAs Folders</legend>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ display: 'grid', gridTemplateColumns: '110px 1fr auto', alignItems: 'center', gap: 6 }}>
                  <span>Models Folder:</span>
                  <input
                    type="text"
                    className="psp-input"
                    placeholder="e.g. C:\ComfyUI\models\checkpoints"
                    value={modelsDir}
                    onChange={(e) => setModelsDir(e.target.value)}
                    style={{ fontFamily: 'monospace', fontSize: 10 }}
                  />
                  <button
                    type="button"
                    className="psp-btn"
                    onClick={async () => {
                      const picked = await window.hivebrushAPI?.selectFolderDialog?.('Select ComfyUI Models Folder');
                      if (picked) setModelsDir(picked);
                    }}
                  >
                    Browse...
                  </button>
                </label>
                <label style={{ display: 'grid', gridTemplateColumns: '110px 1fr auto', alignItems: 'center', gap: 6 }}>
                  <span>LoRAs Folder:</span>
                  <input
                    type="text"
                    className="psp-input"
                    placeholder="e.g. C:\ComfyUI\models\loras"
                    value={lorasDir}
                    onChange={(e) => setLorasDir(e.target.value)}
                    style={{ fontFamily: 'monospace', fontSize: 10 }}
                  />
                  <button
                    type="button"
                    className="psp-btn"
                    onClick={async () => {
                      const picked = await window.hivebrushAPI?.selectFolderDialog?.('Select ComfyUI LoRAs Folder');
                      if (picked) setLorasDir(picked);
                    }}
                  >
                    Browse...
                  </button>
                </label>
              </div>
            </fieldset>
          )}
        </div>

        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            style={{ background: cfg.gradMid, color: '#fff' }}
            onClick={() => {
              const payload = {
                providerId,
                apiKey: apiKey.trim(),
                baseUrl: baseUrl.trim(),
                defaultModel,
                ...(providerId === 'comfyui' ? { modelsDir: modelsDir.trim(), lorasDir: lorasDir.trim() } : {}),
              };
              localStorage.setItem(storageKey, JSON.stringify(payload));
              if (defaultModel) {
                localStorage.setItem(`hivebrush_ai_model_${providerId}`, defaultModel);
              }
              onSave(payload);
            }}
          >
            Save {cfg.shortLabel} Settings
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// TEXT ENTRY MODAL (Classic PSP 8 Text Entry Dialog!)
// =========================================================================
export const TextEntryModal: React.FC<{
  settings: ToolSettings;
  onApply: (text: string) => void;
  onClose: () => void;
}> = ({ settings, onApply, onClose }) => {
  const [text, setText] = useState('HiveBrush');

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 380 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Text Entry</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ color: 'var(--text-muted)', fontSize: 10 }}>
            Font: {settings.textFont} · {settings.textSize}px · Stroke: {settings.textStrokeWidth}px
          </div>
          <textarea
            autoFocus
            className="psp-input"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{ width: '100%', fontFamily: settings.textFont, fontSize: 14 }}
          />
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            disabled={!text.trim()}
            onClick={() => onApply(text)}
          >
            Apply Text Layer
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// SELECTION MODIFY MODAL (Expand / Contract / Feather / Border)
// =========================================================================
export const SelectionModifyModal: React.FC<{
  op: 'expand' | 'contract' | 'feather' | 'border';
  onApply: (amount: number) => void;
  onClose: () => void;
}> = ({ op, onApply, onClose }) => {
  const [amountStr, setAmountStr] = useState(op === 'feather' ? '8' : '5');
  const titles = {
    expand: 'Expand Selection',
    contract: 'Contract Selection',
    feather: 'Feather Selection',
    border: 'Select Selection Borders',
  };

  const handleSubmit = () => {
    const finalAmt = Math.max(1, Math.min(64, Math.round(Number(amountStr) || 1)));
    onApply(finalAmt);
  };

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 310 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Selections — {titles[op]}</span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>Pixels:</span>
            <input
              type="range"
              className="psp-slider"
              min={1}
              max={64}
              value={Math.max(1, Math.min(64, Math.round(Number(amountStr) || 1)))}
              onChange={(e) => setAmountStr(e.target.value)}
              style={{ flex: 1 }}
            />
            <input
              type="text"
              inputMode="numeric"
              className="psp-input"
              placeholder="1 – 64"
              value={amountStr}
              onChange={(e) => /^\d*$/.test(e.target.value) && setAmountStr(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              style={{ width: 48 }}
            />
            <span>px</span>
          </label>
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="psp-btn psp-btn-primary" onClick={handleSubmit}>OK</button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// IMAGE INFO, SHORTCUTS & ABOUT MODALS
// =========================================================================
export const InfoDialogModal: React.FC<{
  kind: 'image-info' | 'shortcuts' | 'about';
  doc: EditorDocument | null;
  onClose: () => void;
}> = ({ kind, doc, onClose }) => {
  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: kind === 'shortcuts' ? 500 : 400 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>
            {kind === 'image-info'
              ? 'Current Image Information'
              : kind === 'shortcuts'
                ? 'HiveBrush — Keyboard Shortcuts & PSP 8 Quick Guide'
                : 'About HiveBrush'}
          </span>
          <button type="button" className="psp-win-btn close" onClick={onClose}>✕</button>
        </div>
        <div className="psp-modal-body" style={{ lineHeight: 1.5 }}>
          {kind === 'image-info' && doc && (
            <div style={{ display: 'grid', gridTemplateColumns: '125px 1fr', gap: 4 }}>
              <strong>Image Name:</strong><span>{doc.name}</span>
              <strong>File Path:</strong><span style={{ wordBreak: 'break-all' }}>{doc.filePath || '(Unsaved in memory)'}</span>
              <strong>Dimensions:</strong><span>{doc.width} × {doc.height} pixels</span>
              <strong>Resolution:</strong><span>{doc.dpi} pixels/inch</span>
              <strong>Color Depth:</strong><span>32-bit RGBA (16.7M colors + Alpha)</span>
              <strong>Layers:</strong><span>{doc.layers.length} layer(s)</span>
              <strong>History States:</strong><span>{doc.history.length} snapshot(s)</span>
            </div>
          )}

          {kind === 'shortcuts' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 10.5 }}>
              <div><strong>Ctrl+N / O / S</strong> — New / Open / Save</div>
              <div><strong>Ctrl+Z / Y</strong> — Undo / Redo</div>
              <div><strong>Ctrl+A / D</strong> — Select All / None</div>
              <div><strong>Ctrl+Shift+I</strong> — Invert Selection</div>
              <div><strong>Ctrl+V / E / L</strong> — Paste As New Image / Selection / Layer</div>
              <div><strong>Ctrl+J</strong> — Duplicate Layer</div>
              <div><strong>B / X / E</strong> — Brush / Eraser / Dropper</div>
              <div><strong>R</strong> — Clone Brush (Right-click source)</div>
              <div><strong>S / L / W</strong> — Rect / Lasso / Magic Wand</div>
              <div><strong>F / G / T / U</strong> — Fill / Grad / Text / Shape</div>
              <div><strong>C / M / H / Z</strong> — Crop / Pick / Pan / Zoom</div>
              <div><strong>B / R / K / Q</strong> — Paint / Clone / Scratch Remover / Warp Brush</div>
              <div><strong>I / Ctrl+Shift+G</strong> — White Mask Brush / SwarmUI</div>
              <div><strong>F3 / F4 / F6</strong> — History / Options / Materials</div>
              <div><strong>F8 / F9 / F10</strong> — Layers / Overview / SwarmUI</div>
              <div><strong>Space + Drag</strong> — Temporary Pan Hand</div>
              <div><strong>Right-Click Paint</strong> — Paint with Background Color</div>
            </div>
          )}

          {kind === 'about' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>HiveBrush v1.0</div>
              <div>
                A professional desktop photo editor crafted in the spirit of <strong>JASC Paint Shop Pro 8</strong> — featuring authentic multi-document windows, layered blending &amp; masking, pixel-accurate retouch &amp; warp brushes, classic 3D &amp; artistic effects, 7 retro themes, and integrated <strong>SwarmUI Local Inpainting</strong> (models &amp; multi-LoRA support).
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                Built with Electron, React, TypeScript & HTML5 Canvas. Native .hivebrush layered project support included.
              </div>
            </div>
          )}
        </div>
        <div className="psp-modal-footer">
          <button type="button" className="psp-btn psp-btn-primary" onClick={onClose}>OK</button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// UNSAVED CHANGES EXIT WARNING MODAL
// =========================================================================
export const UnsavedExitModal: React.FC<{
  dirtyDocNames: string[];
  busy?: boolean;
  onSaveAndExit: () => void;
  onExitWithoutSaving: () => void;
  onCancel: () => void;
}> = ({ dirtyDocNames, busy = false, onSaveAndExit, onExitWithoutSaving, onCancel }) => {
  return (
    <div className="psp-modal-backdrop" onMouseDown={busy ? undefined : onCancel}>
      <div className="psp-modal-window" style={{ width: 410 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="psp-modal-titlebar">
          <span>Unsaved Changes</span>
          <button type="button" className="psp-win-btn close" disabled={busy} onClick={onCancel}>
            ✕
          </button>
        </div>
        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.45 }}>
          <div style={{ fontWeight: 700, fontSize: 11.5 }}>
            You have unsaved edits in {dirtyDocNames.length === 1 ? 'an open image' : `${dirtyDocNames.length} open images`}:
          </div>
          <div
            className="psp-sunken"
            style={{
              padding: '5px 8px',
              maxHeight: 96,
              overflowY: 'auto',
              fontSize: 10.5,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            {dirtyDocNames.map((n, idx) => (
              <div key={`${n}-${idx}`} style={{ fontWeight: 600 }}>
                • {n}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            Would you like to save your changes before closing HiveBrush?
          </div>
        </div>
        <div className="psp-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          <button
            type="button"
            className="psp-btn psp-btn-primary"
            disabled={busy}
            onClick={onSaveAndExit}
            title="Save all modified images and then close HiveBrush"
          >
            {busy ? 'Saving...' : 'Save & Close'}
          </button>
          <button
            type="button"
            className="psp-btn"
            disabled={busy}
            onClick={onExitWithoutSaving}
            title="Discard unsaved edits and close HiveBrush immediately"
          >
            Continue Closing
          </button>
          <button
            type="button"
            className="psp-btn"
            disabled={busy}
            onClick={onCancel}
            title="Return to HiveBrush without closing"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
