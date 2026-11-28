import React, { useRef } from 'react';
import { AiProviderConfig, DetectedObjectSegment, EditorDocument, MaterialState, ToolId, ToolSettings } from '../types/editor';
import { CanvasViewport, CursorSampleInfo } from './CanvasViewport';
import { CropBoxRect } from './ToolOptionsBar';

interface MDIWorkspaceProps {
  documents: EditorDocument[];
  activeDocId: string | null;
  windowMode: 'mdi' | 'tabbed';
  renderVersion: number;
  activeTool: ToolId;
  aiProviderConfig?: AiProviderConfig;
  settings: ToolSettings;
  materials: MaterialState;
  showRulers: boolean;
  showGrid: boolean;
  gridSize: number;
  cropBox: CropBoxRect | null;
  onCropBoxChange: (box: CropBoxRect | null) => void;
  onSelectDoc: (id: string) => void;
  onCloseDoc: (id: string) => void;
  onUpdateMdiRect: (id: string, patch: Partial<EditorDocument['mdiRect']>) => void;
  onCursorMove: (info: CursorSampleInfo | null) => void;
  onSampleColor: (hex: string, target: 'foreground' | 'background') => void;
  onCommitCanvasEdit: (label: string) => void;
  onUpdateDocLive: (docId: string, updater: (d: EditorDocument) => void, bumpRender?: boolean) => void;
  onUpdateToolSettings?: (patch: Partial<ToolSettings>) => void;
  onRequestTextInput: (x: number, y: number) => void;
  onDropFiles: (files: FileList) => void;
  onNewDoc: () => void;
  onOpenFile: () => void;
  onOpenRecentPath?: (filePath: string) => void;
  recentFiles?: string[];
  onOpenSample: () => void;
  onOpenSwarmGenerate: () => void;
  swarmConnected?: boolean;
  warpCommand?: { kind: 'apply' | 'cancel'; seq: number } | null;
  onWarpSessionChange?: (active: boolean) => void;
  objectOverlayEnabled?: boolean;
  objectTagsAlwaysOn?: boolean;
  onClickDetectedObject?: (docId: string, seg: DetectedObjectSegment, additive: boolean, subtract: boolean) => void;
}

