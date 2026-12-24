/**
 * Optional Zero-Knowledge Client-Side Encryption for sensitive Habimora Health fields.
 *
 * Uses the browser's built-in Web Crypto API:
 *   - PBKDF2 (SHA-256, 210,000 iterations, 16-byte random salt) for passphrase key derivation
 *   - AES-256-GCM (12-byte random IV per field) for authenticated encryption
 *
 * Design notes:
 *   - The derived CryptoKey lives strictly in JS memory while unlocked — NEVER written to
 *     localStorage, IndexedDB, Firestore, or sent to any server.
 *   - Encrypted fields use the envelope format `enc:v1:<ivB64>:<cipherB64>`.
 *   - When the user enables the Health Vault passphrase, sensitive fields (dosage,
 *     instructions, notes) are encrypted client-side BEFORE writing to Firestore,
 *     so they stay unreadable without the passphrase even across synced devices.
 */

import { getCurrentStoredLanguage, translate } from '../core';

const ENC_PREFIX = 'enc:v1:';
const PBKDF2_ITERATIONS = 210_000;
const VERIFIER_PLAINTEXT = 'habimora-health-vault-v1-ok';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function isWebCryptoAvailable(): boolean {
  return Boolean(globalThis.crypto && globalThis.crypto.subtle);
}

export function isEncryptedEnvelope(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

export async function deriveVaultKey(
  passphrase: string,
  saltB64: string,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const saltBytes = base64ToBytes(saltB64);
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptField(plain: string, key: CryptoKey): Promise<string> {
  if (!plain) return '';
  if (isEncryptedEnvelope(plain)) return plain;
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plain);
  const cipher = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    encoded
  );
  return `${ENC_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipher))}`;
}

export async function decryptField(value: string, key: CryptoKey | null): Promise<string> {
  if (!value) return '';
  if (!isEncryptedEnvelope(value)) return value;
  if (!key) return '';
  try {
    const rest = value.slice(ENC_PREFIX.length);
    const sep = rest.indexOf(':');
    if (sep <= 0) return '';
    const iv = base64ToBytes(rest.slice(0, sep));
    const cipher = base64ToBytes(rest.slice(sep + 1));
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      cipher.buffer as ArrayBuffer
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '';
  }
}

export async function createVaultCredentials(passphrase: string): Promise<{
  key: CryptoKey;
  saltB64: string;
  verifier: string;
  iterations: number;
}> {
  if (!isWebCryptoAvailable()) {
    throw new Error(translate(getCurrentStoredLanguage(), 'errx.webCryptoUnavailable'));
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = bytesToBase64(salt);
  const key = await deriveVaultKey(passphrase, saltB64, PBKDF2_ITERATIONS);
  const verifier = await encryptField(VERIFIER_PLAINTEXT, key);
  return { key, saltB64, verifier, iterations: PBKDF2_ITERATIONS };
}

export async function unlockVaultWithPassphrase(
  passphrase: string,
  saltB64: string,
  verifier: string,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey | null> {
  if (!isWebCryptoAvailable()) return null;
  try {
    const key = await deriveVaultKey(passphrase, saltB64, iterations);
    const check = await decryptField(verifier, key);
    return check === VERIFIER_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}
