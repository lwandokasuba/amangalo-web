import { fnv1a } from './palette';

const FILLER = new Set(['fc', 'afc', 'cf', 'sc', 'united', 'utd', 'city', 'club', 'team', 'the', 'of', 'and', '&']);

/** Removes emoji and symbols the poster fonts can't draw (Satori would fetch them from a CDN). */
export function stripEmoji(s: string): string {
  return s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/\s+/g, ' ').trim();
}

function words(name: string): string[] {
  const all = stripEmoji(name).split(/[\s\-_/.]+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  const kept = all.filter((w) => !FILLER.has(w.toLowerCase()));
  return kept.length ? kept : all;
}

/** "Kabwe Warriors FC" → KW, "Zesco" → ZE, "The Lions" → LI, "7 Stars" → 7S. */
export function monogram(name: string): string {
  const w = words(name);
  if (!w.length) return '?';
  if (w.length >= 2) return (w[0][0] + w[1][0]).toUpperCase();
  return [...w[0]].slice(0, 2).join('').toUpperCase();
}

/** Three-letter scoreboard code: "Kabwe Warriors" → KAB. */
export function shortCode(name: string): string {
  const w = words(name);
  return ([...w.join('')].slice(0, 3).join('') || '???').toUpperCase();
}

export const BADGE_SHAPES = ['circle', 'shield', 'hex', 'square'] as const;
export type BadgeShape = (typeof BADGE_SHAPES)[number];

export function badgeShape(id: string): BadgeShape {
  return BADGE_SHAPES[(fnv1a(id) >>> 8) % BADGE_SHAPES.length];
}
