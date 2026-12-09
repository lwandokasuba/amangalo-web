import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** WCAG 2.1 relative luminance contrast. */
function lum(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const css = readFileSync('src/app/globals.css', 'utf8');
function tokens(selector: string) {
  const block = css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)));
  return Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2].toLowerCase()]));
}

const themes = { dark: tokens("[data-theme='dark']"), light: tokens("[data-theme='light']") };

describe.each(Object.entries(themes))('%s theme contrast (WCAG AA)', (_name, t) => {
  const surfaces = ['bg', 'surface', 'elevated', 'hover'];
  it.each(['text', 'text-2', 'text-3', 'accent-text', 'live', 'success', 'warning', 'info'])('%s is ≥ 4.5:1 on every surface', (fg) => {
    for (const s of surfaces) expect(ratio(t[fg], t[s]), `${fg} on ${s}`).toBeGreaterThanOrEqual(4.5);
  });
  it('text on gold buttons is ≥ 4.5:1', () => {
    expect(ratio(t['accent-fg'], t.accent)).toBeGreaterThanOrEqual(4.5);
  });
  it('input borders are ≥ 3:1 (non-text contrast)', () => {
    expect(ratio(t['border-control'], t.bg)).toBeGreaterThanOrEqual(3);
  });
});
