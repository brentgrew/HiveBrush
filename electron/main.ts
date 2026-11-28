import { app, BrowserWindow, ipcMain, dialog, safeStorage, nativeImage, Menu, screen } from 'electron';
import * as path from 'path';
import * as fs from 'fs/promises';

let mainWindow: BrowserWindow | null = null;
let forceClosingWindow = false;

export interface SwarmExtraFolder {
  path: string;
  type: 'models' | 'loras';
  enabled: boolean;
}

interface StoredSettings {
  theme: string;
  swarmUrl: string;
  swarmTokenEncrypted?: string;
  swarmTokenPlain?: string;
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
  windowBounds?: {
    x?: number;
    y?: number;
    width: number;
    height: number;
    isMaximized?: boolean;
  };
}

const DEFAULT_SETTINGS: StoredSettings = {
  theme: 'classic',
  swarmUrl: 'http://localhost:7801',
  swarmModel: '',
  showRulers: true,
  showGrid: false,
  gridSize: 32,
  windowMode: 'mdi',
  recentFiles: [],
  hasLaunchedBefore: false,
};

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'hivebrush-settings.json');
}

async function readSettingsFile(): Promise<StoredSettings> {
  try {
    const raw = await fs.readFile(getSettingsPath(), 'utf-8');
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

async function writeSettingsFile(settings: StoredSettings): Promise<void> {
  await fs.mkdir(path.dirname(getSettingsPath()), { recursive: true });
  await fs.writeFile(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
}

function decryptSecret(encrypted?: string, plain?: string, envFallback = ''): string {
  if (encrypted && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
    } catch {
      // fall through
    }
  }
  if (plain) return plain;
  return envFallback;
}

function encryptSecret(secret: string): { encrypted?: string; plain?: string } {
  if (!secret) return { encrypted: undefined, plain: undefined };
  if (safeStorage.isEncryptionAvailable()) {
    try {
      return { encrypted: safeStorage.encryptString(secret).toString('base64'), plain: undefined };
    } catch {
      // fall through
    }
  }
  return { plain: secret, encrypted: undefined };
}

function decryptSwarmToken(settings: StoredSettings): string {
  return decryptSecret(settings.swarmTokenEncrypted, settings.swarmTokenPlain, process.env.SWARM_TOKEN || '');
}

async function createWindow(): Promise<void> {
  const iconPath = path.join(__dirname, '../assets/hivebrush.ico');
  const saved = await readSettingsFile();
  const wb = saved.windowBounds;
  let winWidth = Math.max(1024, Math.min(3840, Number(wb?.width) || 1480));
  let winHeight = Math.max(680, Math.min(2160, Number(wb?.height) || 920));
  let winX = typeof wb?.x === 'number' && Number.isFinite(wb.x) ? wb.x : undefined;
  let winY = typeof wb?.y === 'number' && Number.isFinite(wb.y) ? wb.y : undefined;

  // Ensure saved window position is still visible on a connected display
  if (winX !== undefined && winY !== undefined) {
    const displays = screen.getAllDisplays();
    const visibleOnAny = displays.some((d) => {
      const b = d.workArea;
      return winX! + 120 > b.x && winX! < b.x + b.width - 80 && winY! + 80 > b.y && winY! < b.y + b.height - 60;
    });
    if (!visibleOnAny) {
      winX = undefined;
      winY = undefined;
    }
  }

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    ...(winX !== undefined && winY !== undefined ? { x: winX, y: winY } : {}),
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    title: 'HiveBrush',
    icon: iconPath,
    backgroundColor: '#808080',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (wb?.isMaximized) {
    mainWindow.maximize();
  }

  let saveBoundsTimer: NodeJS.Timeout | null = null;
  const persistWindowBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const isMax = mainWindow.isMaximized();
    const bounds = isMax ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    readSettingsFile()
      .then((cur) =>
        writeSettingsFile({
          ...cur,
          windowBounds: {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            isMaximized: isMax,
          },
        })
      )
      .catch(() => {});
  };
  const schedulePersistBounds = () => {
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
    saveBoundsTimer = setTimeout(persistWindowBounds, 300);
  };

  mainWindow.on('move', schedulePersistBounds);
  mainWindow.on('resize', schedulePersistBounds);
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true);
    schedulePersistBounds();
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false);
    schedulePersistBounds();
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('close', (e) => {
    persistWindowBounds();
    if (!forceClosingWindow && mainWindow) {
      e.preventDefault();
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
        mainWindow.maximize();
      }
      if (!mainWindow.isVisible()) {
        mainWindow.show();
      }
      mainWindow.focus();
      mainWindow.webContents.send('window:close-requested');
    }
  });

  mainWindow.on('closed', () => {
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer);
    mainWindow = null;
    forceClosingWindow = false;
  });
}

