import CryptoJS from 'crypto-js';

const AES_KEY = '638udh3829162018';
const DEFAULT_IV = 'fedcba9876543210';
const WORKER_PROXY = 'https://desimaxx.adityalkkumar4321.workers.dev/?url=';

export function isSafeHttpUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function decryptUrl(cipherText?: string): string {
  if (!cipherText || typeof cipherText !== 'string') return '';
  const trimmed = cipherText.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  try {
    let encryptedData = trimmed;
    let ivString = DEFAULT_IV;

    if (trimmed.includes(':')) {
      const parts = trimmed.split(':');
      encryptedData = parts[0];
      if (parts[1]) {
        try {
          const parsedIv = CryptoJS.enc.Utf8.stringify(CryptoJS.enc.Base64.parse(parts[1]));
          if (parsedIv && parsedIv.length > 0) {
            ivString = parsedIv;
          }
        } catch {
          ivString = DEFAULT_IV;
        }
      }
    }

    const key = CryptoJS.enc.Utf8.parse(AES_KEY);
    const iv = CryptoJS.enc.Utf8.parse(ivString);

    const decrypted = CryptoJS.AES.decrypt(encryptedData, key, {
      iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    }).toString(CryptoJS.enc.Utf8);

    if (decrypted && decrypted.trim().length > 0) {
      return decrypted.trim();
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

export function extractPdfUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const decrypted = decryptUrl(raw.trim());
  if (decrypted.includes('?file=')) {
    try {
      const urlObj = new URL(decrypted);
      const fileParam = urlObj.searchParams.get('file');
      if (fileParam) return decodeURIComponent(fileParam);
    } catch {
      const match = decrypted.match(/\?file=([^&]+)/);
      if (match && match[1]) return decodeURIComponent(match[1]);
    }
  }
  return decrypted;
}

/**
 * Classx / Appx PDF v1 encryption XORs the first 28 bytes:
 * bytes[i] ^= (i < keyStr.length ? keyStr.charCodeAt(i) : i)
 */
export function decryptPdfHeaderBytes(bytes: Uint8Array, encryptedKey?: string): Uint8Array {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return bytes; // Already plain %PDF
  }

  const keyStr = encryptedKey ? decryptUrl(encryptedKey) : '';
  if (!keyStr) return bytes;

  const out = new Uint8Array(bytes);
  const limit = Math.min(28, out.length);
  for (let i = 0; i < limit; i++) {
    out[i] = out[i] ^ (i < keyStr.length ? keyStr.charCodeAt(i) : i);
  }
  return out;
}

export async function fetchPlayablePdfBlobUrl(
  rawPdfUrl: string,
  encryptionKey?: string
): Promise<string> {
  const cleanUrl = extractPdfUrl(rawPdfUrl);
  if (!isSafeHttpUrl(cleanUrl)) {
    throw new Error('Invalid PDF URL');
  }

  const proxiedUrl = cleanUrl.startsWith(WORKER_PROXY)
    ? cleanUrl
    : `${WORKER_PROXY}${encodeURIComponent(cleanUrl)}`;

  const candidates = [proxiedUrl, cleanUrl];
  let lastErr: Error | null = null;

  for (const target of candidates) {
    try {
      const res = await fetch(target, { method: 'GET' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const rawBytes = new Uint8Array(await res.arrayBuffer());
      if (rawBytes.length < 32) {
        throw new Error('Empty or invalid PDF payload');
      }

      const fixedBytes = decryptPdfHeaderBytes(rawBytes, encryptionKey);
      const isPdfHeader =
        fixedBytes[0] === 0x25 &&
        fixedBytes[1] === 0x50 &&
        fixedBytes[2] === 0x44 &&
        fixedBytes[3] === 0x46;

      if (!isPdfHeader) {
        throw new Error('Response is not a valid PDF document');
      }

      const blob = new Blob([fixedBytes.slice()], { type: 'application/pdf' });
      return URL.createObjectURL(blob);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastErr || new Error('Could not load PDF');
}
