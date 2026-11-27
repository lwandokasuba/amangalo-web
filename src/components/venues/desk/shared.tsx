'use client';

import { cn } from '@/lib/cn';
import { overlaps } from '@/lib/venues/intervals';
import type { Interval } from '@/lib/venues/types';

export function Chips<T extends string | number>({ options, value, onChange, label }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
            className={cn('h-11 rounded border px-3 text-sm lg:h-9', value === o.value ? 'border-accent bg-accent-soft font-medium text-fg' : 'border-border-strong text-fg-2')}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Durations that fit from `start` before the next taken interval or closing time. */
export function fittingDurations(start: number, close: number, step: number, intervals: Interval[], max = 240) {
  const out: number[] = [];
  for (let d = step; start + d <= close && d <= max; d += step) {
    if (intervals.some((i) => overlaps(i, { s: start, e: start + d }))) break;
    out.push(d);
  }
  return out;
}

export const durationLabel = (m: number) => (m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60) ? `${Math.floor(m / 60)} h ` : ''}${m % 60} min`);

export const METHOD_LABEL = { cash: 'Cash', mtn: 'MTN MoMo', airtel: 'Airtel Money', zamtel: 'Zamtel', bank: 'Bank', online: 'Mobile money (online)', other: 'Other' } as const;