export const MDIWorkspace: React.FC<MDIWorkspaceProps> = ({
  documents,
  activeDocId,
  windowMode,
  renderVersion,
  activeTool,
  aiProviderConfig,
  settings,
  materials,
  showRulers,
  showGrid,
  gridSize,
  cropBox,
  onCropBoxChange,
  onSelectDoc,
  onCloseDoc,
  onUpdateMdiRect,
  onCursorMove,
  onSampleColor,
  onCommitCanvasEdit,
  onUpdateDocLive,
  onUpdateToolSettings,
  onRequestTextInput,
  onDropFiles,
  onNewDoc,
  onOpenFile,
  onOpenRecentPath,
  recentFiles = [],
  onOpenSample,
  onOpenSwarmGenerate,
  swarmConnected = false,
  warpCommand,
  onWarpSessionChange,
  objectOverlayEnabled = false,
  objectTagsAlwaysOn = false,
  onClickDetectedObject,
}) => {
  const dragStateRef = useRef<{
    kind: 'move' | 'resize';
    docId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const startMdiDrag = (e: React.PointerEvent, doc: EditorDocument, kind: 'move' | 'resize') => {
    if (doc.mdiRect.maximized) return;
    e.stopPropagation();
    onSelectDoc(doc.id);
    dragStateRef.current = {
      kind,
      docId: doc.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: doc.mdiRect.x,
      origY: doc.mdiRect.y,
      origW: doc.mdiRect.width,
      origH: doc.mdiRect.height,
    };

    const onMove = (ev: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dx = ev.clientX - ds.startX;
      const dy = ev.clientY - ds.startY;
      if (ds.kind === 'move') {
        onUpdateMdiRect(ds.docId, { x: Math.max(-200, ds.origX + dx), y: Math.max(0, ds.origY + dy) });
      } else {
        onUpdateMdiRect(ds.docId, {
          width: Math.max(300, ds.origW + dx),
          height: Math.max(220, ds.origH + dy),
        });
      }
    };
    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const activeDoc = documents.find((d) => d.id === activeDocId) || documents[0] || null;
  const minimizedDocs = documents.filter((d) => d.mdiRect.minimized);

  return (
    <div
      className="psp-workspace"
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Startup Create New / Open Existing Menu */}
      {documents.length === 0 && (
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div className="psp-modal-window" style={{ width: 420 }}>
            <div className="psp-modal-titlebar">
              <span>Start — Create New or Open Existing</span>
            </div>
            <div className="psp-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)' }}>HiveBrush Photo Studio</div>
                <div style={{ color: 'var(--text-muted)', marginTop: 3 }}>
                  Create a new canvas, open an existing image or project, generate with SwarmUI, or drag &amp; drop files anywhere here:
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button
                  type="button"
                  className="psp-btn psp-btn-primary"
                  style={{ padding: '6px 10px', fontWeight: 700 }}
                  title="Create a new blank canvas with custom dimensions and background (Ctrl+N)"
                  onClick={onNewDoc}
                >
                  New Image... (Ctrl+N)
                </button>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ padding: '6px 10px', fontWeight: 700 }}
                  title="Open an existing PNG, JPG, WebP, BMP, or .hivebrush file from disk (Ctrl+O)"
                  onClick={onOpenFile}
                >
                  Open Existing... (Ctrl+O)
                </button>
                <button
                  type="button"
                  className="psp-btn"
                  disabled={aiProviderConfig?.id === 'swarm' && !swarmConnected}
                  style={{
                    padding: '5px 8px',
                    background:
                      aiProviderConfig?.id !== 'swarm' || swarmConnected
                        ? `linear-gradient(90deg, ${aiProviderConfig?.gradStart || '#4b1a8a'}, ${aiProviderConfig?.gradMid || '#7a28cb'}, ${aiProviderConfig?.gradEnd || '#9d5df0'})`
                        : undefined,
                    color: aiProviderConfig?.id !== 'swarm' || swarmConnected ? '#ffffff' : undefined,
                    fontWeight: 700,
                    opacity: aiProviderConfig?.id !== 'swarm' || swarmConnected ? 1 : 0.55,
                  }}
                  title={
                    aiProviderConfig?.id === 'swarm'
                      ? swarmConnected
                        ? 'Generate a brand-new image with local SwarmUI (512×512 to 2048×2048)'
                        : 'SwarmUI is not connected — start SwarmUI and click Refresh in Models & LoRAs'
                      : `Generate a brand-new image with ${aiProviderConfig?.label || 'AI'}`
                  }
                  onClick={onOpenSwarmGenerate}
                >
                  {aiProviderConfig?.shortLabel || 'SwarmUI'} Generate
                </button>
                <button
                  type="button"
                  className="psp-btn"
                  style={{ padding: '5px 8px' }}
                  title="Open the built-in multi-layer Alpine Sunset example scene"
                  onClick={onOpenSample}
                >
                  Open Example Scene
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabbed Mode */}
      {documents.length > 0 && windowMode === 'tabbed' && activeDoc && (
        <>
          <div className="psp-tabbar">
            {documents.map((d) => (
              <div
                key={d.id}
                className={`psp-tab ${d.id === activeDoc.id ? 'active' : ''}`}
                onClick={() => onSelectDoc(d.id)}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {d.name}
                  {d.dirty ? ' *' : ''} ({Math.round(d.zoom * 100)}%)
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseDoc(d.id);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: '0 2px',
                    fontSize: 10,
                  }}
                  title="Close Document"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <CanvasViewport
            doc={activeDoc}
            renderVersion={renderVersion}
            activeTool={activeTool}
          aiProviderConfig={aiProviderConfig}
            settings={settings}
            materials={materials}
            showRulers={showRulers}
            showGrid={showGrid}
            gridSize={gridSize}
            cropBox={cropBox}
            onCropBoxChange={onCropBoxChange}
            onCursorMove={onCursorMove}
            onSampleColor={onSampleColor}
            onCommitCanvasEdit={onCommitCanvasEdit}
            onUpdateDocLive={(updater, bump) => onUpdateDocLive(activeDoc.id, updater, bump)}
            onUpdateToolSettings={onUpdateToolSettings}
            onRequestTextInput={onRequestTextInput}
            warpCommand={warpCommand}
            onWarpSessionChange={onWarpSessionChange}
            objectOverlayEnabled={objectOverlayEnabled}
            objectTagsAlwaysOn={objectTagsAlwaysOn}
            onClickDetectedObject={(seg, add, sub) => onClickDetectedObject?.(activeDoc.id, seg, add, sub)}
          />
        </>
      )}

      {/* Authentic Classic PSP 8 MDI Floating Windows Mode */}
      {documents.length > 0 && windowMode === 'mdi' && (
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          {documents.map((doc) => {
            if (doc.mdiRect.minimized) return null;
            const isActive = doc.id === activeDoc?.id;
            return (
              <div
                key={doc.id}
                className={`psp-mdi-window ${isActive ? 'active' : ''} ${doc.mdiRect.maximized ? 'maximized' : ''}`}
                style={{
                  left: doc.mdiRect.x,
                  top: doc.mdiRect.y,
                  width: doc.mdiRect.width,
                  height: doc.mdiRect.height,
                  zIndex: doc.mdiRect.zIndex,
                }}
                onMouseDown={() => {
                  if (!isActive) onSelectDoc(doc.id);
                }}
              >
                <div
                  className="psp-mdi-titlebar"
                  onPointerDown={(e) => startMdiDrag(e, doc, 'move')}
                  onDoubleClick={() => onUpdateMdiRect(doc.id, { maximized: !doc.mdiRect.maximized })}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {doc.name}
                    {doc.dirty ? ' *' : ''} @ {Math.round(doc.zoom * 100)}% ({doc.width}×{doc.height})
                  </span>
                  <div style={{ display: 'flex', gap: 2 }} onPointerDown={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="psp-win-btn"
                      title="Minimize"
                      onClick={() => onUpdateMdiRect(doc.id, { minimized: true })}
                    >
                      _
                    </button>
                    <button
                      type="button"
                      className="psp-win-btn"
                      title={doc.mdiRect.maximized ? 'Restore Window' : 'Maximize Window'}
                      onClick={() => onUpdateMdiRect(doc.id, { maximized: !doc.mdiRect.maximized })}
                    >
                      {doc.mdiRect.maximized ? '❐' : '□'}
                    </button>
                    <button
                      type="button"
                      className="psp-win-btn close"
                      title="Close Image"
                      onClick={() => onCloseDoc(doc.id)}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <CanvasViewport
                  doc={doc}
                  renderVersion={renderVersion}
                  activeTool={activeTool}
          aiProviderConfig={aiProviderConfig}
                  settings={settings}
                  materials={materials}
                  showRulers={showRulers}
                  showGrid={showGrid}
                  gridSize={gridSize}
                  cropBox={isActive ? cropBox : null}
                  onCropBoxChange={onCropBoxChange}
                  onCursorMove={isActive ? onCursorMove : () => {}}
                  onSampleColor={onSampleColor}
                  onCommitCanvasEdit={onCommitCanvasEdit}
                  onUpdateDocLive={(updater, bump) => onUpdateDocLive(doc.id, updater, bump)}
                  onUpdateToolSettings={onUpdateToolSettings}
                  onRequestTextInput={onRequestTextInput}
                  warpCommand={isActive ? warpCommand : null}
                  onWarpSessionChange={isActive ? onWarpSessionChange : undefined}
                  objectOverlayEnabled={isActive ? objectOverlayEnabled : false}
                  objectTagsAlwaysOn={isActive ? objectTagsAlwaysOn : false}
                  onClickDetectedObject={(seg, add, sub) => onClickDetectedObject?.(doc.id, seg, add, sub)}
                />

                {!doc.mdiRect.maximized && (
                  <div
                    onPointerDown={(e) => startMdiDrag(e, doc, 'resize')}
                    title="Drag to resize window"
                    style={{
                      position: 'absolute',
                      right: 0,
                      bottom: 0,
                      width: 14,
                      height: 14,
                      cursor: 'nwse-resize',
                      background:
                        'linear-gradient(135deg, transparent 45%, var(--bevel-dark) 46%, var(--bevel-dark) 54%, transparent 55%, transparent 72%, var(--bevel-dark) 73%, var(--bevel-dark) 82%, transparent 83%)',
                    }}
                  />
                )}
              </div>
            );
          })}

          {/* Minimized Classic MDI Window Dock */}
          {minimizedDocs.length > 0 && (
            <div
              style={{
                position: 'absolute',
                left: 6,
                bottom: 6,
                display: 'flex',
                gap: 4,
                zIndex: 999,
              }}
            >
              {minimizedDocs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="psp-btn"
                  style={{ fontWeight: 700 }}
                  onClick={() => {
                    onUpdateMdiRect(d.id, { minimized: false });
                    onSelectDoc(d.id);
                  }}
                >
                  ❐ {d.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
