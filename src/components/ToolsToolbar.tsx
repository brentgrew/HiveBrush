import React, { useEffect, useRef, useState } from 'react';
import {
  Bandage,
  Brush,
  Circle,
  Crop,
  Droplet,
  Eraser,
  Eye,
  Hand,
  Lasso,
  MousePointer2,
  PaintBucket,
  Pencil,
  Pipette,
  Replace,
  Search,
  Shapes,
  Sparkles,
  SprayCan,
  SquareDashed,
  Stamp,
  Sun,
  Type,
  Wand2,
  Waves,
  Blend,
  Contrast,
  Fingerprint,
  Spline,
  Trash2,
} from 'lucide-react';
import { ToolId } from '../types/editor';

interface ToolItem {
  id: ToolId;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
}

interface ToolSlot {
  groupId: string;
  items: ToolItem[];
  highlight?: boolean;
}

const TOOL_SLOTS: ToolSlot[] = [
  {
    groupId: 'nav',
    items: [
      { id: 'pan', label: 'Pan / Hand Tool', shortcut: 'H', icon: <Hand size={14} /> },
      { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: <Search size={14} /> },
    ],
  },
  {
    groupId: 'pick',
    items: [{ id: 'pick', label: 'Pick / Move Layer Tool', shortcut: 'M', icon: <MousePointer2 size={14} /> }],
  },
  {
    groupId: 'crop',
    items: [{ id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: <Crop size={14} /> }],
  },
  {
    groupId: 'select',
    items: [
      { id: 'select-rect', label: 'Rectangle Selection', shortcut: 'S', icon: <SquareDashed size={14} /> },
      { id: 'select-ellipse', label: 'Ellipse Selection', icon: <Circle size={14} strokeDasharray="3 2" /> },
      { id: 'select-lasso', label: 'Freehand Lasso Selection', shortcut: 'L', icon: <Lasso size={14} /> },
      { id: 'select-poly', label: 'Point-to-Point Lasso', icon: <Spline size={14} /> },
      { id: 'magic-wand', label: 'Magic Wand Selection', shortcut: 'W', icon: <Wand2 size={14} /> },
    ],
  },
  {
    groupId: 'dropper',
    items: [{ id: 'dropper', label: 'Dropper (Eyedropper)', shortcut: 'E', icon: <Pipette size={14} /> }],
  },
  {
    groupId: 'paint',
    items: [
      { id: 'brush', label: 'Paint Brush', shortcut: 'B', icon: <Brush size={14} /> },
      { id: 'airbrush', label: 'Airbrush', icon: <SprayCan size={14} /> },
      { id: 'pencil', label: 'Pixel Pencil (1px Crisp)', icon: <Pencil size={14} /> },
      { id: 'color-replacer', label: 'Color Replacer', icon: <Replace size={14} /> },
    ],
  },
  {
    groupId: 'warp',
    items: [
      {
        id: 'warp',
        label: 'Warp Brush (Push / Contract / Expand / Twirl / Noise / Iron Out / Unwarp)',
        shortcut: 'Q',
        icon: <Waves size={14} />,
      },
    ],
  },
  {
    groupId: 'clone',
    items: [{ id: 'clone', label: 'Clone Brush (Right-click sets source)', shortcut: 'R', icon: <Stamp size={14} /> }],
  },
  {
    groupId: 'scratch-remover',
    items: [
      {
        id: 'scratch-remover',
        label: 'Scratch Remover Tool (Click & drag along scratch)',
        shortcut: 'K',
        icon: <Bandage size={14} />,
      },
    ],
  },
  {
    groupId: 'retouch',
    items: [
      { id: 'lighten-darken', label: 'Lighten / Darken Brush', icon: <Sun size={14} /> },
      { id: 'dodge-burn', label: 'Dodge / Burn Brush', icon: <Sun size={14} /> },
      { id: 'soften-sharpen', label: 'Soften / Sharpen Brush', icon: <Droplet size={14} /> },
      { id: 'smudge', label: 'Smudge Brush', icon: <Fingerprint size={14} /> },
      { id: 'saturation', label: 'Saturation Up/Down Brush', icon: <Contrast size={14} /> },
      { id: 'red-eye', label: 'Red-Eye Removal Brush', icon: <Eye size={14} /> },
    ],
  },
  {
    groupId: 'eraser',
    items: [
      { id: 'eraser', label: 'Eraser Tool', shortcut: 'X', icon: <Eraser size={14} /> },
      { id: 'bg-eraser', label: 'Background Eraser (Smart Color)', icon: <Trash2 size={14} /> },
    ],
  },
  {
    groupId: 'fill',
    items: [
      { id: 'fill', label: 'Flood Fill Tool', shortcut: 'F', icon: <PaintBucket size={14} /> },
      { id: 'gradient', label: 'Interactive Gradient Tool', shortcut: 'G', icon: <Blend size={14} /> },
    ],
  },
  {
    groupId: 'text',
    items: [{ id: 'text', label: 'Text Tool', shortcut: 'T', icon: <Type size={14} /> }],
  },
  {
    groupId: 'shape',
    items: [{ id: 'shape', label: 'Preset Shapes & Line Tool', shortcut: 'U', icon: <Shapes size={14} /> }],
  },
  {
    groupId: 'ai',
    highlight: true,
    items: [{ id: 'ai-mask', label: 'White Inpaint Mask Brush (SwarmUI)', shortcut: 'I', icon: <Sparkles size={14} /> }],
  },
];

