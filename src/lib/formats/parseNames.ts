import { LIMITS } from '../models';

const NUMBERING = /^\s*(?:#?\d{1,3}\s*[.):\-–]\s*|#\d{1,3}\s+|[-*•·]\s+)/;

/**
 * Turns pasted text (a WhatsApp message, a spreadsheet column, a comma list)
 * into a clean list of unique participant names.
 */
export function parseNames(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const pieces = lines.length === 1 || lines.every((l) => !l.trim() || l.includes(','))
    ? lines.flatMap((l) => l.split(/[,;]/))
    : lines;

  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of pieces) {
    const name = raw
      .replace(NUMBERING, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, LIMITS.participantNameMax)
      .trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}
