import type { ArtProps } from './types';

/** Referee's whistle. Outline in currentColor, with a gold pea and ring. */
export function Whistle({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 64 48" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <circle cx="51" cy="9" r="4.5" stroke="var(--accent)" />
      <path d="M4 15h36a15 15 0 1 1-14.1 10H4z" fill="var(--surface)" />
      <path d="M29 15v5h9" />
      <circle cx="40" cy="30" r="4" fill="var(--accent)" stroke="none" />
    </svg>
  );
}
