'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { canGrow, grow, nextSelection, shrink, stillFree, type Selection } from '@/lib/venues/picker';
import { depositFor, priceBooking } from '@/lib/venues/pricing';
import { fmtDate, fmtMinutes } from '@/lib/venues/time';
import type { SlotCell } from '@/lib/venues/types';
import { DateStrip, type DaySummary } from './DateStrip';
import { RequestSheet, type PublicVenue } from './RequestSheet';
import { SelectionBar } from './SelectionBar';
import { SlotPicker, useAvailability, type CourtSlots } from './SlotGrid';

const MAX_MINUTES = 180;

export function VenueBooking({ venue, dates, today, initial }: { venue: PublicVenue; dates: string[]; today: string; initial: CourtSlots[] }) {
  const [date, setDate] = useState(today);
  const { courts, error, loading, reload } = useAvailability(venue.id, date, date === today ? initial : undefined);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [sheet, setSheet] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [summary, setSummary] = useState<Record<string, DaySummary>>({});
  const step = venue.slotMinutes;

  useEffect(() => {
    fetch(`/api/venues/${venue.id}/availability/summary`)
      .then((r) => r.json())
      .then((d: { days: DaySummary[] }) => setSummary(Object.fromEntries(d.days.map((x) => [x.date, x]))))
      .catch(() => undefined);
  }, [venue.id, courts]);

  // A live update may take the slot someone is looking at.
  useEffect(() => {
    if (selection && courts && !stillFree(selection, courts, step)) {
      setSelection(null);
      setSheet(false);
      setNotice('That slot was just taken. Pick another.');
    }
  }, [courts, selection, step]);

  const pickDate = (d: string) => { setDate(d); setSelection(null); setNotice(null); };
  const tap = (courtId: string, cell: SlotCell) => {
    setNotice(null);
    setSelection((cur) => nextSelection(cur, { courtId, start: cell.start }, courts ?? [], step, MAX_MINUTES));
  };

  const court = selection ? venue.courts.find((c) => c.id === selection.courtId) : null;
  const price = useMemo(() => (selection && court ? priceBooking(venue, court, date, selection.start, selection.end).total : 0), [selection, court, venue, date]);
  const growState = selection && courts ? canGrow(selection, courts, step, MAX_MINUTES) : { ok: false, reason: null };
  const day = summary[date];
  const full = courts && courts.length > 0 && courts.every((c) => c.slots.every((s) => s.state !== 'free'));
  const nextFree = full ? dates.find((d) => d > date && (summary[d]?.free ?? 0) > 0) : undefined;

  return (
    <div className="space-y-4">
      <DateStrip dates={dates} value={date} onChange={pickDate} today={today} summary={summary} />
      <p className="text-sm text-fg-2">
        <span className="font-medium text-fg">{date === today ? 'Today' : fmtDate(date, { weekday: 'long' })}, {fmtDate(date, { day: 'numeric', month: 'long' })}</span>
        {selection ? null : <span className="text-fg-3"> · Tap a start time</span>}
      </p>
      {error ? (
        <p className="flex items-center gap-2 text-sm text-live">{error} <Button size="sm" variant="secondary" onClick={reload}>Try again</Button></p>
      ) : null}
      {notice && !selection ? <p role="status" className="rounded-md border border-warning/50 p-3 text-sm text-fg-2">{notice}</p> : null}
      {full ? (
        <div className="rounded-md border border-dashed border-border-strong p-4 text-sm text-fg-2">
          Nothing free on {fmtDate(date)}.
          {nextFree ? (
            <> Next free: <span className="font-medium text-fg">{fmtDate(nextFree)}{summary[nextFree]?.firstFree != null ? ` from ${fmtMinutes(summary[nextFree].firstFree!)}` : ''}</span>.{' '}
              <Button size="sm" variant="secondary" className="ml-1" onClick={() => pickDate(nextFree)}>Go to {fmtDate(nextFree, { weekday: 'long' })}</Button></>
          ) : null}
        </div>
      ) : null}
      <SlotPicker courts={courts} selection={selection} onTap={tap} loading={loading} />
      {day && !full ? <p className="text-xs text-fg-3">{day.free} free of {day.total} slots this day. Prices are per hour.</p> : null}
      {selection && court ? (
        <SelectionBar
          title={court.name}
          date={date}
          start={selection.start}
          end={selection.end}
          price={price}
          deposit={depositFor(venue, price)}
          cta={venue.bookingMode === 'instant' ? 'Book' : 'Request'}
          canGrow={growState.ok}
          growReason={growState.reason}
          canShrink={selection.end - selection.start > step}
          onGrow={() => setSelection((s) => (s ? grow(s, step) : s))}
          onShrink={() => setSelection((s) => (s ? shrink(s, step) : s))}
          onClear={() => setSelection(null)}
          onContinue={() => setSheet(true)}
        />
      ) : null}
      {sheet && selection ? (
        <RequestSheet venue={venue} date={date} courtId={selection.courtId} startMin={selection.start} endMin={selection.end} onClose={() => setSheet(false)} />
      ) : null}
    </div>
  );
}