interface ToolsToolbarProps {
  activeTool: ToolId;
  orientation?: 'horizontal' | 'vertical';
  onSelectTool: (t: ToolId) => void;
}

export const ToolsToolbar: React.FC<ToolsToolbarProps> = ({
  activeTool,
  orientation = 'horizontal',
  onSelectTool,
}) => {
  const [activePerGroup, setActivePerGroup] = useState<Record<string, ToolId>>({
    nav: 'pan',
    select: 'select-rect',
    paint: 'brush',
    retouch: 'dodge-burn',
    eraser: 'eraser',
    fill: 'fill',
  });
  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; left: number; top: number } | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const holdTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // Sync displayed icon when activeTool changes via keyboard shortcut
    for (const slot of TOOL_SLOTS) {
      if (slot.items.some((i) => i.id === activeTool)) {
        setActivePerGroup((prev) =>
          prev[slot.groupId] === activeTool ? prev : { ...prev, [slot.groupId]: activeTool }
        );
        break;
      }
    }
  }, [activeTool]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        stripRef.current &&
        !stripRef.current.contains(target) &&
        (!flyoutRef.current || !flyoutRef.current.contains(target))
      ) {
        setOpenFlyout(null);
      }
    };
    const closeOnScrollOrResize = () => setOpenFlyout(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('resize', closeOnScrollOrResize);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('resize', closeOnScrollOrResize);
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  const isVertical = orientation === 'vertical';

  const openFlyoutForButton = (btnEl: HTMLElement, groupId: string, toggle = false) => {
    const rect = btnEl.getBoundingClientRect();
    const clampedLeft = isVertical
      ? Math.max(4, Math.min(window.innerWidth - 224, rect.right + 3))
      : Math.max(4, Math.min(window.innerWidth - 224, rect.left));
    const clampedTop = isVertical
      ? Math.max(4, Math.min(window.innerHeight - 190, rect.top))
      : Math.max(4, Math.min(window.innerHeight - 190, rect.bottom + 2));
    setOpenFlyout((prev) =>
      toggle && prev?.groupId === groupId
        ? null
        : { groupId, left: Math.round(clampedLeft), top: Math.round(clampedTop) }
    );
  };

  const currentFlyoutSlot = openFlyout
    ? TOOL_SLOTS.find((s) => s.groupId === openFlyout.groupId)
    : null;

  return (
    <div
      className="psp-tools-strip"
      ref={stripRef}
      style={{
        flexDirection: isVertical ? 'column' : 'row',
        width: isVertical ? 32 : '100%',
        minHeight: isVertical ? undefined : 28,
        borderTop: 'none',
        borderBottom: 'none',
        padding: isVertical ? '3px 2px' : '2px 4px',
      }}
    >
      {TOOL_SLOTS.map((slot) => {
        const shownId = activePerGroup[slot.groupId] || slot.items[0].id;
        const shownItem = slot.items.find((i) => i.id === shownId) || slot.items[0];
        const isGroupActive = slot.items.some((i) => i.id === activeTool);
        const hasFlyout = slot.items.length > 1;

        return (
          <React.Fragment key={slot.groupId}>
            {slot.groupId === 'ai' &&
              (isVertical ? <div className="psp-sep-h" style={{ width: 22 }} /> : <div className="psp-sep-v" />)}
            <button
              type="button"
              className={`psp-tool-btn ${isGroupActive ? 'active' : ''}`}
              style={{
                width: 26,
                height: 26,
                color: slot.highlight ? 'var(--ai-accent)' : undefined,
                background: slot.highlight && isGroupActive ? 'var(--ai-accent-soft)' : undefined,
              }}
              title={`${shownItem.label}${shownItem.shortcut ? ` (${shownItem.shortcut})` : ''}${
                hasFlyout ? ' — Click corner arrow, click active tool, hold, or right-click for more tools' : ''
              }`}
              onPointerDown={(e) => {
                if (!hasFlyout || e.button !== 0) return;
                const btnEl = e.currentTarget;
                if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
                holdTimerRef.current = window.setTimeout(() => {
                  onSelectTool(shownItem.id);
                  openFlyoutForButton(btnEl, slot.groupId, false);
                  holdTimerRef.current = null;
                }, 260);
              }}
              onPointerUp={() => {
                if (holdTimerRef.current) {
                  window.clearTimeout(holdTimerRef.current);
                  holdTimerRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (holdTimerRef.current) {
                  window.clearTimeout(holdTimerRef.current);
                  holdTimerRef.current = null;
                }
              }}
              onClick={(e) => {
                if (hasFlyout) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickedCornerArrow =
                    e.clientX >= rect.right - 10 && e.clientY >= rect.bottom - 10;
                  if (clickedCornerArrow || isGroupActive) {
                    if (!isGroupActive) onSelectTool(shownItem.id);
                    openFlyoutForButton(e.currentTarget, slot.groupId, true);
                    return;
                  }
                }
                onSelectTool(shownItem.id);
                setOpenFlyout(null);
              }}
              onContextMenu={(e) => {
                if (!hasFlyout) return;
                e.preventDefault();
                openFlyoutForButton(e.currentTarget, slot.groupId, false);
              }}
            >
              {shownItem.icon}
              {hasFlyout && <span className="psp-flyout-corner" />}
            </button>
          </React.Fragment>
        );
      })}

      {/* Fixed-Viewport Retro Flyout Submenu (never clipped by scroll containers or docked palettes!) */}
      {openFlyout && currentFlyoutSlot && (
        <div
          ref={flyoutRef}
          className="psp-dropdown"
          style={{
            position: 'fixed',
            left: openFlyout.left,
            top: openFlyout.top,
            minWidth: 204,
            zIndex: 2500,
          }}
        >
          {currentFlyoutSlot.items.map((item) => (
            <div
              key={item.id}
              className="psp-dropdown-item"
              title={`Select ${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}`}
              style={{
                paddingLeft: 8,
                fontWeight: activeTool === item.id ? 700 : 400,
              }}
              onClick={() => {
                setActivePerGroup((prev) => ({ ...prev, [currentFlyoutSlot.groupId]: item.id }));
                onSelectTool(item.id);
                setOpenFlyout(null);
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.shortcut && <span className="psp-dropdown-shortcut">{item.shortcut}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
