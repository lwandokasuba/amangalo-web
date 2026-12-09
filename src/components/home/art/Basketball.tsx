import type { ArtProps } from './types';

/** Basketball in the brand gold, with seams in the on-accent colour. */
export function Basketball({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden focusable="false">
      <circle cx="32" cy="32" r="30" fill="var(--accent)" />
      <ellipse cx="22" cy="19" rx="9" ry="5.5" transform="rotate(-38 22 19)" fill="#fff" opacity=".22" />
      <path
        fill="none" stroke="var(--accent-fg)" strokeWidth="1.6" strokeLinecap="round" transform="rotate(-24 32 32)"
        d="M32 2v60M2 32h60M11.5 10Q27 32 11.5 54M52.5 10Q37 32 52.5 54"
      />
      <path fill="#000" opacity=".16" d="M58 17A30 30 0 0 1 17 58A38 38 0 0 0 58 17Z" />
    </svg>
  );
}