// Enforce single instance — only 1 copy of HiveBrush can be open simultaneously
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Remove Electron's default menu so native Edit->Undo/Redo accelerators never swallow Ctrl+Z / Ctrl+Y
    Menu.setApplicationMenu(null);
    void createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Window controls
ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:maximizeToggle', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  } else {
    mainWindow.maximize();
    return true;
  }
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

ipcMain.handle('window:forceClose', () => {
  if (!mainWindow) return;
  forceClosingWindow = true;
  mainWindow.close();
});

ipcMain.handle('window:isMaximized', () => {
  return mainWindow?.isMaximized() ?? false;
});

// File Open / Save dialogs
ipcMain.handle('file:openDialog', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Image or HiveBrush Project',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'All Supported Images & Projects',
        extensions: ['hivebrush', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'],
      },
      { name: 'HiveBrush Layered Project (*.hivebrush)', extensions: ['hivebrush'] },
      { name: 'Images (*.png, *.jpg, *.webp, *.bmp, *.gif)', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'] },
    ],
  });

  if (result.canceled || result.filePaths.length === 0) return null;

  const files = await Promise.all(
    result.filePaths.map(async (filePath) => {
      const ext = path.extname(filePath).toLowerCase();
      const name = path.basename(filePath);
      if (ext === '.hivebrush') {
        const textContent = await fs.readFile(filePath, 'utf-8');
        return { filePath, name, ext, textContent };
      } else {
        const buffer = await fs.readFile(filePath);
        const mimeMap: Record<string, string> = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.gif': 'image/gif',
          '.bmp': 'image/bmp',
          '.svg': 'image/svg+xml',
        };
        const mimeType = mimeMap[ext] || 'image/png';
        return {
          filePath,
          name,
          ext,
          mimeType,
          dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
        };
      }
    })
  );

  // Save to recent files
  const settings = await readSettingsFile();
  const updatedRecent = [
    ...result.filePaths,
    ...settings.recentFiles.filter((p) => !result.filePaths.includes(p)),
  ].slice(0, 10);
  await writeSettingsFile({ ...settings, recentFiles: updatedRecent });

  return files;
});

ipcMain.handle('file:openPath', async (_event, filePath: string) => {
  const ext = path.extname(filePath).toLowerCase();
  const name = path.basename(filePath);
  if (ext === '.hivebrush') {
    const textContent = await fs.readFile(filePath, 'utf-8');
    return { filePath, name, ext, textContent };
  }
  const buffer = await fs.readFile(filePath);
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml',
  };
  const mimeType = mimeMap[ext] || 'image/png';
  return {
    filePath,
    name,
    ext,
    mimeType,
    dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
  };
});

ipcMain.handle(
  'file:saveDialog',
  async (
    _event,
    payload: {
      defaultName: string;
      format: 'hivebrush' | 'png' | 'jpg' | 'webp' | 'bmp';
      dataBase64?: string;
      textContent?: string;
    }
  ) => {
    if (!mainWindow) return null;

    const filterMap: Record<string, Electron.FileFilter[]> = {
      png: [{ name: 'PNG Image (*.png)', extensions: ['png'] }],
      jpg: [{ name: 'JPEG Image (*.jpg)', extensions: ['jpg', 'jpeg'] }],
      webp: [{ name: 'WebP Image (*.webp)', extensions: ['webp'] }],
      bmp: [{ name: 'Bitmap Image (*.bmp)', extensions: ['bmp'] }],
      hivebrush: [{ name: 'HiveBrush Layered Project (*.hivebrush)', extensions: ['hivebrush'] }],
    };

    const orderedFilters: Electron.FileFilter[] = [
      ...(filterMap[payload.format] || []),
      ...(['png', 'jpg', 'webp', 'bmp', 'hivebrush'] as const)
        .filter((f) => f !== payload.format)
        .flatMap((f) => filterMap[f]),
    ];

    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Image',
      defaultPath: payload.defaultName,
      filters: orderedFilters,
    });

    if (result.canceled || !result.filePath) return null;

    if (payload.textContent !== undefined) {
      await fs.writeFile(result.filePath, payload.textContent, 'utf-8');
    } else if (payload.dataBase64) {
      const cleanBase64 = payload.dataBase64.replace(/^data:[^;]+;base64,/, '');
      await fs.writeFile(result.filePath, Buffer.from(cleanBase64, 'base64'));
    }

    return {
      filePath: result.filePath,
      name: path.basename(result.filePath),
    };
  }
);

