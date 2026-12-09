'use client';

export type ThemePref = 'system' | 'light' | 'dark';

export function applyTheme(pref: ThemePref) {
  const resolved = pref === 'system'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : pref;
  document.documentElement.dataset.theme = resolved;
}

export function applyLite(on: boolean) {
  if (on) document.documentElement.dataset.lite = '1';
  else delete document.documentElement.dataset.lite;
}
