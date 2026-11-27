'use client';

import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, track } from '@/lib/client/api';
import { hoursFor } from '@/lib/venues/availability';
import { cancelText, waLink } from '@/lib/venues/messages';
import { fmtDate, fmtMinutes, fmtRange } from '@/lib/venues/time';
import type { Venue } from '@/lib/venues/types';
import { newRequestId } from '../useVenueLive';
import { Chips } from './shared';

interface Affected { id: string; code: string; courtId: string; startMin: number; endMin: number; date: string; customerName: string; customerPhone: string | null; price: number; paid: number; depositDue: number }
type Reason = 'power_cut' | 'maintenance' | 'private_event' | 'other';
const REASON_TEXT: Record<Reason, string> = { power_cut: 'Power cut', maintenance: 'Maintenance', private_event: 'Private event', other: 'Other' };

/** Block courts for a time range; shows affected bookings and lets staff cancel + message them. */
export default function BlockSheet({ venue, date, onClose, onDone }: { venue: Venue; date: string; onClose: () => void; onDone: () => void }) {
  const hours = hoursFor(venue, date);
  const times = hours ? Array.from({ length: (hours.close - hours.open) / venue.slotMinutes + 1 }, (_, i) => hours.open + i * venue.slotMinutes) : [];
  const courts = venue.courts.filter((c) => c.active);
  const [courtIds, setCourtIds] = useState<string[]>(courts.map((c) => c.id));
  const [from, setFrom] = useState(times[0] ?? 0);
  const [to, setTo] = useState(times[times.length - 1] ?? 0);
  const [reason, setReason] = useState<Reason>('power_cut');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [affected, setAffected] = useState<Affected[] | null>(null);
  const [cancelled, setCancelled] = useState<Affected[] | null>(null);
  const [requestId] = useState(newRequestId);

  const submit = async (cancelAffected: boolean) => {
    if (!courtIds.length || to <= from) { setError('Pick courts and a time range.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ blocked: boolean; affected: Affected[] }>(`/api/venues/${venue.id}/blocks`, {
        body: { requestId, courtIds, date, startMin: from, endMin: to, reason, note, cancelAffected },
      });
      if (!res.blocked) setAffected(res.affected);
      else {
        track('time_blocked', { reason, cancelled: res.affected.length });
        if (res.affected.length) setCancelled(res.affected);
        else onDone();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not block that time.');
    } finally {
      setBusy(false);
    }
  };

  const courtName = (id: string) => venue.courts.find((c) => c.id === id)?.name ?? 'Court';
  const v = { name: venue.name, courts: venue.courts, payTo: venue.payTo };

  if (cancelled) {
    return (
      <Sheet open onOpenChange={(o) => !o && onDone()} title="Blocked. Tell the customers" description={`${cancelled.length} booking${cancelled.length === 1 ? '' : 's'} cancelled`}>
        <ul className="space-y-2">
          {cancelled.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
              <span className="min-w-0"><span className="block truncate font-medium">{b.customerName}</span><span className="text-xs text-fg-3">{courtName(b.courtId)} · {fmtRange(b.startMin, b.endMin)}{b.paid ? ` · paid K${b.paid}, refund due` : ''}</span></span>
              {b.customerPhone ? (
                <a className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded border border-success/60 px-3 text-success" target="_blank" rel="noopener noreferrer" href={waLink(b.customerPhone, cancelText(v, b, REASON_TEXT[reason]))}><MessageCircle size={14} aria-hidden /> Message</a>
              ) : <span className="text-xs text-fg-3">No phone</span>}
            </li>
          ))}
        </ul>
        <Button className="mt-4 w-full" onClick={onDone}>Done</Button>
      </Sheet>
    );
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Block time" description={fmtDate(date)}>
      <div className="space-y-4">
        <Chips label="Why?" value={reason} onChange={setReason} options={(Object.keys(REASON_TEXT) as Reason[]).map((r) => ({ value: r, label: REASON_TEXT[r] }))} />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Courts</legend>
          <div className="flex flex-wrap gap-1.5">
            {courts.map((c) => (
              <label key={c.id} className="inline-flex h-10 items-center gap-2 rounded border border-border-strong px-3 text-sm">
                <input type="checkbox" className="accent-[var(--accent)]" checked={courtIds.includes(c.id)} onChange={(e) => setCourtIds((cur) => (e.target.checked ? [...cur, c.id] : cur.filter((x) => x !== c.id)))} />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <Field label="From" htmlFor="bl-from"><Select id="bl-from" value={from} onChange={(e) => setFrom(Number(e.target.value))}>{times.slice(0, -1).map((t) => <option key={t} value={t}>{fmtMinutes(t)}</option>)}</Select></Field>
          <Field label="Until" htmlFor="bl-to"><Select id="bl-to" value={to} onChange={(e) => setTo(Number(e.target.value))}>{times.slice(1).map((t) => <option key={t} value={t}>{fmtMinutes(t)}</option>)}</Select></Field>
        </div>
        <Field label="Note (optional)" htmlFor="bl-note"><Input id="bl-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="ZESCO load-shedding" /></Field>
        {affected ? (
          <Notice tone="error" title={`${affected.length} booking${affected.length === 1 ? ' is' : 's are'} in this time`}>
            <ul className="mt-1 list-disc pl-4">{affected.map((b) => <li key={b.id}>{b.customerName} · {courtName(b.courtId)} · {fmtRange(b.startMin, b.endMin)}</li>)}</ul>
            Cancel them and message each customer?
          </Notice>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {affected ? (
          <Button variant="danger" size="lg" className="w-full" loading={busy} onClick={() => submit(true)}>Cancel {affected.length} and block</Button>
        ) : (
          <Button size="lg" className="w-full" loading={busy} onClick={() => submit(false)}>Block</Button>
        )}
      </div>
    </Sheet>
  );
}