ipcMain.handle(
  'file:writeDirect',
  async (
    _event,
    payload: {
      filePath: string;
      dataBase64?: string;
      textContent?: string;
    }
  ) => {
    if (payload.textContent !== undefined) {
      await fs.writeFile(payload.filePath, payload.textContent, 'utf-8');
    } else if (payload.dataBase64) {
      const cleanBase64 = payload.dataBase64.replace(/^data:[^;]+;base64,/, '');
      await fs.writeFile(payload.filePath, Buffer.from(cleanBase64, 'base64'));
    }
    return { ok: true, filePath: payload.filePath };
  }
);

// Settings & SwarmUI Token
ipcMain.handle('settings:load', async () => {
  const settings = await readSettingsFile();
  const swarmToken = decryptSwarmToken(settings);
  return {
    theme: settings.theme,
    swarmUrl: settings.swarmUrl || 'http://localhost:7801',
    swarmToken,
    swarmModel: settings.swarmModel || '',
    swarmExcludedModels: Array.isArray(settings.swarmExcludedModels) ? settings.swarmExcludedModels : [],
    swarmExcludedLoraFolders: Array.isArray(settings.swarmExcludedLoraFolders) ? settings.swarmExcludedLoraFolders : [],
    swarmExtraFolders: Array.isArray(settings.swarmExtraFolders) ? settings.swarmExtraFolders : [],
    showRulers: settings.showRulers,
    showGrid: settings.showGrid,
    gridSize: settings.gridSize,
    windowMode: settings.windowMode,
    recentFiles: settings.recentFiles,
    hasLaunchedBefore: Boolean(settings.hasLaunchedBefore),
  };
});

ipcMain.handle(
  'settings:save',
  async (
    _event,
    partial: {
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
    }
  ) => {
    const current = await readSettingsFile();
    const next: StoredSettings = {
      ...current,
      ...(partial.theme !== undefined ? { theme: partial.theme } : {}),
      ...(partial.swarmUrl !== undefined ? { swarmUrl: partial.swarmUrl.trim() || 'http://localhost:7801' } : {}),
      ...(partial.swarmModel !== undefined ? { swarmModel: partial.swarmModel } : {}),
      ...(partial.swarmExcludedModels !== undefined ? { swarmExcludedModels: partial.swarmExcludedModels } : {}),
      ...(partial.swarmExcludedLoraFolders !== undefined
        ? { swarmExcludedLoraFolders: partial.swarmExcludedLoraFolders }
        : {}),
      ...(partial.swarmExtraFolders !== undefined ? { swarmExtraFolders: partial.swarmExtraFolders } : {}),
      ...(partial.showRulers !== undefined ? { showRulers: partial.showRulers } : {}),
      ...(partial.showGrid !== undefined ? { showGrid: partial.showGrid } : {}),
      ...(partial.gridSize !== undefined ? { gridSize: partial.gridSize } : {}),
      ...(partial.windowMode !== undefined ? { windowMode: partial.windowMode } : {}),
      ...(partial.hasLaunchedBefore !== undefined ? { hasLaunchedBefore: partial.hasLaunchedBefore } : {}),
    };
    if (partial.swarmToken !== undefined) {
      const enc = encryptSecret(partial.swarmToken.trim());
      next.swarmTokenEncrypted = enc.encrypted;
      next.swarmTokenPlain = enc.plain;
    }
    await writeSettingsFile(next);
    return { ok: true };
  }
);

