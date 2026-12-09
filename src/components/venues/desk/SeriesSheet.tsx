'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, track } from '@/lib/client/api';
import { cn } from '@/lib/cn';
import { hoursFor } from '@/lib/venues/availability';
import { formatKwacha, priceBooking } from '@/lib/venues/pricing';
import { expandWeekly } from '@/lib/venues/series';
import { fmtDate, fmtMinutes, weekday, WEEKDAYS } from '@/lib/venues/time';
import type { Venue } from '@/lib/venues/types';

const WEEK_OPTIONS = [4, 8, 12, 26];

/** A regular booking: a team's weekly night, or a company booking staff games for months. */
export default function SeriesSheet({ venue, date, onClose, onDone }: { venue: Venue; date: string; onClose: () => void; onDone: () => void }) {
  const [days, setDays] = useState<number[]>([weekday(date)]);
  const hours = hoursFor(venue, date) ?? { open: 360, close: 1320 };
  const times = Array.from({ length: (hours.close - hours.open) / venue.slotMinutes }, (_, i) => hours.open + i * venue.slotMinutes);
  const [start, setStart] = useState(times.find((t) => t >= 18 * 60) ?? times[0]);
  const [minutes, setMinutes] = useState(60);
  const [courtId, setCourtId] = useState(venue.courts.find((c) => c.active)?.id ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [weeks, setWeeks] = useState(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ seriesId: string; booked: string[]; conflicts: { date: string; reason: string }[] } | null>(null);

  const estimate = useMemo(() => {
    const court = venue.courts.find((c) => c.id === courtId);
    if (!court || !days.length) return null;
    const { dates } = expandWeekly(venue, { from: date, weekdays: days, weeks, startMin: start, endMin: start + minutes });
    return { sessions: dates.length, total: dates.reduce((a, d) => a + priceBooking(venue, court, d, start, start + minutes).total, 0), last: dates[dates.length - 1] };
  }, [venue, courtId, days, weeks, start, minutes, date]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Add a name.'); return; }
    if (!days.length) { setError('Pick at least one day.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ seriesId: string; booked: string[]; conflicts: { date: string; reason: string }[] }>(`/api/venues/${venue.id}/series`, {
        body: { courtId, weekdays: days, startMin: start, endMin: start + minutes, from: date, until: null, customerName: name.trim(), customerPhone: phone.trim() || null, note: note.trim(), weeks },
      });
      track('series_created', { sessions: res.booked.length, days: days.length, weeks });
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the regular booking.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <Sheet open onOpenChange={(o) => !o && onDone()} title={`${result.booked.length} sessions booked`}>
        {result.conflicts.length ? (
          <Notice title={`${result.conflicts.length} skipped`}>
            <ul className="list-disc pl-4">{result.conflicts.map((c) => <li key={c.date}>{fmtDate(c.date)}: {c.reason}</li>)}</ul>
            <p className="mt-2">Move those sessions one by one from the desk, or pick another time for them.</p>
          </Notice>
        ) : <Notice tone="success">Every session fitted.</Notice>}
        <Button className="mt-4 w-full" onClick={onDone}>Done</Button>
      </Sheet>
    );
  }

  const label = days.length ? days.map((d) => WEEKDAYS[d]).join(' & ') : 'day';
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Regular booking" description="Same court and time every week: a team night, or a company booking for months">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Team, company or name" htmlFor="se-name"><Input id="se-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus placeholder="e.g. Zanaco staff" /></Field>
        <Field label="Phone (optional)" htmlFor="se-phone"><Input id="se-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Days</legend>
          <div className="flex flex-wrap gap-1">
            {WEEKDAYS.map((d, i) => (
              <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => setDays((ds) => (ds.includes(i) ? ds.filter((x) => x !== i) : [...ds, i].sort()))}
                className={cn('h-10 w-12 rounded border text-sm', days.includes(i) ? 'border-accent bg-accent-soft font-medium' : 'border-border-strong text-fg-2')}>{d}</button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Court" htmlFor="se-court"><Select id="se-court" value={courtId} onChange={(e) => setCourtId(e.target.value)}>{venue.courts.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Start" htmlFor="se-start"><Select id="se-start" value={start} onChange={(e) => setStart(Number(e.target.value))}>{times.map((t) => <option key={t} value={t}>{fmtMinutes(t)}</option>)}</Select></Field>
          <Field label="Length" htmlFor="se-len"><Select id="se-len" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>{[venue.slotMinutes, 60, 90, 120].filter((m, i, a) => m >= venue.slotMinutes && m % venue.slotMinutes === 0 && a.indexOf(m) === i).map((m) => <option key={m} value={m}>{m} min</option>)}</Select></Field>
          <Field label="For" htmlFor="se-weeks"><Select id="se-weeks" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>{WEEK_OPTIONS.map((w) => <option key={w} value={w}>{w === 26 ? '26 weeks (6 months)' : `${w} weeks`}</option>)}</Select></Field>
        </div>
        <Field label="Note (optional)" htmlFor="se-note"><Input id="se-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="e.g. invoiced monthly" /></Field>
        {estimate ? (
          <p className="rounded-md border border-border px-3 py-2 text-sm text-fg-2">
            <span className="font-medium text-fg tnum">{estimate.sessions} sessions</span> from {fmtDate(date)}{estimate.last ? ` to ${fmtDate(estimate.last)}` : ''} · about <span className="font-medium text-fg tnum">{formatKwacha(estimate.total)}</span> in total. Payments can be recorded per session or for the whole block.
          </p>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Book every {label}</Button>
      </form>
    </Sheet>
  );
}
