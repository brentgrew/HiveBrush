import React, { useEffect, useState } from 'react';
import { AiProviderConfig, ThemeId, THEMES } from '../types/editor';
import hiveBrushLogoUrl from '../assets/hivebrush-logo.png';

interface TitleBarProps {
  docName: string | null;
  docDirty: boolean;
  theme: ThemeId;
  aiProviderConfig: AiProviderConfig;
  swarmConnected: boolean;
  onOpenSwarmSettings: () => void;
  onRequestClose: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  docName,
  docDirty,
  theme,
  aiProviderConfig,
  swarmConnected,
  onOpenSwarmSettings,
  onRequestClose,
}) => {
  const [isMax, setIsMax] = useState(false);

  useEffect(() => {
    window.hivebrushAPI?.isMaximized().then(setIsMax).catch(() => {});
    const unsub = window.hivebrushAPI?.onMaximizedChanged(setIsMax);
    return () => unsub?.();
  }, []);

  const themeInfo = THEMES.find((t) => t.id === theme);
  const titleText = docName
    ? `HiveBrush - [${docName}${docDirty ? ' *' : ''}]`
    : 'HiveBrush — Professional Photo Editor';

  const handleDoubleClick = () => {
    window.hivebrushAPI?.maximizeToggle().then(setIsMax).catch(() => {});
  };

  return (
    <div className="psp-titlebar" onDoubleClick={handleDoubleClick}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <img
          src={hiveBrushLogoUrl}
          alt="HiveBrush"
          style={{ width: 16, height: 16, flexShrink: 0, display: 'block', borderRadius: 2, objectFit: 'contain' }}
        />
        <span
          style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          title="Drag title bar to move window; double-click to maximize or restore"
        >
          {titleText}
        </span>
      </div>

      <div className="psp-titlebar-controls">
        <button
          type="button"
          onClick={onOpenSwarmSettings}
          title={
            aiProviderConfig.id === 'swarm'
              ? swarmConnected
                ? 'SwarmUI Connected — click for settings'
                : 'Configure SwarmUI Server Connection'
              : `${aiProviderConfig.label} — click for settings`
          }
          style={{
            height: 16,
            padding: '0 6px',
            marginRight: 6,
            fontSize: 10,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            background:
              aiProviderConfig.id !== 'swarm' || swarmConnected
                ? `linear-gradient(90deg, ${aiProviderConfig.gradStart}, ${aiProviderConfig.gradEnd})`
                : 'rgba(0,0,0,0.34)',
            color: '#ffffff',
            border: '1px solid rgba(255,255,255,0.45)',
          }}
        >
          <span>
            {aiProviderConfig.id === 'swarm'
              ? swarmConnected
                ? '● SwarmUI Ready'
                : '○ SwarmUI Setup'
              : `● ${aiProviderConfig.shortLabel}`}
          </span>
        </button>

        <span
          title={`Current UI Theme: ${themeInfo?.label || theme} (${themeInfo?.description || ''})`}
          style={{
            fontSize: 10,
            opacity: 0.85,
            marginRight: 6,
            alignSelf: 'center',
            fontWeight: 400,
          }}
        >
          {themeInfo?.label}
        </span>

        {window.hivebrushAPI?.isElectron && (
          <>
            <button
              type="button"
              className="psp-win-btn"
              title="Minimize"
              onClick={() => window.hivebrushAPI?.minimize()}
            >
              _
            </button>
            <button
              type="button"
              className="psp-win-btn"
              title={isMax ? 'Restore' : 'Maximize'}
              onClick={() => window.hivebrushAPI?.maximizeToggle().then(setIsMax)}
            >
              {isMax ? '❐' : '□'}
            </button>
            <button
              type="button"
              className="psp-win-btn close"
              title="Close HiveBrush"
              onClick={onRequestClose}
            >
              ✕
            </button>
          </>
        )}
      </div>
    </div>
  );
};