ipcMain.handle('dialog:selectFolder', async (_event, title?: string) => {
  if (!mainWindow) return null;
  const res = await dialog.showOpenDialog(mainWindow, {
    title: title || 'Select Folder',
    properties: ['openDirectory'],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  return res.filePaths[0];
});

const MODEL_FILE_EXTS = new Set(['.safetensors', '.ckpt', '.gguf', '.pt', '.bin', '.pth']);

async function scanFolderForAssets(
  rootDir: string,
  subDir = '',
  depth = 0
): Promise<
  {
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
  }[]
> {
  if (depth > 4) return [];
  const results: {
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
  }[] = [];
  try {
    const dirPath = subDir ? path.join(rootDir, subDir) : rootDir;
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const rootLabel = path.basename(rootDir) || rootDir;
    for (const ent of entries) {
      if (ent.isDirectory()) {
        const nextSub = subDir ? `${subDir}/${ent.name}` : ent.name;
        const child = await scanFolderForAssets(rootDir, nextSub, depth + 1);
        results.push(...child);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!MODEL_FILE_EXTS.has(ext)) continue;
        const rel = subDir ? `${rootLabel}/${subDir}/${ent.name}` : `${rootLabel}/${ent.name}`;
        results.push({
          name: rel,
          title: ent.name,
          architecture: 'custom-folder',
          modelClass: 'custom-folder',
          compatClass: rootLabel,
          standardWidth: 1024,
          standardHeight: 1024,
          triggerPhrase: '',
          description: path.join(dirPath, ent.name),
          loaded: false,
        });
      }
    }
  } catch {
    // ignore unreadable directory
  }
  return results;
}

ipcMain.handle('swarm:scanExtraFolders', async (_event, folders: SwarmExtraFolder[]) => {
  const models: Awaited<ReturnType<typeof scanFolderForAssets>> = [];
  const loras: Awaited<ReturnType<typeof scanFolderForAssets>> = [];
  if (!Array.isArray(folders)) return { ok: true, models, loras };
  for (const f of folders) {
    if (!f || !f.enabled || !f.path) continue;
    const found = await scanFolderForAssets(f.path);
    if (f.type === 'models') models.push(...found);
    else loras.push(...found);
  }
  return { ok: true, models, loras };
});

// =========================================================================
// SwarmUI Local/LAN API Proxy (Read-only external client — never touches SwarmUI files)
// =========================================================================
const swarmSessionCache = new Map<string, string>();

function normalizeSwarmBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || 'http://localhost:7801').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

