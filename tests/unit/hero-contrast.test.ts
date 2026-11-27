import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Venue photos are blended under text. This checks the worst case: a pure
 * black or pure white photo at the maximum effective opacity allowed under
 * each text token, composited over the theme background. Hero layouts must
 * keep text inside these limits (see VenueHero.tsx).
 */
const LIMITS = { text: 0.4, 'text-2': 0.18, 'text-3': 0.1 } as const;

const css = readFileSync('src/app/globals.css', 'utf8');
function tokens(selector: string) {
  const block = css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)));
  return Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (photo: number[], bg: number[], a: number) => photo.map((p, i) => p * a + bg[i] * (1 - a));

describe.each([['dark', "[data-theme='dark']"], ['light', "[data-theme='light']"]])('%s theme', (_n, sel) => {
  const t = tokens(sel);
  it.each(Object.entries(LIMITS))('%s stays ≥ 4.5:1 over any photo at ≤ %s opacity', (token, max) => {
    for (const photo of [[0, 0, 0], [255, 255, 255]]) {
      expect(ratio(rgb(t[token]), mix(photo, rgb(t.bg), max))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('text on photos (overlay heroes)', () => {
  it('white text on a ≥0.55 black scrim passes over a pure white photo', () => {
    const composite = mix([0, 0, 0], [255, 255, 255], 0.55);
    expect(ratio([255, 255, 255], composite)).toBeGreaterThanOrEqual(4.5);
  });
  it('still passes in Lite mode, where the scrim sits over the light page background', () => {
    const light = rgb(tokens("[data-theme='light']").bg);
    expect(ratio([255, 255, 255], mix([0, 0, 0], light, 0.55))).toBeGreaterThanOrEqual(4.5);
  });
});
