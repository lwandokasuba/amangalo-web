'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { fmtDate, parseDate } from '@/lib/venues/time';

/** Horizontal day picker; Today pinned first. */
export function DateStrip({ dates, value, onChange, today }: { dates: string[]; value: string; onChange: (d: string) => void; today: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the selected day visible (the desk strip starts a week in the past).
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && ref.current) ref.current.scrollLeft = Math.max(0, el.offsetLeft - ref.current.offsetLeft - 16);
  }, [value]);
  return (
    <div ref={ref} role="tablist" aria-label="Day" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      {dates.map((d) => {
        const active = d === value;
        const { d: dayNum } = parseDate(d);
        return (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(d)}
            className={cn(
              'flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-md border text-xs transition-colors lg:h-12',
              active ? 'border-accent bg-accent-soft text-fg' : 'border-border text-fg-2 hover:bg-hover',
            )}
          >
            <span className="text-2xs uppercase">{d === today ? 'Today' : fmtDate(d, { weekday: 'short' })}</span>
            <span className="text-md font-semibold tnum">{dayNum}</span>
          </button>
        );
      })}
    </div>
  );
}
