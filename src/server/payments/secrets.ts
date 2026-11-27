import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { ProviderCreds } from './types';

/**
 * Venue payment credentials are encrypted at rest (AES-256-GCM) with a server key.
 * PAYMENT_CREDENTIALS_KEY: 32 random bytes, base64. Required in production.
 */
function key(): Buffer {
  const raw = process.env.PAYMENT_CREDENTIALS_KEY;
  if (raw) {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length !== 32) throw new Error('PAYMENT_CREDENTIALS_KEY must be 32 bytes, base64-encoded');
    return buf;
  }
  if (process.env.NODE_ENV === 'production' && process.env.PAYMENTS_FAKE !== '1') {
    throw new Error('PAYMENT_CREDENTIALS_KEY is not set');
  }
  return createHash('sha256').update('amangalo-dev-only-key').digest();
}

export function encryptCreds(creds: ProviderCreds): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(creds), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

export function decryptCreds(blob: string): ProviderCreds {
  const [iv, tag, data] = blob.split('.').map((s) => Buffer.from(s, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')) as ProviderCreds;
}
