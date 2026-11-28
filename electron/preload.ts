import { contextBridge, ipcRenderer } from 'electron';

export interface OpenedFilePayload {
  filePath: string;
  name: string;
  ext: string;
  mimeType?: string;
  dataUrl?: string;
  textContent?: string;
}

export interface SwarmAssetInfo {
  name: string;
  title: string;
  architecture: string;
  modelClass: string;
  compatClass: string;
  standardWidth: number;
  standardHeight: number;
  triggerPhrase: string;
  description: string;
  loaded: boolean;
}

export interface SwarmExtraFolder {
  path: string;
  type: 'models' | 'loras';
  enabled: boolean;
}

export interface HiveBrushBridgeAPI {
  isElectron: boolean;
  minimize: () => Promise<void>;
  maximizeToggle: () => Promise<boolean>;
  close: () => Promise<void>;
  forceClose: () => Promise<void>;
  onCloseRequested: (cb: () => void) => () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizedChanged: (cb: (isMax: boolean) => void) => () => void;
  openFileDialog: () => Promise<OpenedFilePayload[] | null>;
  openFilePath: (filePath: string) => Promise<OpenedFilePayload>;
  saveFileDialog: (payload: {
    defaultName: string;
    format: 'hivebrush' | 'png' | 'jpg' | 'webp' | 'bmp';
    dataBase64?: string;
    textContent?: string;
  }) => Promise<{ filePath: string; name: string } | null>;
  writeDirectFile: (payload: {
    filePath: string;
    dataBase64?: string;
    textContent?: string;
  }) => Promise<{ ok: boolean; filePath: string }>;
  loadSettings: () => Promise<{
    theme: string;
    swarmUrl: string;
    swarmToken: string;
    swarmModel: string;
    swarmExcludedModels?: string[];
    swarmExcludedLoraFolders?: string[];
    swarmExtraFolders?: SwarmExtraFolder[];
    showRulers: boolean;
    showGrid: boolean;
    gridSize: number;
    windowMode: 'tabbed' | 'mdi';
    recentFiles: string[];
    hasLaunchedBefore?: boolean;
  }>;
  saveSettings: (partial: {
    theme?: string;
    swarmUrl?: string;
    swarmToken?: string;
    swarmModel?: string;
    swarmExcludedModels?: string[];
    swarmExcludedLoraFolders?: string[];
    swarmExtraFolders?: SwarmExtraFolder[];
    showRulers?: boolean;
    showGrid?: boolean;
    gridSize?: number;
    windowMode?: 'tabbed' | 'mdi';
    hasLaunchedBefore?: boolean;
  }) => Promise<{ ok: boolean }>;
  selectFolderDialog: (title?: string) => Promise<string | null>;
  swarmScanExtraFolders: (folders: SwarmExtraFolder[]) => Promise<{
    ok: boolean;
    models: SwarmAssetInfo[];
    loras: SwarmAssetInfo[];
  }>;
  swarmListAssets: (payload?: { serverUrl?: string; token?: string }) => Promise<{
    ok: boolean;
    serverUrl?: string;
    version?: string;
    models?: SwarmAssetInfo[];
    loras?: SwarmAssetInfo[];
    error?: string;
  }>;
  swarmGenerate: (payload: {
    serverUrl?: string;
    token?: string;
    params: Record<string, unknown>;
  }) => Promise<{
    ok: boolean;
    imageDataUrl?: string;
    savedImagePath?: string;
    modelUsed?: string;
    error?: string;
  }>;
  onSwarmProgress: (
    cb: (prog: {
      overallPercent: number;
      currentPercent: number;
      statusText?: string;
      previewDataUrl?: string;
    }) => void
  ) => () => void;
  swarmListOutputHistory: (limit?: number) => Promise<{
    ok: boolean;
    outputRoot: string;
    items: { filePath: string; name: string; mtimeMs: number; thumbDataUrl: string }[];
  }>;
  swarmDeleteOutputImage: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
}

const api: HiveBrushBridgeAPI = {
  isElectron: true,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximizeToggle: () => ipcRenderer.invoke('window:maximizeToggle'),
  close: () => ipcRenderer.invoke('window:close'),
  forceClose: () => ipcRenderer.invoke('window:forceClose'),
  onCloseRequested: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('window:close-requested', listener);
    return () => ipcRenderer.removeListener('window:close-requested', listener);
  },
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onMaximizedChanged: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, isMax: boolean) => cb(isMax);
    ipcRenderer.on('window:maximized-changed', listener);
    return () => ipcRenderer.removeListener('window:maximized-changed', listener);
  },
  openFileDialog: () => ipcRenderer.invoke('file:openDialog'),
  openFilePath: (filePath) => ipcRenderer.invoke('file:openPath', filePath),
  saveFileDialog: (payload) => ipcRenderer.invoke('file:saveDialog', payload),
  writeDirectFile: (payload) => ipcRenderer.invoke('file:writeDirect', payload),
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (partial) => ipcRenderer.invoke('settings:save', partial),
  selectFolderDialog: (title) => ipcRenderer.invoke('dialog:selectFolder', title),
  swarmScanExtraFolders: (folders) => ipcRenderer.invoke('swarm:scanExtraFolders', folders),
  swarmListAssets: (payload) => ipcRenderer.invoke('swarm:listAssets', payload),
  swarmGenerate: (payload) => ipcRenderer.invoke('swarm:generate', payload),
  onSwarmProgress: (cb) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      prog: { overallPercent: number; currentPercent: number; statusText?: string; previewDataUrl?: string }
    ) => cb(prog);
    ipcRenderer.on('swarm:progress', listener);
    return () => ipcRenderer.removeListener('swarm:progress', listener);
  },
  swarmListOutputHistory: (limit) => ipcRenderer.invoke('swarm:listOutputHistory', limit),
  swarmDeleteOutputImage: (filePath) => ipcRenderer.invoke('swarm:deleteOutputImage', filePath),
};

contextBridge.exposeInMainWorld('hivebrushAPI', api);
