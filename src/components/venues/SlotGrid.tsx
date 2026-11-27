'use client';

import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtMinutes } from '@/lib/venues/time';
import type { SlotCell, Sport } from '@/lib/venues/types';
import { Skeleton } from '@/components/ui/notice';
import { useVenueLive } from './useVenueLive';

export interface CourtSlots { courtId: string; name: string; sport: Sport; slots: SlotCell[] }

export function useAvailability(venueId: string, date: string, initial?: CourtSlots[]) {
  const [courts, setCourts] = useState<CourtSlots[] | null>(initial ?? null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    fetch(`/api/venues/${venueId}/availability?date=${date}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('load'))))
      .then((d: { courts: CourtSlots[] }) => setCourts(d.courts))
      .catch(() => setError('Couldn’t load availability. Check your connection.'));
  }, [venueId, date]);
  useEffect(() => {
    setCourts(null);
    load();
  }, [load]);
  useVenueLive(venueId, date, load);
  return { courts, error, reload: load };
}

/**
 * Public availability grid. Phones: one court at a time (chips), slots as rows.
 * Desktop: courts as columns. Free cells show the hourly price.
 */
export function SlotGrid({ courts, onPick, selected }: {
  courts: CourtSlots[] | null;
  onPick: (courtId: string, cell: SlotCell) => void;
  selected?: { courtId: string; start: number } | null;
}) {
  const [court, setCourt] = useState<string | null>(null);
  if (!courts) return <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>;
  if (!courts.length || courts.every((c) => !c.slots.length)) {
    return <p className="rounded-md border border-dashed border-border-strong p-6 text-sm text-fg-2">Closed that day. Try another day.</p>;
  }
  const active = courts.find((c) => c.courtId === court) ?? courts[0];
  const allFull = courts.every((c) => c.slots.every((s) => s.state !== 'free'));

  const cellButton = (c: CourtSlots, s: SlotCell) => {
    const free = s.state === 'free';
    const isSel = selected?.courtId === c.courtId && selected.start === s.start;
    const label = { free: formatKwacha(s.price), held: 'Held', busy: 'Booked', closed: 'Closed', past: '—' }[s.state];
    return (
      <button
        key={s.start}
        type="button"
        disabled={!free}
        onClick={() => onPick(c.courtId, s)}
        aria-label={`${c.name} ${fmtMinutes(s.start)} ${free ? `free, ${formatKwacha(s.price)} per hour` : label}`}
        aria-pressed={isSel}
        className={cn(
          'flex h-12 w-full items-center justify-between rounded border px-3 text-sm transition-colors lg:h-10',
          free && !isSel && 'border-border hover:border-accent hover:bg-accent-soft',
          isSel && 'border-accent bg-accent-soft',
          s.state === 'held' && 'border-dashed border-border-strong text-fg-3',
          (s.state === 'busy' || s.state === 'closed' || s.state === 'past') && 'border-transparent bg-surface text-fg-3',
        )}
      >
        <span className="tnum">{fmtMinutes(s.start)}</span>
        <span className={cn('tnum', free ? 'font-medium text-fg' : 'text-xs')}>{label}</span>
      </button>
    );
  };

  return (
    <div>
      {allFull ? <p className="mb-3 text-sm text-fg-2">Fully booked that day. Try another day.</p> : null}
      {courts.length > 1 ? (
        <div className="scrollbar-none -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 md:hidden" role="tablist" aria-label="Court">
          {courts.map((c) => (
            <button
              key={c.courtId}
              type="button"
              role="tab"
              aria-selected={c.courtId === active.courtId}
              onClick={() => setCourt(c.courtId)}
              className={cn('inline-flex h-10 shrink-0 items-center rounded-full border px-3 text-sm', c.courtId === active.courtId ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong text-fg-2')}
            >
              {c.name}
              <span className="ml-1.5 text-xs text-fg-3 tnum">{c.slots.filter((s) => s.state === 'free').length}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="md:hidden">
        <div className="grid grid-cols-2 gap-1.5">{active.slots.map((s) => cellButton(active, s))}</div>
      </div>
      <div className="hidden gap-3 md:grid" style={{ gridTemplateColumns: `repeat(${Math.min(courts.length, 4)}, minmax(0, 1fr))` }}>
        {courts.map((c) => (
          <section key={c.courtId} aria-label={c.name}>
            <h3 className="mb-2 truncate text-2xs font-medium uppercase text-fg-3">{c.name}</h3>
            <div className="space-y-1.5">{c.slots.map((s) => cellButton(c, s))}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
