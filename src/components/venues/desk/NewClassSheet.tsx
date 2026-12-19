'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet, SHEET_STICKY_FOOTER } from '@/components/ui/sheet';
import { api, errorMessage, track } from '@/lib/client/api';
import { hoursFor } from '@/lib/venues/availability';
import { fmtDate, fmtMinutes } from '@/lib/venues/time';
import type { Venue } from '@/lib/venues/types';
import { newRequestId } from '../useVenueLive';
import { Chips } from './shared';

/** Adds a class: a court (or studio) held for a time, with spots people take. Can repeat weekly. */
export default function NewClassSheet({ venue, date, onClose, onDone }: { venue: Venue; date: string; onClose: () => void; onDone: () => void }) {
  const hours = hoursFor(venue, date);
  const times = hours ? Array.from({ length: (hours.close - hours.open) / venue.slotMinutes }, (_, i) => hours.open + i * venue.slotMinutes) : [];
  const courts = venue.courts.filter((c) => c.active);
  const [requestId] = useState(newRequestId);
  const [name, setName] = useState('');
  const [courtId, setCourtId] = useState(courts[0]?.id ?? '');
  const [start, setStart] = useState(times[0] ?? 0);
  const [minutes, setMinutes] = useState(60);
  const [spots, setSpots] = useState('12');
  const [price, setPrice] = useState('50');
  const [weeks, setWeeks] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<{ date: string; reason: string }[] | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ made: string[]; skipped: { date: string; reason: string }[] }>(`/api/venues/${venue.id}/classes`, {
        body: { requestId, courtId, date, startMin: start, endMin: start + minutes, name: name.trim(), spots: Number(spots) || 1, price: Number(price) || 0, weeks },
      });
      track('class_added', { weeks, made: res.made.length });
      if (!res.made.length) setError(res.skipped[0]?.reason ?? 'Could not add the class.');
      else if (res.skipped.length) setSkipped(res.skipped);
      else onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!hours) return <Sheet open onOpenChange={(o) => !o && onClose()} title="Add a class"><Notice tone="neutral">Closed on {fmtDate(date)}. Pick another day.</Notice></Sheet>;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Add a class" description={fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}>
      {skipped ? (
        <div className="space-y-3">
          <Notice tone="neutral" title="Added, with gaps">These weeks were skipped because the court was taken: {skipped.map((s) => fmtDate(s.date)).join(', ')}.</Notice>
          <Button className="w-full" onClick={onDone}>Done</Button>
        </div>
      ) : (
        <form onSubmit={add} className="space-y-3">
          <Field label="Class name" htmlFor="nc-name"><Input id="nc-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} placeholder="e.g. Morning HIIT" /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Where" htmlFor="nc-court"><Select id="nc-court" value={courtId} onChange={(e) => setCourtId(e.target.value)}>{courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Starts" htmlFor="nc-start"><Select id="nc-start" value={start} onChange={(e) => setStart(Number(e.target.value))}>{times.map((t) => <option key={t} value={t}>{fmtMinutes(t)}</option>)}</Select></Field>
            <Field label="Spots" htmlFor="nc-spots"><Input id="nc-spots" inputMode="numeric" value={spots} onChange={(e) => setSpots(e.target.value.replace(/\D/g, ''))} /></Field>
            <Field label="Price per person (K)" htmlFor="nc-price" hint="Members get their rate."><Input id="nc-price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} /></Field>
          </div>
          <Chips label="How long" value={minutes} onChange={setMinutes} options={[30, 60, 90, 120].filter((m) => m % venue.slotMinutes === 0).map((m) => ({ value: m, label: `${m} min` }))} />
          <Chips label="Repeat" value={weeks} onChange={setWeeks} options={[1, 4, 8, 12].map((w) => ({ value: w, label: w === 1 ? 'Just this day' : `${w} weeks` }))} />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className={SHEET_STICKY_FOOTER}><Button type="submit" className="w-full" loading={busy} disabled={!name.trim()}>Add class</Button></div>
        </form>
      )}
    </Sheet>
  );
}
