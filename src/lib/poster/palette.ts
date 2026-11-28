/**
 * Team "kits" for posters. Most grassroots teams have no logo, so each team gets a
 * colour from a curated set: hashed from the participant id (a rename keeps the colour),
 * or chosen by the organiser. Every kit's text colour meets 4.5:1 on its fill.
 */

export const KIT_KEYS = ['crimson', 'royal', 'emerald', 'sky', 'magenta', 'white', 'orange', 'amber', 'violet', 'navy', 'teal', 'black'] as const;
export type KitKey = (typeof KIT_KEYS)[number];

export interface Kit {
  key: KitKey;
  name: string;
  bg: string;
  fg: string;
  /** Kits in one family read as the same colour on a pitch. */
  family: string;
  /** Too dark to stand out on the near-black poster background: draw a light ring. */
  ring: boolean;
}

const INK = '#0b0b0c';
const PAPER = '#ffffff';

export const PALETTE: Kit[] = [
  { key: 'crimson', name: 'Red', bg: '#C8102E', fg: PAPER, family: 'red', ring: false },
  { key: 'royal', name: 'Blue', bg: '#2563EB', fg: PAPER, family: 'blue', ring: false },
  { key: 'emerald', name: 'Green', bg: '#10B981', fg: INK, family: 'green', ring: false },
  { key: 'sky', name: 'Sky blue', bg: '#38BDF8', fg: INK, family: 'lightblue', ring: false },
  { key: 'magenta', name: 'Pink', bg: '#C026D3', fg: PAPER, family: 'pink', ring: false },
  { key: 'white', name: 'White', bg: '#F4F4F5', fg: INK, family: 'white', ring: false },
  { key: 'orange', name: 'Orange', bg: '#F97316', fg: INK, family: 'orange', ring: false },
  { key: 'amber', name: 'Yellow', bg: '#FACC15', fg: INK, family: 'yellow', ring: false },
  { key: 'violet', name: 'Purple', bg: '#7C3AED', fg: PAPER, family: 'purple', ring: false },
  { key: 'navy', name: 'Navy', bg: '#1E2A5A', fg: PAPER, family: 'darkblue', ring: true },
  { key: 'teal', name: 'Teal', bg: '#0F766E', fg: PAPER, family: 'green', ring: false },
  { key: 'black', name: 'Black', bg: '#18181B', fg: PAPER, family: 'black', ring: true },
];

const BY_KEY = new Map(PALETTE.map((k) => [k.key, k]));
export const kitByKey = (key: string | null | undefined): Kit | null => (key ? BY_KEY.get(key as KitKey) ?? null : null);

/** 32-bit FNV-1a: tiny, stable across runtimes. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function kitFor(p: { id: string; kit?: string | null }): { kit: Kit; explicit: boolean } {
  const chosen = kitByKey(p.kit);
  return chosen ? { kit: chosen, explicit: true } : { kit: PALETTE[fnv1a(p.id) % PALETTE.length], explicit: false };
}

/* --- colour maths ------------------------------------------------------- */

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lin(c: number) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function lab(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map(lin);
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIE76 colour difference: under ~25 two kits look alike at a glance. */
export function deltaE(a: string, b: string): number {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

const clashes = (a: Kit, b: Kit) => a.family === b.family || deltaE(a.bg, b.bg) < 25;

/**
 * Like a real away kit: home keeps its colour and the away side changes when the two
 * look alike. An organiser's choice is only overridden when both sides chose the same.
 */
export function resolveClash(home: { kit: Kit; explicit: boolean }, away: { kit: Kit; explicit: boolean }): [Kit, Kit] {
  if (!clashes(home.kit, away.kit)) return [home.kit, away.kit];
  if (away.explicit && !home.explicit) {
    const h = stepAway(home.kit, away.kit);
    return [h, away.kit];
  }
  return [home.kit, stepAway(away.kit, home.kit)];
}

function stepAway(moving: Kit, fixed: Kit): Kit {
  const start = PALETTE.indexOf(moving);
  for (let k = 1; k < PALETTE.length; k += 1) {
    const cand = PALETTE[(start + 5 * k) % PALETTE.length];
    if (!clashes(cand, fixed)) return cand;
  }
  return fixed.key === 'white' ? BY_KEY.get('black')! : BY_KEY.get('white')!;
}
