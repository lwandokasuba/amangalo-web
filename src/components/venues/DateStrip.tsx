'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { addDays, fmtDate, parseDate } from '@/lib/venues/time';

export interface DaySummary { date: string; free: number; total: number; closed: boolean; firstFree: number | null }

/** Horizontal day picker. With `summary`, each day shows "8 free" / "Full" / "Closed". */
export function DateStrip({ dates, value, onChange, today, summary }: {
  dates: string[];
  value: string;
  onChange: (d: string) => void;
  today: string;
  summary?: Record<string, DaySummary>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Keep the selected day visible (the desk strip starts a week in the past).
    const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && ref.current) ref.current.scrollLeft = Math.max(0, el.offsetLeft - ref.current.offsetLeft - 16);
  }, [value]);
  const tomorrow = addDays(today, 1);
  return (
    <div ref={ref} role="tablist" aria-label="Day" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      {dates.map((d, i) => {
        const active = d === value;
        const { d: dayNum } = parseDate(d);
        const s = summary?.[d];
        const label = d === today ? 'Today' : d === tomorrow ? 'Tmrw' : fmtDate(d, { weekday: 'short' });
        const newMonth = i > 0 && parseDate(dates[i - 1]).m !== parseDate(d).m;
        const status = !s ? null : s.closed ? 'Closed' : s.free === 0 ? 'Full' : `${s.free} free`;
        return (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={`${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}${status ? `, ${status}` : ''}`}
            onClick={() => onChange(d)}
            className={cn(
              'flex shrink-0 flex-col items-center justify-center rounded-md border transition-colors',
              summary ? 'h-16 w-14' : 'h-14 w-12 lg:h-12',
              active ? 'border-accent bg-accent-soft text-fg' : 'border-border text-fg-2 hover:bg-hover',
            )}
          >
            <span className="text-2xs uppercase">{label}</span>
            <span className="text-md font-semibold tnum">
              {dayNum}
              {newMonth ? <span className="ml-0.5 text-[10px] font-medium uppercase text-fg-3">{fmtDate(d, { month: 'short' })}</span> : null}
            </span>
            {status ? (
              <span className={cn('text-[10px] leading-3 tnum', s!.free === 0 ? 'text-fg-3' : active ? 'text-accent-text' : 'text-success')}>{status}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
