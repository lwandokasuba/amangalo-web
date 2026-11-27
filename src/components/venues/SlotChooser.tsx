'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/notice';
import { cn } from '@/lib/cn';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtMinutes } from '@/lib/venues/time';
import type { SlotCell } from '@/lib/venues/types';
import { DateStrip } from './DateStrip';

export interface ChosenSlot { courtId: string; date: string; startMin: number; endMin: number; price: number }
interface CourtSlots { courtId: string; name: string; slots: SlotCell[] }

/** Free start times for a booking of `length` minutes, per court, on a chosen day. */
export function freeStarts(slots: SlotCell[], length: number, slotMinutes: number, current?: { startMin: number; endMin: number }) {
  const need = length / slotMinutes;
  const ok = (c: SlotCell) => c.state === 'free' || (current != null && c.start >= current.startMin && c.end <= current.endMin && c.state !== 'past');
  const out: { start: number; price: number }[] = [];
  for (let i = 0; i + need <= slots.length; i += 1) {
    const run = slots.slice(i, i + need);
    if (run.every(ok) && run.every((c, j) => j === 0 || c.start === run[j - 1].end)) {
      if (current && run[0].start === current.startMin) continue; // that's where it already is
      out.push({ start: run[0].start, price: run.reduce((a, c) => a + (c.price * slotMinutes) / 60, 0) });
    }
  }
  return out;
}

/**
 * Pick a new day, court and start time. `current` is the booking being moved: its own slot
 * counts as free on its court and day (so it can shift by an hour), but isn't offered as-is.
 */
export function SlotChooser({ venueId, dates, today, length, slotMinutes, current, value, onChange }: {
  venueId: string;
  dates: string[];
  today: string;
  length: number;
  slotMinutes: number;
  current?: { courtId: string; date: string; startMin: number; endMin: number };
  value: ChosenSlot | null;
  onChange: (s: ChosenSlot | null) => void;
}) {
  const [date, setDate] = useState(value?.date ?? current?.date ?? dates[0]);
  const [courts, setCourts] = useState<CourtSlots[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    setCourts(null);
    setError(false);
    fetch(`/api/venues/${venueId}/availability?date=${date}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((r: { courts: CourtSlots[] }) => { if (live) setCourts(r.courts); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [venueId, date]);

  return (
    <div className="space-y-3">
      <DateStrip dates={dates} value={date} onChange={(d) => { setDate(d); onChange(null); }} today={today} />
      {error ? <p className="text-sm text-live">Couldn’t load free times. Check your connection.</p> : null}
      {!courts && !error ? <Skeleton className="h-24" /> : null}
      {courts?.map((c) => {
        const own = current && current.courtId === c.courtId && current.date === date ? current : undefined;
        const starts = freeStarts(c.slots, length, slotMinutes, own);
        return (
          <section key={c.courtId} aria-label={c.name}>
            <h4 className="mb-1.5 text-2xs font-medium uppercase text-fg-3">{c.name}</h4>
            {starts.length ? (
              <div className="flex flex-wrap gap-1.5">
                {starts.map((s) => {
                  const on = value?.courtId === c.courtId && value.date === date && value.startMin === s.start;
                  return (
                    <button
                      key={s.start}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${c.name}, ${fmtMinutes(s.start)}, ${formatKwacha(s.price)}`}
                      onClick={() => onChange(on ? null : { courtId: c.courtId, date, startMin: s.start, endMin: s.start + length, price: s.price })}
                      className={cn('h-10 rounded border px-2.5 text-sm tnum', on ? 'border-accent bg-accent text-accent-fg' : 'border-border-strong hover:bg-hover')}
                    >
                      {fmtMinutes(s.start)}
                    </button>
                  );
                })}
              </div>
            ) : <p className="text-sm text-fg-3">No free {length}-minute slot.</p>}
          </section>
        );
      })}
    </div>
  );
}
