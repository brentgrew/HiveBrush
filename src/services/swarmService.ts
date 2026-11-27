import { SwarmAssetInfo, SwarmLoraEntry, SwarmMode } from '../types/editor';
import { dilateOrErodeMask, featherMask } from '../engine/maskUtils';

export interface SwarmAssetsResult {
  ok: boolean;
  serverUrl?: string;
  version?: string;
  models?: SwarmAssetInfo[];
  loras?: SwarmAssetInfo[];
  error?: string;
}

export interface SwarmInpaintParams {
  serverUrl: string;
  token: string;
  mode: SwarmMode;
  model: string;
  loras: SwarmLoraEntry[];
  prompt: string;
  negativePrompt: string;
  compositeCanvas?: HTMLCanvasElement | null;
  mask: Uint8Array | null;
  generateWidth?: number;
  generateHeight?: number;
  creativity: number; // 0.05..1.0 (Init Image Creativity)
  initImageResetToNorm?: number; // 0..1 (Init Image Reset To Norm)
  initImageNoise?: number; // 0..1 (Init Image Noise)
  steps: number;
  cfgScale: number;
  seed: number; // -1 = random
  sampler?: string;
  scheduler?: string;
  inpaintOnlyMasked: boolean;
  maskShrinkGrow: number; // SwarmUI Mask Shrink Grow (context pad px, default 30)
  maskBlur: number; // SwarmUI Mask Blur (default 4)
  maskGrow: number; // SwarmUI Mask Grow (default 0)
  useInpaintingEncode: boolean;
  clientFeatherPx: number; // client-side non-destructive layer edge feather
  clientExpandPx: number; // negative = shrink mask px, positive = grow mask px
}

export interface SwarmInpaintOutput {
  ok: boolean;
  error?: string;
  rawImageDataUrl?: string;
  savedImagePath?: string;
  blendedLayerCanvas?: HTMLCanvasElement;
  fullResultCanvas?: HTMLCanvasElement;
  modelUsed?: string;
}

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

let browserSwarmSession = '';

function normalizeBaseUrl(url: string): string {
  const clean = (url || 'http://localhost:7801').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(clean) ? clean : `http://${clean}`;
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}

