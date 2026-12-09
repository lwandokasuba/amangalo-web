import { clsx, type ClassValue } from 'clsx';

/** clsx only (tailwind-merge cost 7 kB). Primitives skip their defaults when overridden; see `unless`. */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/** Returns `fallback` unless `className` already sets a class with one of these prefixes. */
export function unless(className: string | undefined, prefixes: string[], fallback: string) {
  if (!className) return fallback;
  const classes = className.split(/\s+/);
  return classes.some((c) => prefixes.some((p) => c.startsWith(p))) ? '' : fallback;
}
