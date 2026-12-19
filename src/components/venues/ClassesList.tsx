'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LIST, ROW } from '@/components/home/CompetitionList';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';

const TakeSpotSheet = dynamic(() => import('./TakeSpotSheet'), { ssr: false });

export interface PublicClass { id: string; date: string; startMin: number; endMin: number; courtId: string; name: string; price: number; spots: number; left: number }

/** The week's classes on a venue page, server-rendered; taking a spot opens a small sheet. */
export function ClassesList({ venueId, venueName, items, courtName }: { venueId: string; venueName: string; items: PublicClass[]; courtName: Record<string, string> }) {
  const [open, setOpen] = useState<PublicClass | null>(null);
  const [taken, setTaken] = useState<Record<string, true>>({});
  return (
    <>
      <ul className={LIST}>
        {items.map((c) => (
          <li key={c.id} className={ROW}>
            <span className="min-w-0 flex-1 py-2">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block truncate text-xs text-fg-3 tnum">{fmtDate(c.date)} · {fmtRange(c.startMin, c.endMin)} · {courtName[c.courtId] ?? ''} · {formatKwacha(c.price)}</span>
            </span>
            <span className="text-xs text-fg-2 tnum">{c.left ? `${c.left} left` : 'Full'}</span>
            {taken[c.id] ? <span className="text-sm font-semibold text-success">You’re in</span> : (
              <Button size="sm" variant="secondary" disabled={!c.left} onClick={() => setOpen(c)}>Take a spot</Button>
            )}
          </li>
        ))}
      </ul>
      {open ? <TakeSpotSheet venueId={venueId} venueName={venueName} cls={open} onClose={() => setOpen(null)} onTaken={() => { setTaken((t) => ({ ...t, [open.id]: true })); setOpen(null); }} /> : null}
    </>
  );
}
