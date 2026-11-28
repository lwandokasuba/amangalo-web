/**
 * Satori can't shrink text to fit, so names are sized up front from approximate
 * per-character advances (in em). Conservative: real text is never wider than estimated.
 */

type Face = 'anton' | 'inter';

const ADVANCE: Record<Face, { narrow: number; normal: number; wide: number; space: number }> = {
  // Anton caps are condensed.
  anton: { narrow: 0.26, normal: 0.5, wide: 0.68, space: 0.2 },
  // Inter Bold, mixed case.
  inter: { narrow: 0.3, normal: 0.62, wide: 0.9, space: 0.28 },
};
const NARROW = /[ijlI1.,:;'!|ft]/;
const WIDE = /[MWmw@%]/;

export function textWidth(text: string, size: number, face: Face = 'anton'): number {
  const a = ADVANCE[face];
  let em = 0;
  for (const ch of text) em += ch === ' ' ? a.space : NARROW.test(ch) ? a.narrow : WIDE.test(ch) ? a.wide : a.normal;
  return em * size;
}

function wrap(words: string[], size: number, maxWidth: number, face: Face): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (!cur || textWidth(next, size, face) <= maxWidth) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function truncate(text: string, size: number, maxWidth: number, face: Face): string {
  if (textWidth(text, size, face) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && textWidth(`${t}…`, size, face) > maxWidth) t = t.slice(0, -1).trimEnd();
  return `${t}…`;
}

/**
 * Largest size from `sizes` at which `text` fits in `maxLines` lines of `maxWidth`.
 * At the smallest size, extra words go into the last line, which is truncated with an ellipsis.
 */
export function fitText(text: string, opts: { maxWidth: number; maxLines: number; sizes: number[]; face?: Face; upper?: boolean }): { fontSize: number; lines: string[] } {
  const face = opts.face ?? 'anton';
  const t = (opts.upper ?? face === 'anton') ? text.toUpperCase() : text;
  const words = t.split(/\s+/).filter(Boolean);
  if (!words.length) return { fontSize: opts.sizes[0], lines: [''] };
  for (const size of opts.sizes) {
    const lines = wrap(words, size, opts.maxWidth, face);
    if (lines.length <= opts.maxLines && lines.every((l) => textWidth(l, size, face) <= opts.maxWidth)) return { fontSize: size, lines };
  }
  const size = opts.sizes[opts.sizes.length - 1];
  const lines = wrap(words, size, opts.maxWidth, face);
  const head = lines.slice(0, opts.maxLines - 1).map((l) => truncate(l, size, opts.maxWidth, face));
  const rest = lines.slice(opts.maxLines - 1).join(' ');
  return { fontSize: size, lines: [...head, truncate(rest, size, opts.maxWidth, face)] };
}
