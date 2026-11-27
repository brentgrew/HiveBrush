/**
 * Prompter Vault & AES-256-GCM Crypto Service
 * 100% compatible with Prompter Desktop & Prompter Chrome Extension (prompter_vault.json).
 */

export interface PrompterPromptItem {
  Id: string;
  Title: string;
  Content: string;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface PrompterFolder {
  Id: string;
  Name: string;
  IsPasswordProtected: boolean;
  Salt?: string;
  PasswordHash?: string;
  EncryptedPrompts?: string;
  PromptCount?: number;
  Prompts: PrompterPromptItem[];
}

export interface PrompterVault {
  Version: number;
  UpdatedAt: string;
  Folders: PrompterFolder[];
}

const STORAGE_KEY = 'hivebrush_prompter_vault_v1';
const SALT_SIZE = 16;
const KEY_SIZE = 32;
const ITERATIONS = 100000;
const NONCE_SIZE = 12;
const TAG_SIZE = 16;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(SALT_SIZE);
  window.crypto.getRandomValues(salt);
  return uint8ToBase64(salt);
}

async function deriveKey(password: string, saltBytes: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
    'deriveBits',
  ]);
  return window.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function deriveBits(password: string, saltBytes: Uint8Array): Promise<ArrayBuffer> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return window.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    baseKey,
    KEY_SIZE * 8
  );
}

export async function hashPrompterPassword(password: string, saltBase64: string): Promise<string> {
  const bits = await deriveBits(password, base64ToUint8(saltBase64));
  return uint8ToBase64(new Uint8Array(bits));
}

export async function verifyPrompterPassword(
  password: string,
  saltBase64: string,
  expectedHashBase64: string
): Promise<boolean> {
  try {
    const actual = await hashPrompterPassword(password, saltBase64);
    return actual === expectedHashBase64;
  } catch {
    return false;
  }
}

export async function encryptPrompterPayload(
  plainText: string,
  password: string,
  saltBase64: string
): Promise<string> {
  const key = await deriveKey(password, base64ToUint8(saltBase64));
  const nonce = new Uint8Array(NONCE_SIZE);
  window.crypto.getRandomValues(nonce);
  const plainBytes = new TextEncoder().encode(plainText);
  const cipherWithTag = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce as BufferSource, tagLength: 128 },
    key,
    plainBytes
  );
  const arr = new Uint8Array(cipherWithTag);
  const tag = arr.slice(arr.length - TAG_SIZE);
  const cipherText = arr.slice(0, arr.length - TAG_SIZE);
  const combined = new Uint8Array(NONCE_SIZE + TAG_SIZE + cipherText.length);
  combined.set(nonce, 0);
  combined.set(tag, NONCE_SIZE);
  combined.set(cipherText, NONCE_SIZE + TAG_SIZE);
  return uint8ToBase64(combined);
}

export async function decryptPrompterPayload(
  cipherBase64: string,
  password: string,
  saltBase64: string
): Promise<string> {
  const key = await deriveKey(password, base64ToUint8(saltBase64));
  const combined = base64ToUint8(cipherBase64);
  if (combined.length < NONCE_SIZE + TAG_SIZE) {
    throw new Error('Invalid encrypted payload format.');
  }
  const nonce = combined.slice(0, NONCE_SIZE);
  const tag = combined.slice(NONCE_SIZE, NONCE_SIZE + TAG_SIZE);
  const cipherText = combined.slice(NONCE_SIZE + TAG_SIZE);
  const webCryptoPayload = new Uint8Array(cipherText.length + TAG_SIZE);
  webCryptoPayload.set(cipherText, 0);
  webCryptoPayload.set(tag, cipherText.length);
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce as BufferSource, tagLength: 128 },
    key,
    webCryptoPayload
  );
  return new TextDecoder().decode(decrypted);
}

