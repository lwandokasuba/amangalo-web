'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, track } from '@/lib/client/api';
import { hoursFor } from '@/lib/venues/availability';
import { fmtDate, fmtMinutes, weekday, WEEKDAYS } from '@/lib/venues/time';
import type { Venue } from '@/lib/venues/types';

/** Weekly team slot, booked 8 weeks ahead in one go. */
export default function SeriesSheet({ venue, date, onClose, onDone }: { venue: Venue; date: string; onClose: () => void; onDone: () => void }) {
  const [day, setDay] = useState(weekday(date));
  const hours = hoursFor(venue, date) ?? { open: 360, close: 1320 };
  const times = Array.from({ length: (hours.close - hours.open) / venue.slotMinutes }, (_, i) => hours.open + i * venue.slotMinutes);
  const [start, setStart] = useState(times.find((t) => t >= 18 * 60) ?? times[0]);
  const [minutes, setMinutes] = useState(60);
  const [courtId, setCourtId] = useState(venue.courts.find((c) => c.active)?.id ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [weeks, setWeeks] = useState(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ booked: string[]; conflicts: { date: string; reason: string }[] } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Add a name.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ booked: string[]; conflicts: { date: string; reason: string }[] }>(`/api/venues/${venue.id}/series`, {
        body: { courtId, weekday: day, startMin: start, endMin: start + minutes, from: date, until: null, customerName: name.trim(), customerPhone: phone.trim() || null, weeks },
      });
      track('series_created', { weeks: res.booked.length });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the weekly booking.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <Sheet open onOpenChange={(o) => !o && onDone()} title={`${result.booked.length} weeks booked`}>
        {result.conflicts.length ? (
          <Notice title={`${result.conflicts.length} skipped`}>
            <ul className="list-disc pl-4">{result.conflicts.map((c) => <li key={c.date}>{fmtDate(c.date)}: {c.reason}</li>)}</ul>
          </Notice>
        ) : <Notice tone="success">Every week fitted.</Notice>}
        <Button className="mt-4 w-full" onClick={onDone}>Done</Button>
      </Sheet>
    );
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Weekly booking" description="Same court, same time, every week">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Team or name" htmlFor="se-name"><Input id="se-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus /></Field>
        <Field label="Phone (optional)" htmlFor="se-phone"><Input id="se-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Day" htmlFor="se-day"><Select id="se-day" value={day} onChange={(e) => setDay(Number(e.target.value))}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>
          <Field label="Court" htmlFor="se-court"><Select id="se-court" value={courtId} onChange={(e) => setCourtId(e.target.value)}>{venue.courts.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Start" htmlFor="se-start"><Select id="se-start" value={start} onChange={(e) => setStart(Number(e.target.value))}>{times.map((t) => <option key={t} value={t}>{fmtMinutes(t)}</option>)}</Select></Field>
          <Field label="Length" htmlFor="se-len"><Select id="se-len" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>{[venue.slotMinutes, 60, 90, 120].filter((m, i, a) => m >= venue.slotMinutes && m % venue.slotMinutes === 0 && a.indexOf(m) === i).map((m) => <option key={m} value={m}>{m} min</option>)}</Select></Field>
        </div>
        <Field label="Weeks" htmlFor="se-weeks"><Select id="se-weeks" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>{[4, 8, 12].map((w) => <option key={w} value={w}>{w} weeks</option>)}</Select></Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Book every {WEEKDAYS[day]}</Button>
      </form>
    </Sheet>
  );
}
