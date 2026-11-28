<p align="center">
  <img src="assets/hivebrush-logo.png" alt="HiveBrush Logo" width="160" />
</p>

<h1 align="center">HiveBrush Photo Studio</h1>

<p align="center">
  A classic Paint Shop Pro 8–inspired desktop raster photo editor and modular AI studio built with <strong>Electron</strong>, <strong>React</strong>, <strong>TypeScript</strong>, and <strong>Vite</strong>.
</p>

---

## Features

### Classic Raster Photo Editor
- **Non-Destructive Layers & Masks:** Full layer stack with blend modes, opacity, alpha lock, visibility toggles, and dedicated inpaint `Mask` & single `Generated` layers.
- **Precision Brush & Retouching Tools:**
  - Paint Brush, Pencil, Airbrush, Eraser, Flood Fill, Gradient, Preset Shapes, and Text Entry with exact hardness falloff and stroke-level opacity buffering (brush sizes up to `512px`).
  - **Warp Brush** (Push, Expand, Contract, Twirl CW/CCW, Noise, Iron Out, Unwarp) with live bilinear displacement-field rendering.
  - **Clone Brush** with real-time source-target tracking, **Lighten / Darken**, **Dodge / Burn**, **Smudge**, and **Scratch Remover**.
  - **Interactive Crop Tool** with 8 resize handles, drag-to-move, and live `W`/`H`/`X`/`Y` validation.
  - **Selection Tools** (Rectangle, Ellipse, Freehand Lasso, Polygonal Lasso, Magic Wand) with `Shift` (Add), `Ctrl` (Subtract), and Right-Click to clear.
- **Adjustments & Effects:** Levels, Curves, Brightness/Contrast, Hue/Saturation/Lightness, Unsharp Mask, Blur, Sharpen, Convolution Matrix, Kaleidoscope, Sunburst, and One-Step Photo Fix.
- **Classic MDI & Tabbed Workspace:** Dockable, collapsible, movable palettes (`Materials`, `Layers`, `Overview & Histogram`, `History`) with persistent window bounds, theme selection, and workspace layouts.

### Modular Multi-Provider AI Studio
- **Multi-Provider AI Switcher:** Switch between **SwarmUI (Local)**, **ComfyUI (Local)**, **Google Gemini (Nano Banana / Imagen)**, **OpenAI (GPT Image / DALL-E 3)**, **xAI Grok (Aurora)**, **Stability AI (SD3.5 / Ultra)**, and **Black Forest Labs (FLUX)**.
- **Per-Provider Themes & Settings:** Each AI provider has its own color theme (window title bars, progress bar, Generate button, and pulsing anti-aliased mask outline), dedicated settings dialog, and remembered open/closed window state.
- **Inpaint Mask Brush:** Per-stroke additive stacking opacity (visual overlay capped at 90% so the underlying image stays visible), automatic `Mask` layer creation, and smooth quadratic Bézier pulsing contour outline.
- **Models & LoRAs Manager:** Filter checkpoints and multi-LoRA stacks with custom weights and trigger phrases, plus model/LoRA-folder visibility checkboxes and extra local folder scanning.
- **Prompter Vault:** Built-in prompt manager with folders, search, AES-256-GCM password-locked folders, JSON import/export, and 1-click insert.
- **Batch & Generation History:** Current-session `64×64` thumbnail batch strip and persistent output-folder history with one-click disk deletion.

---

## Keyboard & Mouse Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+N` / `Ctrl+O` / `Ctrl+S` | New / Open / Save |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+V` / `Ctrl+E` | Paste As New Image / Paste As New Selection |
| `E` | Eyedropper (auto-reverts to previous tool after sampling) |
| `[` / `]` | Decrease / Increase brush size |
| `Shift` + Mouse Wheel (on canvas) | Adjust brush Size |
| `Ctrl` + Mouse Wheel (on canvas) | Adjust brush Opacity |
| `Alt` + Mouse Wheel (on canvas) | Adjust brush Hardness |
| Mouse Wheel (on canvas) | Cursor-anchored Zoom |
| `F3` / `F6` / `F8` / `F9` / `F10` | Toggle History / Materials / Layers / Overview / AI Generation |

---

## Development & Building

### Prerequisites
- **Node.js** 18+
- **npm** 9+
- Optional: A running local **SwarmUI** (`http://localhost:7801`) or **ComfyUI** (`http://127.0.0.1:8188`) server, or API keys for cloud providers.

### Install & Run
```bash
npm install
npm run dev
```

### Production Build
```bash
npm run build
```

### Launch Compiled Electron App
```bash
npx electron .
```

---

## License

MIT
