import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Basketball } from './art/Basketball';
import { CourtLines } from './art/CourtLines';
import { Football } from './art/Football';
import { Whistle } from './art/Whistle';

/**
 * Decorative art for the landing page. Everything here is aria-hidden, ignores the pointer and sits
 * behind the content, inside a <Parallax> block that clips it (so nothing can widen a 360px page).
 */

/** One floating piece. `drift` and `spin` are read by <Parallax>; without it the piece just sits still. */
function Drift({ drift, spin, className, children }: { drift: number; spin?: number; className?: string; children: ReactNode }) {
  return (
    <span data-drift={drift} data-spin={spin} className={cn('absolute block will-change-transform', className)}>
      {children}
    </span>
  );
}

function Layer({ children }: { children: ReactNode }) {
  return <div aria-hidden className="pointer-events-none absolute inset-0">{children}</div>;
}

/** Far layer of the hero: a faint court, tilted, that lags behind the scroll. */
export function HeroBackdrop() {
  return (
    <Layer>
      <Drift drift={0.14} className="-right-28 -top-8 w-[420px] text-border-strong opacity-50 lg:-right-44 lg:top-6 lg:w-[640px]">
        <CourtLines className="w-full -rotate-12" />
      </Drift>
    </Layer>
  );
}

/** Mid layer of the hero: balls tucked behind the product mockups, peeking out at the corners. */
export function HeroBalls() {
  return (
    <Layer>
      <Drift drift={0.03} spin={0.08} className="-right-6 -top-7 w-16 text-border-control lg:-right-6 lg:-top-10 lg:w-20">
        <Football className="w-full" />
      </Drift>
      <Drift drift={0.05} spin={-0.06} className="-bottom-8 -left-7 w-[88px] lg:-left-10 lg:w-24">
        <Basketball className="w-full" />
      </Drift>
    </Layer>
  );
}

/** Venue band: court markings behind the slot grid. */
export function VenueBackdrop() {
  return (
    <Layer>
      <Drift drift={-0.04} className="-bottom-6 -right-20 w-[400px] text-border-strong opacity-70 lg:-right-10 lg:w-[460px]">
        <CourtLines className="w-full -rotate-6" />
      </Drift>
    </Layer>
  );
}

/** Final call to action: balls turning in the corners, clear of the heading and buttons. They barely drift, so they stay put in the corners. */
export function CtaDecor() {
  return (
    <Layer>
      <Drift drift={-0.01} spin={0.12} className="-right-5 -top-5 w-14 text-border-control sm:-right-6 sm:-top-6 sm:w-20">
        <Football className="w-full" />
      </Drift>
      <Drift drift={0.01} spin={-0.1} className="-bottom-6 -left-6 w-14 sm:-bottom-8 sm:-left-8 sm:w-24">
        <Basketball className="w-full" />
      </Drift>
      <Drift drift={-0.02} className="left-[9%] top-6 hidden w-14 text-fg-3 md:block">
        <Whistle className="w-full -rotate-12" />
      </Drift>
    </Layer>
  );
}
