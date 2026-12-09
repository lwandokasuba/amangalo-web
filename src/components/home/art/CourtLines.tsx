import type { ArtProps } from './types';

/** Futsal court markings (40 × 20 m, to scale) in currentColor. Meant as a faint backdrop; lines stay 1.5px at any size. */
export function CourtLines({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 244 124" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden focusable="false">
      <path vectorEffect="non-scaling-stroke" d="M2 2h240v120H2zM122 2v120M2 17a36 36 0 0 1 36 36v18a36 36 0 0 1-36 36M242 17a36 36 0 0 0-36 36v18a36 36 0 0 0 36 36" />
      <circle vectorEffect="non-scaling-stroke" cx="122" cy="62" r="18" />
      <circle cx="122" cy="62" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
