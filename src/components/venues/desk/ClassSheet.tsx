'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { Sheet } from '@/components/ui/sheet';
import { can, type Role } from '@/lib/access';
import { api, errorMessage } from '@/lib/client/api';
import { spotsLeft } from '@/lib/venues/members';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';
import type { Venue } from '@/lib/venues/types';
import type { DeskBooking } from './types';

/** A class at the desk: who's coming, check them in, mark paid; managers can cancel it. */
export default function ClassSheet({ venue, booking: b, role, onClose, onChanged, onDone }: { venue: Venue; booking: DeskBooking; role: Role; onClose: () => void; onChanged: () => void; onDone: () => void }) {
  const c = b.class!;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const court = venue.courts.find((x) => x.id === b.courtId)?.name ?? 'Court';

  const act = async (key: string, path: string, body: unknown, then: () => void) => {
    setBusy(key);
    setError(null);
    try {
      await api(path, { body });
      then();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  const person = (aid: string, action: 'check_in' | 'paid' | 'remove') => act(`${aid}-${action}`, `/api/venues/${venue.id}/classes/${b.id}/attendees/${aid}`, { action }, onChanged);

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={c.name} description={`${fmtDate(b.date)} · ${fmtRange(b.startMin, b.endMin)} · ${court}`}>
      <div className="space-y-4">
        <p className="text-sm text-fg-2 tnum">{c.attendees.length} of {c.spots} spots taken · {spotsLeft(c)} left · {formatKwacha(c.price)} each</p>
        {c.attendees.length ? (
          <ul className="divide-y divide-border rounded-md border border-border">
            {c.attendees.map((a) => (
              <li key={a.id} className="flex min-h-12 flex-wrap items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a.name}</span>
                  <span className="block text-xs text-fg-3 tnum">{a.memberId ? 'Member · ' : ''}{formatKwacha(a.price)}</span>
                </span>
                {a.paid ? <Pill tone="success" dot>Paid</Pill> : <Button size="sm" variant="ghost" loading={busy === `${a.id}-paid`} onClick={() => void person(a.id, 'paid')}>Paid</Button>}
                {a.checkedInAt ? <Pill tone="neutral"><Check size={12} aria-hidden /> In</Pill> : <Button size="sm" variant="secondary" loading={busy === `${a.id}-check_in`} onClick={() => void person(a.id, 'check_in')}>Check in</Button>}
                {!a.paid || can(role, 'money') ? <Button size="sm" variant="ghost" aria-label={`Remove ${a.name}`} loading={busy === `${a.id}-remove`} onClick={() => void person(a.id, 'remove')}>Remove</Button> : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-fg-3">Nobody yet. People take spots from your venue page.</p>}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {can(role, 'settings') ? (
          <Button variant="ghost" loading={busy === 'cancel'} onClick={() => void act('cancel', `/api/venues/${venue.id}/bookings/${b.id}/cancel`, { reason: 'Class cancelled' }, onDone)}>Cancel this class</Button>
        ) : null}
      </div>
    </Sheet>
  );
}
