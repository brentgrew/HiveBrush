import React, { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  fallback?: number;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Retro numeric input that NEVER fights the user while typing:
 * - Can be completely cleared to blank ("") or "-" while editing without snapping back to `min`
 * - Uses text + inputMode instead of native HTML5 `type="number"` so Chromium never pops up
 *   annoying native validation balloons ("Value must be less than or equal to...")
 * - Supports Up / Down arrow keys to step values cleanly
 * - Clamps to [min, max] ONLY when blurred or Enter is pressed (and live-syncs valid in-range numbers)
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
  fallback,
  allowDecimal = false,
  allowNegative = false,
  disabled = false,
  className = 'psp-input',
  style,
  title,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => String(value));

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const clampValue = (rawNum: number): number => {
    let v = rawNum;
    if (!allowDecimal) v = Math.round(v);
    if (min !== undefined && v < min) v = min;
    if (max !== undefined && v > max) v = max;
    if (allowDecimal) {
      const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 2;
      v = Number(v.toFixed(Math.max(2, decimals)));
    }
    return v;
  };

  const commitDraft = (rawText: string) => {
    const trimmed = rawText.trim();
    const parsed = Number(trimmed);
    const defaultVal = fallback !== undefined ? fallback : min !== undefined ? min : value;
    const finalVal =
      trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.' || !Number.isFinite(parsed)
        ? clampValue(defaultVal)
        : clampValue(parsed);
    setDraft(String(finalVal));
    if (finalVal !== value) {
      onChange(finalVal);
    }
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      disabled={disabled}
      className={className}
      style={style}
      title={title}
      value={focused ? draft : String(value)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(String(value));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const next = e.target.value;
        // Allow empty string and valid partial numeric characters while typing
        const pattern = allowDecimal
          ? allowNegative
            ? /^-?\d*\.?\d*$/
            : /^\d*\.?\d*$/
          : allowNegative
            ? /^-?\d*$/
            : /^\d*$/;
        if (!pattern.test(next)) return;
        setDraft(next);

        // If user typed a complete, in-bounds number, live-sync sliders/previews without modifying their text!
        if (next !== '' && next !== '-' && next !== '.' && next !== '-.') {
          const num = Number(next);
          if (Number.isFinite(num)) {
            const withinMin = min === undefined || num >= min;
            const withinMax = max === undefined || num <= max;
            if (withinMin && withinMax) {
              onChange(allowDecimal ? num : Math.round(num));
            }
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commitDraft(draft);
      }}
      onWheel={(e) => {
        if (disabled) return;
        const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
        if (delta === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const dir = delta < 0 ? 1 : -1;
        const cur = Number(focused ? draft : value);
        const base = Number.isFinite(cur) ? cur : value;
        const mult = e.shiftKey ? 10 : 1;
        const stepped = clampValue(base + dir * step * mult);
        setDraft(String(stepped));
        onChange(stepped);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commitDraft(draft);
          e.currentTarget.blur();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const cur = Number.isFinite(Number(draft)) && draft.trim() !== '' ? Number(draft) : value;
          const delta = e.key === 'ArrowUp' ? step : -step;
          const stepped = clampValue(cur + delta);
          setDraft(String(stepped));
          onChange(stepped);
        }
      }}
    />
  );
};
