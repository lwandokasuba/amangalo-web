'use client';

import { useState } from 'react';
import type { SlotCell } from '@/lib/venues/types';
import { DateStrip } from './DateStrip';
import { RequestSheet, type PublicVenue } from './RequestSheet';
import { SlotGrid, useAvailability, type CourtSlots } from './SlotGrid';

export function VenueBooking({ venue, dates, today, initial }: { venue: PublicVenue; dates: string[]; today: string; initial: CourtSlots[] }) {
  const [date, setDate] = useState(today);
  const { courts, error } = useAvailability(venue.id, date, date === today ? initial : undefined);
  const [pick, setPick] = useState<{ courtId: string; cell: SlotCell } | null>(null);

  const freeAfter = (courtId: string, cell: SlotCell) => {
    const slots = courts?.find((c) => c.courtId === courtId)?.slots ?? [];
    let n = 0;
    for (const s of slots.filter((x) => x.start >= cell.start)) {
      if (s.state !== 'free') break;
      n += 1;
    }
    return Math.max(1, n);
  };

  return (
    <div className="space-y-4">
      <DateStrip dates={dates} value={date} onChange={setDate} today={today} />
      {error ? <p className="text-sm text-live">{error}</p> : null}
      <SlotGrid courts={courts} onPick={(courtId, cell) => setPick({ courtId, cell })} selected={pick ? { courtId: pick.courtId, start: pick.cell.start } : null} />
      {pick ? (
        <RequestSheet venue={venue} date={date} courtId={pick.courtId} cell={pick.cell} freeAfter={freeAfter(pick.courtId, pick.cell)} onClose={() => setPick(null)} />
      ) : null}
    </div>
  );
}
