'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, track } from '@/lib/client/api';
import { store } from '@/lib/client/storage';
import { cn } from '@/lib/cn';
import { depositFor, formatKwacha, priceBooking } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';
import type { SlotCell, Venue } from '@/lib/venues/types';
import { newRequestId } from './useVenueLive';

export type PublicVenue = Pick<Venue, 'id' | 'slug' | 'name' | 'slotMinutes' | 'courts' | 'priceRules' | 'deposit' | 'bookingMode' | 'cancelCutoffHours' | 'payTo' | 'paymentsConnected' | 'holdMinutes'>;

const ME_KEY = 'ama.bookings';

export function rememberBooking(token: string) {
  const list = store.get<string[]>(ME_KEY, []);
  store.set(ME_KEY, [token, ...list.filter((t) => t !== token)].slice(0, 20));
}

/** Player-facing: request (or book) a slot with just a name and phone. No account needed. */
export function RequestSheet({ venue, date, courtId, cell, freeAfter, onClose }: {
  venue: PublicVenue;
  date: string;
  courtId: string;
  cell: SlotCell;
  /** Consecutive free cells from this one (for duration choices). */
  freeAfter: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const court = venue.courts.find((c) => c.id === courtId)!;
  const durations = Array.from({ length: Math.min(freeAfter, Math.floor(180 / venue.slotMinutes)) }, (_, i) => (i + 1) * venue.slotMinutes);
  const [minutes, setMinutes] = useState(durations.includes(60) ? 60 : durations[0]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId] = useState(newRequestId);

  useEffect(() => {
    const saved = store.get<{ name?: string; phone?: string }>('ama.contact', {});
    if (saved.name) setName(saved.name);
    if (saved.phone) setPhone(saved.phone);
  }, []);

  const price = priceBooking(venue, court, date, cell.start, cell.start + minutes).total;
  const deposit = depositFor(venue, price);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || phone.replace(/\D/g, '').length < 9) { setError('Add your name and a phone number the venue can reach.'); return; }
    setBusy(true);
    setError(null);
    store.set('ama.contact', { name: name.trim(), phone: phone.trim() });
    try {
      const res = await api<{ token: string | null; status: string }>(`/api/venues/${venue.id}/bookings`, {
        anonymous: true,
        body: { requestId, courtId, date, startMin: cell.start, endMin: cell.start + minutes, customerName: name.trim(), customerPhone: phone.trim(), source: 'online' },
      });
      track('booking_requested', { mode: venue.bookingMode, deposit: deposit > 0 });
      if (res.token) {
        rememberBooking(res.token);
        router.push(`/b/${res.token}?new=1`);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send. Check your connection and try again.');
      setBusy(false);
    }
  };

  const instant = venue.bookingMode === 'instant';
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={`${court.name} · ${fmtDate(date)}`} description={fmtRange(cell.start, cell.start + minutes)}>
      <form onSubmit={submit} className="space-y-4">
        {durations.length > 1 ? (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">How long?</legend>
            <div className="flex flex-wrap gap-1.5">
              {durations.map((d) => (
                <button key={d} type="button" onClick={() => setMinutes(d)} aria-pressed={minutes === d}
                  className={cn('h-11 rounded border px-3 text-sm', minutes === d ? 'border-accent bg-accent-soft font-medium' : 'border-border-strong text-fg-2')}>
                  {d % 60 === 0 ? `${d / 60} h` : `${(d / 60).toFixed(1)} h`}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        <Field label="Your name or team" htmlFor="rq-name"><Input id="rq-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" /></Field>
        <Field label="Phone (WhatsApp)" htmlFor="rq-phone" hint="Only the venue sees this."><Input id="rq-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} autoComplete="tel" placeholder="097…" /></Field>
        <div className="rounded-md border border-border p-3 text-sm">
          <div className="flex justify-between"><span className="text-fg-2">Price</span><span className="font-semibold tnum">{formatKwacha(price)}</span></div>
          {deposit > 0 ? <div className="mt-1 flex justify-between"><span className="text-fg-2">Deposit to secure it</span><span className="tnum">{formatKwacha(deposit)}</span></div> : null}
          <p className="mt-2 text-xs text-fg-3">
            {instant
              ? deposit > 0 ? 'Pay the deposit by mobile money to lock the slot.' : 'Booked straight away. Pay at the venue.'
              : `${venue.name} confirms requests${deposit > 0 ? ', then you pay the deposit by mobile money' : ''}. We hold the slot for you meanwhile.`}
            {' '}Free cancellation up to {venue.cancelCutoffHours}h before.
          </p>
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" loading={busy}>{instant ? `Book ${formatKwacha(price)}` : 'Request this slot'}</Button>
      </form>
    </Sheet>
  );
}
