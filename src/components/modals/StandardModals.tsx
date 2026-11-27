import React, { useState } from 'react';
import {
  EditorDocument,
  SwarmAssetInfo,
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
  onSave: (payload: {
    swarmUrl: string;
    swarmToken: string;
    swarmModel: string;
    swarmModels?: SwarmAssetInfo[];
    swarmLoras?: SwarmAssetInfo[];
    swarmVersion?: string;
  }) => void;
  onClose: () => void;
}> = ({ swarmUrl, swarmToken, swarmModel, onSave, onClose }) => {
  const [swarmUrlInput, setSwarmUrlInput] = useState(swarmUrl || 'http://localhost:7801');
  const [swarmTokenInput, setSwarmTokenInput] = useState(swarmToken);
  const [showSwarmToken, setShowSwarmToken] = useState(false);
  const [swarmModelInput, setSwarmModelInput] = useState(swarmModel);
  const [testingSwarm, setTestingSwarm] = useState(false);
  const [swarmStatusMsg, setSwarmStatusMsg] = useState<string | null>(null);
  const [swarmScannedModels, setSwarmScannedModels] = useState<SwarmAssetInfo[]>([]);
  const [swarmScannedLoras, setSwarmScannedLoras] = useState<SwarmAssetInfo[]>([]);
  const [swarmVersion, setSwarmVersion] = useState('');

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

  return (
    <div className="psp-modal-backdrop" onMouseDown={onClose}>
      <div className="psp-modal-window" style={{ width: 520 }} onMouseDown={(e) => e.stopPropagation()}>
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

        <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', lineHeight: 1.4 }}>
            Connect to your running <strong>SwarmUI</strong> instance over its native HTTP API (default{' '}
            <code>http://localhost:7801</code>) to inpaint, img2img, and outpaint using your local checkpoints and
            multiple LoRAs with custom weights. HiveBrush communicates strictly via SwarmUI&apos;s API and never
            modifies your SwarmUI folder.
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

          {swarmScannedModels.length > 0 && (
            <fieldset className="psp-fieldset">
              <legend>
                Discovered Models ({swarmScannedModels.length}) &amp; LoRAs ({swarmScannedLoras.length})
              </legend>
              <div className="psp-inset" style={{ maxHeight: 120, overflowY: 'auto', background: 'var(--bg-list)' }}>
                {swarmScannedModels.map((m) => (
                  <div
                    key={m.name}
                    onClick={() => setSwarmModelInput(m.name)}
                    style={{
                      padding: '2px 6px',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      background: swarmModelInput === m.name ? 'var(--accent)' : 'transparent',
                      color: swarmModelInput === m.name ? 'var(--accent-text)' : 'var(--text-main)',
                    }}
                  >
                    <span style={{ fontFamily: 'monospace', fontSize: 10 }}>
                      {m.loaded ? '★ ' : ''}
                      {m.name}
                    </span>
                    <span style={{ fontSize: 9.5, opacity: 0.8 }}>{m.compatClass || m.architecture}</span>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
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
