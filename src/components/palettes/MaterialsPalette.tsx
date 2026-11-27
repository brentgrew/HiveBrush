import React, { useEffect, useRef, useState } from 'react';
import { MaterialSlot, MaterialState, MaterialStyleType } from '../../types/editor';
import { hexToRgb, hsvToRgb, PATTERN_PRESETS, rgbToHex, rgbToHsv } from '../../engine/canvasEngine';
import { NumericInput } from '../NumericInput';

interface MaterialsPaletteProps {
  materials: MaterialState;
  onChange: (next: MaterialState) => void;
}

const CLASSIC_SWATCHES = [
  '#000000', '#404040', '#808080', '#c0c0c0', '#ffffff', '#800000', '#ff0000', '#ff6600',
  '#808000', '#ffff00', '#008000', '#00ff00', '#008080', '#00ffff', '#000080', '#0000ff',
  '#800080', '#ff00ff', '#ff99cc', '#663300', '#cc9966', '#336699', '#66ccff', '#9966ff',
];

export const MaterialsPalette: React.FC<MaterialsPaletteProps> = ({
  materials,
  onChange,
}) => {
  const [activeSlot, setActiveSlot] = useState<'foreground' | 'background'>('foreground');
  const svCanvasRef = useRef<HTMLCanvasElement>(null);

  const slot = materials[activeSlot];
  const [r, g, b] = hexToRgb(slot.color);
  const [hue, sat, val] = rgbToHsv(r, g, b);
  const [localHue, setLocalHue] = useState(hue);

  useEffect(() => {
    if (sat > 0.02) setLocalHue(hue);
  }, [hue, sat]);

  // Draw 2D Saturation/Value box
  useEffect(() => {
    const c = svCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const w = c.width;
    const h = c.height;
    const [hr, hg, hb] = hsvToRgb(localHue, 1, 1);

    ctx.fillStyle = `rgb(${hr},${hg},${hb})`;
    ctx.fillRect(0, 0, w, h);

    const whiteG = ctx.createLinearGradient(0, 0, w, 0);
    whiteG.addColorStop(0, 'rgba(255,255,255,1)');
    whiteG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteG;
    ctx.fillRect(0, 0, w, h);

    const blackG = ctx.createLinearGradient(0, 0, 0, h);
    blackG.addColorStop(0, 'rgba(0,0,0,0)');
    blackG.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = blackG;
    ctx.fillRect(0, 0, w, h);

    // Crosshair
    const cx = sat * w;
    const cy = (1 - val) * h;
    ctx.strokeStyle = val > 0.5 ? '#000' : '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [localHue, sat, val]);

  const updateSlot = (patch: Partial<MaterialSlot>) => {
    const updated: MaterialSlot = { ...slot, ...patch };
    const nextRecent =
      patch.color && !materials.recentColors.includes(patch.color)
        ? [patch.color, ...materials.recentColors].slice(0, 12)
        : materials.recentColors;
    onChange({
      ...materials,
      [activeSlot]: updated,
      recentColors: nextRecent,
    });
  };

  const handleSvPick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const [nr, ng, nb] = hsvToRgb(localHue, s, v);
    updateSlot({ color: rgbToHex(nr, ng, nb), type: slot.type === 'none' ? 'color' : slot.type });
  };

  const renderSlotPreview = (s: MaterialSlot): React.CSSProperties => {
    if (s.type === 'none') {
      return {
        background:
          'linear-gradient(135deg, transparent 44%, #d00 45%, #d00 55%, transparent 56%), #ffffff',
      };
    }
    if (s.type === 'gradient') {
      return {
        background: `linear-gradient(${s.gradientAngle}deg, ${s.gradientColors[0]}, ${s.gradientColors[1]})`,
      };
    }
    return { background: s.color };
  };

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {/* Rainbow SV Picker + Hue Slider */}
          <div style={{ display: 'flex', gap: 5 }}>
            <canvas
              ref={svCanvasRef}
              width={200}
              height={78}
              className="psp-inset"
              title="Click or drag to pick Saturation (left-right) and Brightness (bottom-top)"
              style={{ width: 200, height: 78, cursor: 'crosshair', flexShrink: 0 }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleSvPick(e);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSvPick(e);
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
              <div
                className="psp-inset"
                title="Click or drag vertically to select color Hue (0°–360°)"
                style={{
                  width: 18,
                  height: 78,
                  background:
                    'linear-gradient(to bottom, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                  position: 'relative',
                  cursor: 'ns-resize',
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nh = Math.max(0, Math.min(359, ((e.clientY - rect.top) / rect.height) * 360));
                  setLocalHue(nh);
                  const [nr, ng, nb] = hsvToRgb(nh, Math.max(sat, 0.05), Math.max(val, 0.1));
                  updateSlot({ color: rgbToHex(nr, ng, nb) });
                }}
                onPointerMove={(e) => {
                  if (e.buttons !== 1) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nh = Math.max(0, Math.min(359, ((e.clientY - rect.top) / rect.height) * 360));
                  setLocalHue(nh);
                  const [nr, ng, nb] = hsvToRgb(nh, Math.max(sat, 0.05), Math.max(val, 0.1));
                  updateSlot({ color: rgbToHex(nr, ng, nb) });
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: -2,
                    right: -2,
                    top: `${(localHue / 360) * 100}%`,
                    height: 3,
                    background: '#fff',
                    border: '1px solid #000',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Iconic PSP 8 Dual Foreground / Background Swatch Boxes */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ position: 'relative', width: 64, height: 52, flexShrink: 0 }}>
              {/* Background swatch (lower right) */}
              <div
                title="Background / Fill Material (Right-click paint)"
                onClick={() => setActiveSlot('background')}
                style={{
                  position: 'absolute',
                  right: 2,
                  bottom: 2,
                  width: 34,
                  height: 30,
                  cursor: 'pointer',
                  border: activeSlot === 'background' ? '2px solid var(--accent)' : '1px solid var(--bevel-shadow)',
                  boxShadow: '1px 1px 0 var(--bevel-light)',
                  ...renderSlotPreview(materials.background),
                }}
              />
              {/* Foreground swatch (upper left) */}
              <div
                title="Foreground / Stroke Material (Left-click paint)"
                onClick={() => setActiveSlot('foreground')}
                style={{
                  position: 'absolute',
                  left: 2,
                  top: 2,
                  width: 34,
                  height: 30,
                  cursor: 'pointer',
                  border: activeSlot === 'foreground' ? '2px solid var(--accent)' : '1px solid var(--bevel-shadow)',
                  boxShadow: '1px 1px 2px rgba(0,0,0,0.45)',
                  ...renderSlotPreview(materials.foreground),
                }}
              />
              {/* Swap button */}
              <button
                type="button"
                title="Swap Foreground & Background (X)"
                onClick={() =>
                  onChange({
                    ...materials,
                    foreground: { ...materials.background },
                    background: { ...materials.foreground },
                  })
                }
                style={{
                  position: 'absolute',
                  right: 2,
                  top: 0,
                  fontSize: 11,
                  padding: '0 3px',
                  background: 'var(--bg-chrome)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--bevel-dark)',
                  cursor: 'pointer',
                }}
              >
                ⇄
              </button>
              {/* Default B/W button */}
              <button
                type="button"
                title="Reset Black / White"
                onClick={() =>
                  onChange({
                    ...materials,
                    foreground: { ...materials.foreground, type: 'color', color: '#000000' },
                    background: { ...materials.background, type: 'color', color: '#ffffff' },
                  })
                }
                style={{
                  position: 'absolute',
                  left: 2,
                  bottom: 0,
                  fontSize: 9,
                  padding: '0 3px',
                  background: 'var(--bg-chrome)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--bevel-dark)',
                  cursor: 'pointer',
                }}
              >
                B/W
              </button>
            </div>

            {/* Active Slot Details */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontWeight: 700, fontSize: 10.5 }}>
                {activeSlot === 'foreground' ? 'Foreground / Stroke' : 'Background / Fill'}
              </div>
              <div style={{ display: 'flex', gap: 2 }}>
                {(['color', 'gradient', 'pattern', 'none'] as MaterialStyleType[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`psp-btn ${slot.type === st ? 'active' : ''}`}
                    title={
                      st === 'color'
                        ? 'Solid Color material'
                        : st === 'gradient'
                          ? 'Linear Gradient material'
                          : st === 'pattern'
                            ? 'Repeating Texture Pattern material'
                            : 'Transparent / No fill or stroke'
                    }
                    style={{ padding: '1px 4px', fontSize: 9.5, flex: 1 }}
                    onClick={() => updateSlot({ type: st })}
                  >
                    {st === 'color' ? 'Col' : st === 'gradient' ? 'Grad' : st === 'pattern' ? 'Pat' : 'None'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <input
                  type="color"
                  title="Open system color picker for the active swatch"
                  value={slot.color}
                  onChange={(e) => updateSlot({ color: e.target.value, type: slot.type === 'none' ? 'color' : slot.type })}
                  style={{ width: 24, height: 18, padding: 0, border: '1px solid var(--bevel-shadow)' }}
                />
                <input
                  type="text"
                  className="psp-input"
                  title="Enter exact 6-digit hexadecimal RGB color code (e.g. #102A72)"
                  value={slot.color.toUpperCase()}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (/^#[0-9a-fA-F]{6}$/.test(v)) updateSlot({ color: v });
                  }}
                  style={{ width: 64, fontFamily: 'monospace', fontSize: 10.5 }}
                />
                <span
                  style={{ fontSize: 9.5, color: 'var(--text-muted)' }}
                  title="Red, Green, Blue channel values (0–255)"
                >
                  {r},{g},{b}
                </span>
              </div>
            </div>
          </div>

          {slot.type === 'pattern' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span>Pattern:</span>
              <select
                className="psp-select"
                title="Choose repeating retro tile pattern for fills and shapes"
                style={{ flex: 1 }}
                value={slot.patternId}
                onChange={(e) => updateSlot({ patternId: e.target.value })}
              >
                {PATTERN_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {slot.type === 'gradient' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                type="color"
                title="Gradient start color"
                value={slot.gradientColors[0]}
                onChange={(e) => updateSlot({ gradientColors: [e.target.value, slot.gradientColors[1]] })}
                style={{ width: 22, height: 18 }}
              />
              <span>→</span>
              <input
                type="color"
                title="Gradient end color"
                value={slot.gradientColors[1]}
                onChange={(e) => updateSlot({ gradientColors: [slot.gradientColors[0], e.target.value] })}
                style={{ width: 22, height: 18 }}
              />
              <span style={{ marginLeft: 4 }}>Angle:</span>
              <NumericInput
                title="Gradient direction angle in degrees (0°–360°)"
                min={-360}
                max={360}
                allowNegative
                fallback={0}
                value={slot.gradientAngle}
                onChange={(v) => updateSlot({ gradientAngle: v })}
                style={{ width: 42 }}
              />
              <span>°</span>
            </div>
          )}

          {/* Classic 24-Color Quick Swatches */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 2 }}>
            {CLASSIC_SWATCHES.map((hex) => (
              <div
                key={hex}
                title={`Left-click FG, Right-click BG (${hex})`}
                onClick={() => updateSlot({ color: hex, type: 'color' })}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const otherSlot = activeSlot === 'foreground' ? 'background' : 'foreground';
                  onChange({
                    ...materials,
                    [otherSlot]: { ...materials[otherSlot], color: hex, type: 'color' },
                  });
                }}
                style={{
                  height: 13,
                  background: hex,
                  border: '1px solid var(--bevel-shadow)',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
    </div>
  );
};
