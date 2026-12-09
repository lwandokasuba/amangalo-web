import 'server-only';
import { createHash, randomBytes, randomInt } from 'node:crypto';

/** No 0/O, 1/I/L: codes are read aloud and typed on phones. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function joinCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}

export function slugify(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return base || 'competition';
}

export function randomSuffix(length = 4): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[randomInt(alphabet.length)];
  return out;
}

export function secretToken(): string {
  return randomBytes(18).toString('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Lowercase word prefixes for array-contains search ("lusaka" → lu, lus, …). */
export function searchKeywords(name: string): string[] {
  const words = name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/).filter(Boolean);
  const out = new Set<string>();
  for (const w of words) {
    for (let i = 2; i <= Math.min(w.length, 12); i += 1) out.add(w.slice(0, i));
    if (w.length < 2) out.add(w);
  }
  return [...out].slice(0, 60);
}