export function cleanPrompterText(text: string): string {
  if (!text) return '';
  let result = text.trim();
  if (result.startsWith('```') && result.endsWith('```') && result.length > 6) {
    const firstLineEnd = result.indexOf('\n');
    const lastLineStart = result.lastIndexOf('\n');
    if (firstLineEnd > 0 && lastLineStart > firstLineEnd) {
      result = result.substring(firstLineEnd + 1, lastLineStart).trim();
    }
  }
  const prefixes = [
    '**prompt:**',
    '**prompt**:',
    '**prompt** -',
    '**prompt**-',
    '**prompt**',
    '### prompt:',
    '### prompt',
    '## prompt:',
    '## prompt',
    '# prompt:',
    '# prompt',
    '**image prompt:**',
    '**image prompt**:',
    '**image prompt** -',
    '**image prompt**',
    'image prompt:',
    'image prompt -',
    'positive prompt:',
    'positive prompt -',
    '**positive prompt:**',
    '**positive prompt**:',
    '**positive prompt**',
    'prompt:',
    'prompt -',
  ];
  let stripped = true;
  while (stripped) {
    stripped = false;
    if (
      (result.startsWith('"') && result.endsWith('"') && result.length >= 2) ||
      (result.startsWith('“') && result.endsWith('”') && result.length >= 2) ||
      (result.startsWith("'") && result.endsWith("'") && result.length >= 2)
    ) {
      result = result.substring(1, result.length - 1).trim();
      stripped = true;
    }
    const lower = result.toLowerCase();
    for (const prefix of prefixes) {
      if (lower.startsWith(prefix)) {
        if (
          ['**prompt**', '### prompt', '## prompt', '# prompt', '**image prompt**', '**positive prompt**'].includes(
            prefix
          )
        ) {
          const rest = result.substring(prefix.length);
          if (rest.length > 0 && !/[\s:\-–—]/.test(rest[0])) continue;
        }
        result = result
          .substring(prefix.length)
          .trim()
          .replace(/^[\s:\-–—]+/, '')
          .trim();
        stripped = true;
        break;
      }
    }
  }
  return result;
}

export function createDefaultPrompterVault(): PrompterVault {
  const now = new Date().toISOString();
  return {
    Version: 1,
    UpdatedAt: now,
    Folders: [
      {
        Id: 'folder_creative',
        Name: 'Creative & Images',
        IsPasswordProtected: false,
        PromptCount: 2,
        Prompts: [
          {
            Id: 'p_photorealistic_portrait',
            Title: 'Cinematic Portrait Prompt',
            Content:
              'A striking hyper-realistic portrait photograph, dramatic rim lighting, 85mm lens f/1.4, cinematic atmosphere, 8k resolution, photorealistic skin textures, intricate details.',
            CreatedAt: now,
            UpdatedAt: now,
          },
          {
            Id: 'p_scifi_landscape',
            Title: 'Cyberpunk Sci-Fi Landscape',
            Content:
              'Vibrant cyberpunk metropolis at twilight, neon reflections in rain-slicked pavement, flying vehicles in foggy distance, towering holographic advertisements, octane render, photorealistic.',
            CreatedAt: now,
            UpdatedAt: now,
          },
        ],
      },
      {
        Id: 'folder_general',
        Name: 'General & Inpaint',
        IsPasswordProtected: false,
        PromptCount: 1,
        Prompts: [
          {
            Id: 'p_clean_detail',
            Title: 'High Detail Retouch',
            Content: 'sharp focus, natural lighting, realistic skin texture, high detail, seamless blend',
            CreatedAt: now,
            UpdatedAt: now,
          },
        ],
      },
    ],
  };
}

export function loadPrompterVault(): PrompterVault {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PrompterVault;
      if (parsed && Array.isArray(parsed.Folders) && parsed.Folders.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fall through
  }
  const def = createDefaultPrompterVault();
  savePrompterVault(def);
  return def;
}

export function savePrompterVault(vault: PrompterVault): void {
  try {
    vault.UpdatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
  } catch {
    // ignore storage quota
  }
}