async function browserSwarmPost(baseUrl: string, route: string, body: Record<string, unknown>, token = '') {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Swarm-Target': baseUrl,
  };
  if (token) headers['X-Swarm-Token'] = token;

  const res = await fetch(`/__swarm_proxy/API/${route}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`SwarmUI returned HTTP ${res.status}: ${text.slice(0, 140)}`);
  }
  return json;
}

async function browserSwarmCallWithSession(
  baseUrl: string,
  route: string,
  payload: Record<string, unknown>,
  token = ''
) {
  if (!browserSwarmSession) {
    const s = await browserSwarmPost(baseUrl, 'GetNewSession', {}, token);
    if (s.error) throw new Error(String(s.error));
    browserSwarmSession = String(s.session_id || '');
  }
  let res = await browserSwarmPost(baseUrl, route, { ...payload, session_id: browserSwarmSession }, token);
  if (res.error_id === 'invalid_session_id') {
    const s = await browserSwarmPost(baseUrl, 'GetNewSession', {}, token);
    browserSwarmSession = String(s.session_id || '');
    res = await browserSwarmPost(baseUrl, route, { ...payload, session_id: browserSwarmSession }, token);
  }
  return res;
}

export async function listSwarmAssets(serverUrl: string, token = ''): Promise<SwarmAssetsResult> {
  if (window.hivebrushAPI?.swarmListAssets) {
    return window.hivebrushAPI.swarmListAssets({ serverUrl, token });
  }

  // Fallback for Vite browser dev preview (via HiveBrush Vite dev proxy — no CORS issues!)
  const baseUrl = normalizeBaseUrl(serverUrl);
  try {
    const sess = await browserSwarmPost(baseUrl, 'GetNewSession', {}, token);
    if (sess.error) return { ok: false, error: String(sess.error) };
    browserSwarmSession = String(sess.session_id || '');

    const [modelsRes, lorasRes] = await Promise.all([
      browserSwarmCallWithSession(
        baseUrl,
        'ListModels',
        {
          path: '',
          depth: 10,
          subtype: 'Stable-Diffusion',
          sortBy: 'Name',
          allowRemote: true,
          dataImages: false,
        },
        token
      ),
      browserSwarmCallWithSession(
        baseUrl,
        'ListModels',
        {
          path: '',
          depth: 10,
          subtype: 'LoRA',
          sortBy: 'Name',
          allowRemote: true,
          dataImages: false,
        },
        token
      ),
    ]);

    if (modelsRes.error) return { ok: false, error: String(modelsRes.error) };

    const mapAsset = (f: Record<string, unknown>): SwarmAssetInfo => ({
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

    return {
      ok: true,
      serverUrl: baseUrl,
      version: sess.version ? String(sess.version) : '',
      models: Array.isArray(modelsRes.files)
        ? (modelsRes.files as Record<string, unknown>[]).map(mapAsset).filter((m) => m.name)
        : [],
      loras: Array.isArray(lorasRes.files)
        ? (lorasRes.files as Record<string, unknown>[]).map(mapAsset).filter((l) => l.name)
        : [],
    };
  } catch (err) {
    return {
      ok: false,
      error: `Could not reach SwarmUI at ${baseUrl}. Make sure SwarmUI is running (in Electron desktop mode CORS is bypassed automatically). (${
        err instanceof Error ? err.message : String(err)
      })`,
    };
  }
}

async function callSwarmGenerateBackend(
  serverUrl: string,
  token: string,
  params: Record<string, unknown>
): Promise<{ ok: boolean; imageDataUrl?: string; savedImagePath?: string; modelUsed?: string; error?: string }> {
  if (window.hivebrushAPI?.swarmGenerate) {
    return window.hivebrushAPI.swarmGenerate({ serverUrl, token, params });
  }

  const baseUrl = normalizeBaseUrl(serverUrl);
  try {
    const res = await browserSwarmCallWithSession(
      baseUrl,
      'GenerateText2Image',
      {
        images: 1,
        donotsave: false,
        overrideoutpathformat: SWARM_HIVEBRUSH_OUTPATH,
        ...params,
      },
      token
    );
    if (res.error) return { ok: false, error: String(res.error) };
    const images = Array.isArray(res.images) ? (res.images as string[]) : [];
    const first = images[0];
    if (!first) return { ok: false, error: 'SwarmUI returned no image.' };
    if (first.startsWith('data:')) {
      return { ok: true, imageDataUrl: first, modelUsed: String(params.model || '') };
    }
    const savedImagePath = first.replace(/^\/+/, '');
    const encodedPath = encodeSwarmUrlPath(first);
    const headers: Record<string, string> = { 'X-Swarm-Target': baseUrl };
    if (token) headers['X-Swarm-Token'] = token;
    const imgRes = await fetch(`/__swarm_proxy/${encodedPath}`, { headers });
    if (!imgRes.ok) {
      return { ok: false, error: `Generated image could not be downloaded (HTTP ${imgRes.status}).` };
    }
    const blob = await imgRes.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { ok: true, imageDataUrl: dataUrl, savedImagePath, modelUsed: String(params.model || '') };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function snapTo8(n: number): number {
  return Math.max(64, Math.round(n / 8) * 8);
}

/**
 * Ensures initimage sent to SwarmUI is a clean opaque RGB PNG with zero mask overlay
 * and no stray alpha channel artifacts.
 */
function canvasToOpaquePngDataUrl(src: HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Converts a Uint8Array alpha mask (0..255) into a SwarmUI MaskImage PNG
 * where White (#FFFFFF) = inpaint/change and Black (#000000) = keep unchanged.
 */
function maskToSwarmPngDataUrl(mask: Uint8Array, w: number, h: number): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const v = mask[i];
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

function hasMaskPixels(mask: Uint8Array | null): boolean {
  if (!mask) return false;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] > 10) return true;
  }
  return false;
}

export async function runSwarmInpaint(params: SwarmInpaintParams): Promise<SwarmInpaintOutput> {
  const {
    serverUrl,
    token,
    mode,
    model,
    loras,
    prompt,
    negativePrompt,
    compositeCanvas,
    mask,
    generateWidth,
    generateHeight,
    creativity,
    initImageResetToNorm = 0,
    initImageNoise = 0,
    steps,
    cfgScale,
    seed,
    sampler,
    scheduler,
    inpaintOnlyMasked,
    maskShrinkGrow,
    maskBlur,
    maskGrow,
    useInpaintingEncode,
    clientFeatherPx,
    clientExpandPx,
  } = params;

  if (!model.trim()) {
    return { ok: false, error: 'Select a SwarmUI model first (click Refresh to load models from SwarmUI).' };
  }

  const activeLoras = loras.filter((l) => l.enabled && l.name.trim());
  const sharedParams: Record<string, unknown> = {
    prompt: prompt.trim(),
    negativeprompt: negativePrompt.trim(),
    model: model.trim(),
    steps: Math.max(1, Math.round(steps)),
    cfgscale: Number(cfgScale),
    seed: Math.round(seed),
    ...(sampler && sampler.trim() ? { sampler: sampler.trim() } : {}),
    ...(scheduler && scheduler.trim() ? { scheduler: scheduler.trim() } : {}),
    donotsave: false,
    overrideoutpathformat: SWARM_HIVEBRUSH_OUTPATH,
  };

  if (activeLoras.length > 0) {
    sharedParams.loras = activeLoras.map((l) => l.name);
    sharedParams.loraweights = activeLoras.map((l) => String(Number(l.weight.toFixed(2))));
  }

  // Mode: Text-to-Image Generate New Image
  if (mode === 'generate') {
    if (!prompt.trim()) {
      return { ok: false, error: 'Enter a prompt describing the image you want SwarmUI to generate.' };
    }
    const genW = snapTo8(generateWidth || 1024);
    const genH = snapTo8(generateHeight || 1024);

    const res = await callSwarmGenerateBackend(serverUrl, token, {
      ...sharedParams,
      width: genW,
      height: genH,
    });

    if (!res.ok || !res.imageDataUrl) {
      return { ok: false, error: res.error || 'SwarmUI image generation failed.' };
    }

    const img = await loadImageFromDataUrl(res.imageDataUrl);
    const resultCanvas = document.createElement('canvas');
    resultCanvas.width = img.naturalWidth || genW;
    resultCanvas.height = img.naturalHeight || genH;
    resultCanvas.getContext('2d')!.drawImage(img, 0, 0, resultCanvas.width, resultCanvas.height);

    return {
      ok: true,
      rawImageDataUrl: res.imageDataUrl,
      savedImagePath: res.savedImagePath,
      fullResultCanvas: resultCanvas,
      blendedLayerCanvas: resultCanvas,
      modelUsed: res.modelUsed,
    };
  }

  if (!compositeCanvas) {
    return { ok: false, error: 'Open or create an image before using SwarmUI Inpaint.' };
  }

  const resetNorm = Number(Math.max(0, Math.min(1, Number(initImageResetToNorm) || 0)).toFixed(2));
  const initNoise = Number(Math.max(0, Math.min(10, Number(initImageNoise) || 0)).toFixed(2));

  const baseParams: Record<string, unknown> = {
    ...sharedParams,
    initimagecreativity: Number(Math.max(0.05, Math.min(1, Number(creativity))).toFixed(2)),
    ...(resetNorm > 0 ? { initimageresettonorm: resetNorm } : {}),
    ...(initNoise > 0 ? { initimagenoise: initNoise } : {}),
  };

  const docW = compositeCanvas.width;
  const docH = compositeCanvas.height;

  // Mode: Masked Inpainting
  if (!hasMaskPixels(mask)) {
    return {
      ok: false,
      error: 'No mask painted! Use the White Inpaint Mask Brush (I) or create a Selection before running SwarmUI Inpaint.',
    };
  }

  const expandDelta = Math.round(clientExpandPx || 0);
  const adjustedMask =
    expandDelta !== 0 ? dilateOrErodeMask(mask!, docW, docH, expandDelta) : new Uint8Array(mask!);
  if (!hasMaskPixels(adjustedMask)) {
    return {
      ok: false,
      error: 'Mask Shrink value eroded the entire painted mask to 0 pixels! Reduce Mask Shrink or paint a wider mask.',
    };
  }

  const res = await callSwarmGenerateBackend(serverUrl, token, {
    ...baseParams,
    width: snapTo8(docW),
    height: snapTo8(docH),
    initimage: canvasToOpaquePngDataUrl(compositeCanvas),
    maskimage: maskToSwarmPngDataUrl(adjustedMask, docW, docH),
    maskblur: Math.max(0, Math.round(maskBlur)),
    ...(maskGrow > 0 ? { maskgrow: Math.round(maskGrow) } : {}),
    ...(inpaintOnlyMasked ? { maskshrinkgrow: Math.max(0, Math.round(maskShrinkGrow)) } : {}),
    initimagerecompositemask: true,
    ...(useInpaintingEncode ? { useinpaintingencode: true } : {}),
  });

  if (!res.ok || !res.imageDataUrl) {
    return { ok: false, error: res.error || 'SwarmUI inpainting failed.' };
  }

  // Composite ONLY the feathered masked pixels into a clean non-destructive Raster Layer!
  const img = await loadImageFromDataUrl(res.imageDataUrl);
  const fullGen = document.createElement('canvas');
  fullGen.width = docW;
  fullGen.height = docH;
  const fctx = fullGen.getContext('2d')!;
  fctx.imageSmoothingEnabled = true;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(img, 0, 0, docW, docH);

  const feathered = featherMask(adjustedMask, docW, docH, clientFeatherPx);
  const patchImg = fctx.getImageData(0, 0, docW, docH);
  const pd = patchImg.data;
  for (let i = 0; i < docW * docH; i++) {
    const a = feathered[i] / 255;
    pd[i * 4 + 3] = Math.round(pd[i * 4 + 3] * a);
  }
  fctx.putImageData(patchImg, 0, 0);

  return {
    ok: true,
    rawImageDataUrl: res.imageDataUrl,
    savedImagePath: res.savedImagePath,
    blendedLayerCanvas: fullGen,
    modelUsed: res.modelUsed,
  };
}
