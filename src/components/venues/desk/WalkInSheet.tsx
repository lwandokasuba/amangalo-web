'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, track } from '@/lib/client/api';
import { guessNetwork } from '@/lib/venues/messages';
import { formatKwacha, priceBooking } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';
import { hoursFor } from '@/lib/venues/availability';
import type { Interval, Venue } from '@/lib/venues/types';
import { newRequestId } from '../useVenueLive';
import { Chips, durationLabel, fittingDurations } from './shared';

type Pay = 'none' | 'cash' | 'mtn' | 'airtel' | 'request';

/** Walk-in / phone booking in three taps: name, duration, Book. */
export default function WalkInSheet({ venue, date, courtId, start, intervals, onClose, onDone }: {
  venue: Venue; date: string; courtId: string; start: number; intervals: Interval[]; onClose: () => void; onDone: () => void;
}) {
  const court = venue.courts.find((c) => c.id === courtId)!;
  const close = hoursFor(venue, date)?.close ?? start + venue.slotMinutes;
  const durations = fittingDurations(start, close, venue.slotMinutes, intervals);
  const [minutes, setMinutes] = useState(durations.includes(60) ? 60 : durations[0] ?? venue.slotMinutes);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState<'walk_in' | 'phone' | 'whatsapp'>('walk_in');
  const [pay, setPay] = useState<Pay>('none');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId] = useState(newRequestId);
  const price = priceBooking(venue, court, date, start, start + minutes).total;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Add a name.'); return; }
    if (pay === 'request' && phone.replace(/\D/g, '').length < 9) { setError('Add the customer’s mobile-money number.'); return; }
    setBusy(true);
    setError(null);
    try {
      const method = pay === 'cash' ? 'cash' : pay === 'mtn' ? 'mtn' : pay === 'airtel' ? 'airtel' : null;
      const res = await api<{ id: string }>(`/api/venues/${venue.id}/bookings`, {
        body: {
          requestId, courtId, date, startMin: start, endMin: start + minutes, customerName: name.trim(), customerPhone: phone.trim() || null, source,
          ...(method && price > 0 ? { payment: { amount: price, method, ref: ref.trim() } } : {}),
        },
      });
      if (pay === 'request') {
        const network = guessNetwork(phone) ?? 'mtn';
        await api(`/api/venues/${venue.id}/bookings/${res.id}/collect`, { body: { phone: phone.trim(), network } }).catch(() => undefined);
      }
      track('walk_in_booked', { pay, source });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save. Check your connection.');
      setBusy(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={`${court.name} · ${fmtRange(start, start + minutes)}`} description={fmtDate(date)}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" htmlFor="wi-name"><Input id="wi-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus placeholder="Team or person" /></Field>
        {durations.length > 1 ? <Chips label="How long?" value={minutes} onChange={setMinutes} options={durations.map((d) => ({ value: d, label: durationLabel(d) }))} /> : null}
        <Chips label="Came in by" value={source} onChange={setSource} options={[{ value: 'walk_in', label: 'Walk-in' }, { value: 'phone', label: 'Phone' }, { value: 'whatsapp', label: 'WhatsApp' }]} />
        <Field label="Phone (optional)" htmlFor="wi-phone"><Input id="wi-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="097…" /></Field>
        <Chips
          label={`Payment · ${formatKwacha(price)}`}
          value={pay}
          onChange={setPay}
          options={[
            { value: 'none', label: 'Not yet' },
            { value: 'cash', label: 'Cash' },
            { value: 'mtn', label: 'MTN ref' },
            { value: 'airtel', label: 'Airtel ref' },
            ...(venue.paymentsConnected ? [{ value: 'request' as Pay, label: 'Send MoMo request' }] : []),
          ]}
        />
        {pay === 'mtn' || pay === 'airtel' ? <Field label="Transaction reference" htmlFor="wi-ref"><Input id="wi-ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={40} /></Field> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Book {formatKwacha(price)}</Button>
      </form>
    </Sheet>
  );
}