async function swarmPostJson(
  baseUrl: string,
  route: string,
  body: Record<string, unknown>,
  token?: string
): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Cookie'] = `swarm_token=${token}`;
  }
  const res = await fetch(`${baseUrl}/API/${route}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`SwarmUI returned HTTP ${res.status}: ${text.slice(0, 180)}`);
  }
  if (!res.ok && !json.error && !json.error_id) {
    throw new Error(`SwarmUI HTTP ${res.status}`);
  }
  return json;
}

async function getSwarmSession(baseUrl: string, token?: string, forceNew = false): Promise<{ sessionId: string; version?: string }> {
  const cacheKey = `${baseUrl}|${token || ''}`;
  if (!forceNew && swarmSessionCache.has(cacheKey)) {
    return { sessionId: swarmSessionCache.get(cacheKey)! };
  }
  const data = await swarmPostJson(baseUrl, 'GetNewSession', {}, token);
  if (data.error) {
    throw new Error(String(data.error));
  }
  const sessionId = String(data.session_id || '');
  if (!sessionId) {
    throw new Error('SwarmUI did not return a session_id. Verify SwarmUI is running and auth token is valid.');
  }
  swarmSessionCache.set(cacheKey, sessionId);
  return { sessionId, version: data.version ? String(data.version) : undefined };
}

async function callSwarmWithSession(
  baseUrl: string,
  route: string,
  payload: Record<string, unknown>,
  token?: string
): Promise<Record<string, unknown>> {
  const { sessionId } = await getSwarmSession(baseUrl, token, false);
  let res = await swarmPostJson(baseUrl, route, { ...payload, session_id: sessionId }, token);
  if (res.error_id === 'invalid_session_id') {
    const fresh = await getSwarmSession(baseUrl, token, true);
    res = await swarmPostJson(baseUrl, route, { ...payload, session_id: fresh.sessionId }, token);
  }
  return res;
}

ipcMain.handle(
  'swarm:listAssets',
  async (_event, payload?: { serverUrl?: string; token?: string }) => {
    const settings = await readSettingsFile();
    const baseUrl = normalizeSwarmBaseUrl(payload?.serverUrl || settings.swarmUrl);
    const token = payload?.token !== undefined ? payload.token.trim() : decryptSwarmToken(settings);

    try {
      const sess = await getSwarmSession(baseUrl, token, true);
      const [modelsRes, lorasRes] = await Promise.all([
        callSwarmWithSession(
          baseUrl,
          'ListModels',
          { path: '', depth: 10, subtype: 'Stable-Diffusion', sortBy: 'Name', allowRemote: true, dataImages: false },
          token
        ),
        callSwarmWithSession(
          baseUrl,
          'ListModels',
          { path: '', depth: 10, subtype: 'LoRA', sortBy: 'Name', allowRemote: true, dataImages: false },
          token
        ),
      ]);

      if (modelsRes.error) return { ok: false, error: String(modelsRes.error) };

      const mapAsset = (f: Record<string, unknown>) => ({
        name: String(f.name || ''),
        title: String(f.title || f.name || ''),
        architecture: String(f.architecture || ''),
        modelClass: String(f.class || ''),
        compatClass: String(f.compat_class || ''),
        standardWidth: Number(f.standard_width || 0),
        standardHeight: Number(f.standard_height || 0),
        triggerPhrase: String(f.trigger_phrase || ''),
        description: String(f.description || ''),
        loaded: Boolean(f.loaded),
      });

      const models = Array.isArray(modelsRes.files)
        ? (modelsRes.files as Record<string, unknown>[]).map(mapAsset).filter((m) => m.name)
        : [];
      const loras = Array.isArray(lorasRes.files)
        ? (lorasRes.files as Record<string, unknown>[]).map(mapAsset).filter((l) => l.name)
        : [];

      return {
        ok: true,
        serverUrl: baseUrl,
        version: sess.version || '',
        models,
        loras,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        error: `Could not connect to SwarmUI at ${baseUrl}: ${msg}`,
      };
    }
  }
);

const SWARM_HIVEBRUSH_OUTPATH =
  'HiveBrush/[year]-[month]-[day]/[hour][minute][request_time_inc]-[prompt]-[model]';

function encodeSwarmUrlPath(rawPath: string): string {
  return rawPath
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join('/');
}

async function callSwarmGenerateWS(
  baseUrl: string,
  sessionId: string,
  fullParams: Record<string, unknown>,
  token: string,
  onProgress: (prog: {
    overallPercent: number;
    currentPercent: number;
    statusText?: string;
    previewDataUrl?: string;
  }) => void
): Promise<{ ok: boolean; rawImage?: string; error?: string; invalidSession?: boolean }> {
  const WSImpl = (globalThis as unknown as { WebSocket?: typeof WebSocket }).WebSocket;
  if (!WSImpl) {
    return { ok: false, error: 'WebSocket unavailable' };
  }

  const wsUrl = baseUrl.replace(/^http/i, 'ws') + '/API/GenerateText2ImageWS';
  return new Promise((resolve) => {
    let settled = false;
    let gotImage: string | undefined;
    const finish = (res: { ok: boolean; rawImage?: string; error?: string; invalidSession?: boolean }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    let ws: WebSocket;
    try {
      // Pass Cookie header if SwarmUI auth token is configured (supported by Node 22 undici WebSocket)
      ws = token
        ? new (WSImpl as unknown as new (u: string, opts?: unknown) => WebSocket)(wsUrl, {
            headers: { Cookie: `swarm_token=${token}` },
          })
        : new WSImpl(wsUrl);
    } catch (err) {
      finish({ ok: false, error: err instanceof Error ? err.message : String(err) });
      return;
    }

    ws.onopen = () => {
      try {
        onProgress({ overallPercent: 0.02, currentPercent: 0, statusText: 'Queued on SwarmUI...' });
        ws.send(JSON.stringify({ ...fullParams, session_id: sessionId }));
      } catch (err) {
        finish({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    };

    ws.onmessage = (ev) => {
      try {
        const text = typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data as ArrayBuffer).toString('utf-8');
        const msg = JSON.parse(text) as Record<string, unknown>;

        if (msg.error_id === 'invalid_session_id') {
          try { ws.close(); } catch { /* ignore */ }
          finish({ ok: false, invalidSession: true, error: String(msg.error || 'Invalid session') });
          return;
        }
        if (msg.error) {
          try { ws.close(); } catch { /* ignore */ }
          finish({ ok: false, error: String(msg.error) });
          return;
        }

        if (msg.status && typeof msg.status === 'object') {
          const st = msg.status as Record<string, unknown>;
          if (Number(st.loading_models || 0) > 0) {
            onProgress({ overallPercent: 0.05, currentPercent: 0, statusText: 'Loading model into VRAM...' });
          } else if (Number(st.waiting_gens || 0) > 0 && Number(st.live_gens || 0) === 0) {
            onProgress({ overallPercent: 0.03, currentPercent: 0, statusText: 'Waiting in SwarmUI queue...' });
          }
        }

        if (msg.gen_progress && typeof msg.gen_progress === 'object') {
          const gp = msg.gen_progress as Record<string, unknown>;
          // Track ONLY overall_percent across the entire workflow (never current_percent per sub-node/step)
          const rawOverall = Math.max(0, Math.min(1, Number(gp.overall_percent || 0)));
          const overallScaled = 0.08 + rawOverall * 0.84; // 8%..92% across full SwarmUI generation workflow
          const pct = Math.round(overallScaled * 100);
          onProgress({
            overallPercent: overallScaled,
            currentPercent: overallScaled,
            statusText: `Generating... ${pct}%`,
            previewDataUrl: typeof gp.preview === 'string' ? gp.preview : undefined,
          });
        }

        if (msg.image && typeof msg.image === 'object') {
          const im = msg.image as Record<string, unknown>;
          if (typeof im.image === 'string' && im.image) {
            gotImage = im.image;
            onProgress({ overallPercent: 0.95, currentPercent: 0.95, statusText: 'Finalizing image... 95%' });
            try { ws.close(); } catch { /* ignore */ }
            finish({ ok: true, rawImage: gotImage });
          }
        } else if (msg.socket_intention === 'close' && gotImage) {
          try { ws.close(); } catch { /* ignore */ }
          finish({ ok: true, rawImage: gotImage });
        }
      } catch {
        // ignore non-JSON frames
      }
    };

    ws.onerror = () => {
      if (gotImage) finish({ ok: true, rawImage: gotImage });
      else finish({ ok: false, error: 'WebSocket connection failed' });
    };

    ws.onclose = () => {
      if (gotImage) finish({ ok: true, rawImage: gotImage });
      else finish({ ok: false, error: 'SwarmUI WebSocket closed before returning an image.' });
    };
  });
}

ipcMain.handle(
  'swarm:generate',
  async (
    event,
    payload: {
      serverUrl?: string;
      token?: string;
      params: Record<string, unknown>;
    }
  ) => {
    const settings = await readSettingsFile();
    const baseUrl = normalizeSwarmBaseUrl(payload.serverUrl || settings.swarmUrl);
    const token = payload.token !== undefined ? payload.token.trim() : decryptSwarmToken(settings);

    const fullParams: Record<string, unknown> = {
      donotsave: false,
      overrideoutpathformat: SWARM_HIVEBRUSH_OUTPATH,
      ...payload.params,
      images: 1,
      batchsize: 1,
    };

    let maxProgressEmitted = 0;
    const emitProgress = (prog: {
      overallPercent: number;
      currentPercent: number;
      statusText?: string;
      previewDataUrl?: string;
    }) => {
      const clamped = Math.max(0, Math.min(1, Number(prog.overallPercent) || 0));
      if (clamped > maxProgressEmitted) {
        maxProgressEmitted = clamped;
      }
      try {
        event.sender.send('swarm:progress', {
          overallPercent: maxProgressEmitted,
          currentPercent: maxProgressEmitted,
          statusText: 'Generating...',
          previewDataUrl: prog.previewDataUrl,
        });
      } catch {
        // ignore if window closed
      }
    };

    try {
      // 1. Stream live step-by-step progress over SwarmUI's native GenerateText2ImageWS WebSocket
      let sess = await getSwarmSession(baseUrl, token, false);
      let wsRes = await callSwarmGenerateWS(baseUrl, sess.sessionId, fullParams, token, emitProgress);
      if (wsRes.invalidSession) {
        sess = await getSwarmSession(baseUrl, token, true);
        wsRes = await callSwarmGenerateWS(baseUrl, sess.sessionId, fullParams, token, emitProgress);
      }

      let first: string | undefined = wsRes.ok ? wsRes.rawImage : undefined;

      // 2. Fallback to standard HTTP GenerateText2Image if WebSocket route wasn't reachable
      if (!first) {
        if (wsRes.error && !wsRes.error.includes('WebSocket')) {
          return { ok: false, error: wsRes.error };
        }
        emitProgress({ overallPercent: 0.1, currentPercent: 0.1, statusText: 'Generating...' });
        const res = await callSwarmWithSession(baseUrl, 'GenerateText2Image', fullParams, token);
        if (res.error) {
          return { ok: false, error: String(res.error) };
        }
        const images = Array.isArray(res.images) ? (res.images as string[]) : [];
        first = images[0];
      }

      if (!first) {
        return { ok: false, error: 'SwarmUI completed without returning an image.' };
      }

      let imageDataUrl = first;
      let savedImagePath: string | undefined;
      if (!first.startsWith('data:')) {
        savedImagePath = first.replace(/^\/+/, '');
        const encodedPath = encodeSwarmUrlPath(first);
        const headers: Record<string, string> = {};
        if (token) headers['Cookie'] = `swarm_token=${token}`;
        const imgRes = await fetch(`${baseUrl}/${encodedPath}`, { headers });
        if (!imgRes.ok) {
          return { ok: false, error: `Generated image could not be downloaded (HTTP ${imgRes.status}).` };
        }
        const mime = imgRes.headers.get('content-type') || 'image/png';
        const buf = Buffer.from(await imgRes.arrayBuffer());
        imageDataUrl = `data:${mime};base64,${buf.toString('base64')}`;
      }

      emitProgress({ overallPercent: 1, currentPercent: 1, statusText: 'Complete (100%)' });
      return {
        ok: true,
        imageDataUrl,
        savedImagePath,
        modelUsed: String(payload.params.model || ''),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
);

// List persisted images from SwarmUI's HiveBrush output folder (across all sessions) with 64x64 thumbnails
ipcMain.handle('swarm:listOutputHistory', async (_event, limit = 120) => {
  const outputRoot = 'X:\\SwarmUI\\Output\\local\\HiveBrush';
  const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);
  const found: { filePath: string; name: string; mtimeMs: number }[] = [];

  async function walk(dir: string, depth = 0): Promise<void> {
    if (depth > 4) return;
    let entries: import('fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(full, depth + 1);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (imageExts.has(ext)) {
          try {
            const st = await fs.stat(full);
            found.push({ filePath: full, name: ent.name, mtimeMs: st.mtimeMs });
          } catch {
            // skip unreadable
          }
        }
      }
    }
  }

  await walk(outputRoot);
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const sliced = found.slice(0, Math.max(1, Math.min(200, Number(limit) || 120)));

  const items = sliced.map((f) => {
    let thumbDataUrl = '';
    try {
      const img = nativeImage.createFromPath(f.filePath);
      if (!img.isEmpty()) {
        const resized = img.resize({ width: 64, height: 64, quality: 'good' });
        thumbDataUrl = resized.toDataURL();
      }
    } catch {
      // ignore thumbnail failure
    }
    return {
      filePath: f.filePath,
      name: f.name,
      mtimeMs: f.mtimeMs,
      thumbDataUrl,
    };
  });

  return { ok: true, outputRoot, items: items.filter((i) => i.thumbDataUrl) };
});

// Delete an image from the SwarmUI HiveBrush output folder on disk
ipcMain.handle('swarm:deleteOutputImage', async (_event, filePath: string) => {
  const outputRoot = path.resolve('X:\\SwarmUI\\Output\\local\\HiveBrush');
  const legacyRoot = path.resolve('X:\\SwarmUI\\Output\\local\\Imagedit');
  const target = path.resolve(filePath);
  const allowed =
    target.toLowerCase().startsWith(outputRoot.toLowerCase() + path.sep) ||
    target.toLowerCase().startsWith(legacyRoot.toLowerCase() + path.sep);
  if (!allowed) {
    return { ok: false, error: 'Refused to delete file outside HiveBrush output folder.' };
  }
  try {
    await fs.unlink(target);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
});

// Suppress unused warning if nativeImage needed later for app icon
void nativeImage;
