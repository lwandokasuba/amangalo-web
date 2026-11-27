'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, Clock, Lightbulb } from 'lucide-react';
import { cn } from '@/lib/cn';
import { buildRows, PERIOD_LABEL, runPosition, type Selection } from '@/lib/venues/picker';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtMinutes } from '@/lib/venues/time';
import type { SlotCell, Sport } from '@/lib/venues/types';
import { SPORT_LABEL } from '@/lib/venues/types';
import { Skeleton } from '@/components/ui/notice';
import { useVenueLive } from './useVenueLive';

export interface CourtSlots { courtId: string; name: string; sport: Sport; lit?: boolean; surface?: string; slots: SlotCell[] }

/** Availability for a date. Keeps the previous grid (dimmed) while a new day loads. */
export function useAvailability(venueId: string, date: string, initial?: CourtSlots[]) {
  const [courts, setCourts] = useState<CourtSlots[] | null>(initial ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    setLoading(true);
    fetch(`/api/venues/${venueId}/availability?date=${date}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('load'))))
      .then((d: { courts: CourtSlots[] }) => setCourts(d.courts))
      .catch(() => setError('Couldn’t load availability. Check your connection.'))
      .finally(() => setLoading(false));
  }, [venueId, date]);
  useEffect(() => { load(); }, [load]);
  useVenueLive(venueId, date, load);
  return { courts, error, loading, reload: load };
}

const STATE_TEXT: Record<SlotCell['state'], string> = { free: 'free', held: 'held', busy: 'booked', closed: 'closed', past: 'passed' };

/**
 * Time-by-court matrix: rows are start times grouped into Morning/Afternoon/Evening,
 * columns are courts. Tap to start, tap below to extend. Every state has a text label.
 */
export function SlotPicker({ courts, selection, onTap, loading }: {
  courts: CourtSlots[] | null;
  selection: Selection | null;
  onTap: (courtId: string, cell: SlotCell) => void;
  loading?: boolean;
}) {
  const [pastOpen, setPastOpen] = useState(false);
  const [sport, setSport] = useState<Sport | 'all'>('all');

  if (!courts) {
    return (
      <div className="grid grid-cols-[44px_repeat(2,minmax(0,1fr))] gap-1">
        {Array.from({ length: 18 }, (_, i) => <Skeleton key={i} className={cn('h-12 lg:h-9', i % 3 === 0 && 'w-8 bg-transparent')} />)}
      </div>
    );
  }
  const sports = [...new Set(courts.map((c) => c.sport))];
  const shown = sport === 'all' ? courts : courts.filter((c) => c.sport === sport);
  if (!shown.length || shown.every((c) => !c.slots.length)) {
    return <p className="rounded-md border border-dashed border-border-strong p-6 text-sm text-fg-2">Closed that day. Try another day.</p>;
  }
  const { past, groups } = buildRows(shown);
  const single = shown.length === 1;
  const scroll = shown.length > 3;
  const cols = `44px repeat(${shown.length}, minmax(${scroll ? '88px' : '0'}, 1fr))`;
  const cellOf = (c: CourtSlots, t: number) => c.slots.find((s) => s.start === t);
  const selected = (c: CourtSlots, s: SlotCell) => Boolean(selection && selection.courtId === c.courtId && s.start >= selection.start && s.start < selection.end);

  const renderRow = (t: number) => (
    <div key={t} className="contents">
      <span className="flex h-12 items-start pt-1.5 text-xs text-fg-3 tnum lg:h-9 lg:items-center lg:pt-0">{fmtMinutes(t)}</span>
      {shown.map((c) => {
        const s = cellOf(c, t);
        if (!s) return <span key={c.courtId} aria-hidden />;
        const idx = c.slots.indexOf(s);
        const isSel = selected(c, s);
        const { joinUp, joinDown } = runPosition(c.slots, idx, (a, b) =>
          (selected(c, a) && selected(c, b)) || (!selected(c, a) && !selected(c, b) && a.state === b.state && (a.state === 'busy' || a.state === 'held')));
        const free = s.state === 'free';
        const peak = s.tier === 'peak';
        const label = `${c.name}, ${fmtMinutes(s.start)}, ${STATE_TEXT[s.state]}${free ? `, ${formatKwacha(s.price)} per hour${peak ? ', peak' : ''}` : ''}${isSel ? ', selected' : ''}`;
        return (
          <button
            key={c.courtId}
            type="button"
           
            disabled={!free && !isSel}
            aria-pressed={isSel}
            aria-label={label}
            onClick={() => onTap(c.courtId, s)}
            className={cn(
              'relative flex h-12 min-w-0 items-center justify-between gap-1 rounded border px-2.5 text-left text-sm transition-colors lg:h-9',
              joinUp && 'mt-[-5px] h-[53px] rounded-t-none border-t-0 lg:h-[41px]',
              joinDown && 'rounded-b-none',
              free && !isSel && 'border-border hover:border-accent hover:bg-accent-soft',
              isSel && 'border-accent bg-accent-soft text-fg',
              s.state === 'held' && 'border-dashed border-border-strong bg-[repeating-linear-gradient(135deg,transparent_0_5px,var(--hover)_5px_10px)] text-fg-3',
              s.state === 'busy' && 'border-transparent bg-surface text-fg-3',
              s.state === 'closed' && 'border-transparent bg-[repeating-linear-gradient(135deg,var(--surface)_0_5px,var(--hover)_5px_10px)] text-fg-3',
              s.state === 'past' && 'border-transparent text-fg-3 opacity-50',
            )}
          >
            {isSel ? (
              !joinUp ? <span className="flex items-center gap-1 truncate font-medium"><Check size={14} aria-hidden className="shrink-0 text-accent-text" />{single || !scroll ? `${fmtMinutes(selection!.start)}–${fmtMinutes(selection!.end)}` : fmtMinutes(selection!.start)}</span> : <span />
            ) : free ? (
              <>
                {single ? <span className="text-fg-2 tnum">{fmtMinutes(s.start)}</span> : null}
                <span className={cn('flex flex-col leading-tight', single && 'items-end')}>
                  <span className={cn('tnum', peak ? 'font-semibold' : 'font-medium')}>{formatKwacha(s.price)}</span>
                  {peak ? <span className="text-[10px] font-medium uppercase tracking-wide text-accent-text">Peak</span> : null}
                </span>
              </>
            ) : !joinUp ? (
              <span className="flex items-center gap-1 truncate text-xs">
                {s.state === 'held' ? <Clock size={12} aria-hidden /> : null}
                {s.state === 'held' ? 'Held' : s.state === 'busy' ? 'Booked' : s.state === 'closed' ? 'Closed' : ''}
              </span>
            ) : <span />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div aria-busy={loading || undefined} className={cn('transition-opacity', loading && 'opacity-60')}>
      {sports.length > 1 && courts.length > 3 ? (
        <div className="scrollbar-none -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0" role="tablist" aria-label="Sport">
          {(['all', ...sports] as const).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={sport === s} onClick={() => setSport(s)}
              className={cn('inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-sm', sport === s ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong text-fg-2')}>
              {s === 'all' ? 'All courts' : SPORT_LABEL[s]}
            </button>
          ))}
        </div>
      ) : null}
      <div className={cn(scroll && '-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0')}>
        <div role="group" aria-label="Free times by court" className="grid gap-x-1.5 gap-y-1" style={{ gridTemplateColumns: cols }}>
          <div className="contents">
            <span aria-hidden className="sticky top-12 z-10 bg-bg/95 lg:top-0" />
            {shown.map((c) => (
              <div key={c.courtId} className="sticky top-12 z-10 flex h-11 min-w-0 flex-col justify-center bg-bg/95 backdrop-blur lg:top-0">
                <span className="truncate text-sm font-medium">{c.name}</span>
                <span className="flex items-center gap-1 truncate text-2xs text-fg-3">
                  {SPORT_LABEL[c.sport]}{c.surface ? ` · ${c.surface}` : ''}
                  {c.lit ? <Lightbulb size={10} aria-label="Floodlit" className="shrink-0" /> : null}
                </span>
              </div>
            ))}
          </div>
          {past.length ? (
            <div className="contents">
              <button type="button" onClick={() => setPastOpen((o) => !o)} aria-expanded={pastOpen}
                className="col-span-full flex h-8 items-center gap-1 text-xs text-fg-3 hover:text-fg-2">
                <ChevronDown size={14} aria-hidden className={cn('transition-transform', pastOpen && 'rotate-180')} />
                Earlier today · {past.length} passed
              </button>
            </div>
          ) : null}
          {pastOpen ? past.map(renderRow) : null}
          {groups.map((g) => {
            const free = g.starts.reduce((n, t) => n + shown.filter((c) => cellOf(c, t)?.state === 'free').length, 0);
            return [
              <div key={`h-${g.period}`} className="contents">
                <div className="col-span-full mt-2 flex h-7 items-end justify-between border-b border-border pb-1 text-2xs font-medium uppercase text-fg-3">
                  <span>{PERIOD_LABEL[g.period]}</span>
                  <span className="normal-case tracking-normal tnum">{free ? `${free} free` : 'Full'}</span>
                </div>
              </div>,
              ...g.starts.map(renderRow),
            ];
          })}
        </div>
      </div>
    </div>
  );
}
