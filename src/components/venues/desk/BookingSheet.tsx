'use client';

import { useState } from 'react';
import { ArrowLeftRight, CalendarClock, MessageCircle, Repeat, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { Sheet } from '@/components/ui/sheet';
import { api, ApiError, QueuedError } from '@/lib/client/api';
import { cancelText, confirmationText, guessNetwork, reminderText, waLink } from '@/lib/venues/messages';
import { formatKwacha } from '@/lib/venues/pricing';
import { addDays, fmtDate, fmtRange, todayIn } from '@/lib/venues/time';
import { VENUE_LIMITS } from '@/lib/venues/types';
import type { Venue } from '@/lib/venues/types';
import { STATUS_TEXT } from '../BookingPage';
import { SlotChooser, type ChosenSlot } from '../SlotChooser';
import type { DeskBooking } from './types';
import { METHOD_LABEL } from './shared';

export default function BookingSheet({ venue, booking: b, role, dayBookings, onClose, onDone, onOpenSeries }: {
  venue: Venue; booking: DeskBooking; role: 'owner' | 'manager' | 'staff'; dayBookings: DeskBooking[];
  onClose: () => void; onDone: () => void; onOpenSeries: (seriesId: string) => void;
}) {
  const [mode, setMode] = useState<'move' | 'swap' | null>(null);
  const [to, setTo] = useState<ChosenSlot | null>(null);
  const [length, setLength] = useState(b.endMin - b.startMin);
  const [swapWith, setSwapWith] = useState('');
  const [swapCode, setSwapCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [amount, setAmount] = useState(String(Math.max(0, b.price - b.paid)));
  const [method, setMethod] = useState<'cash' | 'mtn' | 'airtel' | 'zamtel' | 'bank' | 'other'>('cash');
  const [ref, setRef] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const court = venue.courts.find((c) => c.id === b.courtId)?.name ?? 'Court';
  const owed = Math.max(0, b.price - b.paid);
  const venueLink = typeof window !== 'undefined' ? `${window.location.origin}/v/${venue.code}` : '';
  const s = STATUS_TEXT[b.status];
  const isBlock = b.kind === 'block';
  const started = Date.now() >= b.startAt + 10 * 60000;

  const today = todayIn(venue.timezone);
  const moveDates = Array.from({ length: VENUE_LIMITS.maxAdvanceDays + 1 }, (_, i) => addDays(today, i));
  const movable = !isBlock && ['pending', 'awaiting_payment', 'confirmed'].includes(b.status) && b.startAt > Date.now();
  const swappable = dayBookings.filter((x) => x.id !== b.id && x.kind === 'booking' && ['pending', 'awaiting_payment', 'confirmed'].includes(x.status) && x.startAt > Date.now());
  const courtName = (id: string) => venue.courts.find((c) => c.id === id)?.name ?? 'Court';

  const run = async (key: string, path: string, body: unknown = {}, opts: { queue?: boolean; close?: boolean; method?: 'PATCH' } = {}) => {
    setBusy(key);
    setError(null);
    try {
      await api(`/api/venues/${venue.id}/bookings/${b.id}${path ? `/${path}` : ''}`, { body, queueOffline: opts.queue, method: opts.method });
      if (opts.close !== false) onDone();
    } catch (err) {
      if (err instanceof QueuedError) { setError(err.message); return; }
      setError(err instanceof ApiError ? err.message : 'That didn’t go through. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const v = { name: venue.name, courts: venue.courts, payTo: venue.payTo };
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={isBlock ? b.customerName : b.customerName} description={`${court} · ${fmtDate(b.date)} · ${fmtRange(b.startMin, b.endMin)}`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={s.tone} dot>{isBlock ? 'Blocked' : s.label}</Pill>
          {!isBlock ? <span className="text-xs text-fg-3">Ref <span className="font-mono">{b.code}</span> · {b.source.replace('_', '-')}</span> : null}
          {b.checkedInAt ? <Pill tone="success">Checked in</Pill> : null}
        </div>

        {b.fixture ? (
          <p className="flex items-center gap-2 rounded-md border border-accent/50 bg-accent-soft px-3 py-2 text-sm">
            <Trophy size={16} strokeWidth={1.5} aria-hidden className="shrink-0 text-accent" />
            <span>League match in this slot: <span className="font-medium">{b.fixture.label}</span>. Moving the booking moves the match.</span>
          </p>
        ) : null}
        {b.seriesId ? (
          <button type="button" onClick={() => onOpenSeries(b.seriesId!)} className="flex w-full items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-hover">
            <span className="flex items-center gap-2"><Repeat size={16} strokeWidth={1.5} aria-hidden className="text-fg-3" /> Part of a regular booking</span>
            <span className="text-fg-3">Manage all sessions →</span>
          </button>
        ) : null}

        {!isBlock ? (
          <dl className="divide-y divide-border rounded-md border border-border text-sm">
            <div className="flex justify-between px-3 py-2"><dt className="text-fg-2">Price</dt><dd className="font-semibold tnum">{formatKwacha(b.price)}{b.priceOverride ? <span className="ml-1 text-xs font-normal text-fg-3">({b.priceOverride.reason})</span> : null}</dd></div>
            {b.depositDue > 0 ? <div className="flex justify-between px-3 py-2"><dt className="text-fg-2">Deposit</dt><dd className="tnum">{formatKwacha(b.depositDue)}</dd></div> : null}
            <div className="flex justify-between px-3 py-2"><dt className="text-fg-2">Paid</dt><dd className="tnum">{formatKwacha(b.paid)}</dd></div>
            <div className="flex justify-between px-3 py-2"><dt className="text-fg-2">Still to collect</dt><dd className="font-medium tnum">{formatKwacha(owed)}</dd></div>
            {b.customerPhone ? <div className="flex justify-between px-3 py-2"><dt className="text-fg-2">Phone</dt><dd><a className="underline underline-offset-4" href={`tel:+${b.customerPhone}`}>+{b.customerPhone}</a></dd></div> : null}
          </dl>
        ) : null}

        {b.payments.length ? (
          <section>
            <h3 className="mb-1 text-2xs font-medium uppercase text-fg-3">Payments</h3>
            <ul className="divide-y divide-border rounded-md border border-border text-xs">
              {b.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className={p.voided ? 'text-fg-3 line-through' : ''}>{formatKwacha(p.amount)} · {METHOD_LABEL[p.method]}{p.ref ? ` · ${p.ref}` : ''}</span>
                  <span className="flex items-center gap-2 text-fg-3">
                    {p.byName} · {new Date(p.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {!p.voided && role !== 'staff' ? (
                      <button type="button" className="text-live underline underline-offset-2" onClick={() => {
                        const why = window.prompt('Why void this payment?');
                        if (why) void run('void', 'void-payment', { paymentId: p.id, reason: why });
                      }}>Void</button>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {error ? <Notice tone="error">{error}</Notice> : null}

        {b.status === 'pending' ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" loading={busy === 'decline'} onClick={() => run('decline', 'decline', { reason: 'Not available' })}>Decline</Button>
            <Button loading={busy === 'accept'} onClick={() => run('accept', 'accept')}>Accept</Button>
          </div>
        ) : null}

        {!isBlock && ['confirmed', 'awaiting_payment'].includes(b.status) ? (
          <div className="grid grid-cols-2 gap-2">
            {owed > 0 ? <Button onClick={() => setPayOpen((o) => !o)}>Mark paid</Button> : null}
            {venue.paymentsConnected && owed > 0 && b.customerPhone ? (
              <Button variant="secondary" loading={busy === 'collect'} onClick={() => run('collect', 'collect', { phone: b.customerPhone, network: guessNetwork(b.customerPhone) ?? 'mtn' }, { close: false }).then(() => setError(null))}>
                Send MoMo request
              </Button>
            ) : null}
            {b.status === 'confirmed' && !b.checkedInAt ? <Button variant="secondary" loading={busy === 'checkin'} onClick={() => run('checkin', 'check-in', {}, { queue: true })}>Check in</Button> : null}
            {b.status === 'confirmed' && started && !b.checkedInAt ? <Button variant="secondary" loading={busy === 'noshow'} onClick={() => run('noshow', 'no-show')}>No-show</Button> : null}
          </div>
        ) : null}

        {movable ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant={mode === 'move' ? 'primary' : 'secondary'} onClick={() => { setMode(mode === 'move' ? null : 'move'); setTo(null); }}><CalendarClock size={16} strokeWidth={1.5} aria-hidden /> Move</Button>
            <Button variant={mode === 'swap' ? 'primary' : 'secondary'} onClick={() => setMode(mode === 'swap' ? null : 'swap')}><ArrowLeftRight size={16} strokeWidth={1.5} aria-hidden /> Swap</Button>
          </div>
        ) : null}

        {mode === 'move' ? (
          <section aria-label="Move booking" className="space-y-3 rounded-md border border-border p-3">
            <Field label="Length" htmlFor="mv-len">
              <Select id="mv-len" value={length} onChange={(e) => { setLength(Number(e.target.value)); setTo(null); }}>
                {[...new Set([b.endMin - b.startMin, venue.slotMinutes, 60, 90, 120, 180])].filter((m) => m >= venue.slotMinutes && m % venue.slotMinutes === 0).sort((x, y) => x - y)
                  .map((m) => <option key={m} value={m}>{m} min{m === b.endMin - b.startMin ? ' (now)' : ''}</option>)}
              </Select>
            </Field>
            <SlotChooser venueId={venue.id} dates={moveDates} today={today} length={length} slotMinutes={venue.slotMinutes} current={b} value={to} onChange={setTo} />
            <Button className="w-full" disabled={!to} loading={busy === 'move'} onClick={() => to && run('move', '', { courtId: to.courtId, date: to.date, startMin: to.startMin, endMin: to.endMin }, { method: 'PATCH' })}>
              {to ? `Move to ${fmtDate(to.date)} · ${fmtRange(to.startMin, to.endMin)} · ${courtName(to.courtId)}` : 'Pick a new time'}
            </Button>
            {to && !b.priceOverride && Math.round(to.price) !== b.price ? <p className="text-xs text-fg-3">New price {formatKwacha(Math.round(to.price))} (was {formatKwacha(b.price)}). Payments stay with the booking.</p> : null}
          </section>
        ) : null}

        {mode === 'swap' ? (
          <form aria-label="Swap booking" className="space-y-3 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); void run('swap', 'swap', swapWith ? { withBookingId: swapWith } : { code: swapCode.trim() }); }}>
            <p className="text-sm text-fg-2">{b.customerName} takes the other slot and they take this one. Each keeps what they’ve paid.</p>
            {swappable.length ? (
              <Field label="Swap with a booking on this day" htmlFor="sw-with">
                <Select id="sw-with" value={swapWith} onChange={(e) => setSwapWith(e.target.value)}>
                  <option value="">Choose…</option>
                  {swappable.sort((x, y) => x.startAt - y.startAt).map((x) => <option key={x.id} value={x.id}>{fmtRange(x.startMin, x.endMin)} · {courtName(x.courtId)} · {x.customerName}</option>)}
                </Select>
              </Field>
            ) : null}
            {!swapWith ? (
              <Field label={swappable.length ? 'Or another day: their booking ref' : 'Their booking ref'} htmlFor="sw-code">
                <Input id="sw-code" value={swapCode} onChange={(e) => setSwapCode(e.target.value.toUpperCase())} maxLength={8} placeholder="e.g. K7P2QD" className="font-mono" />
              </Field>
            ) : null}
            <Button type="submit" className="w-full" loading={busy === 'swap'} disabled={!swapWith && swapCode.trim().length < 4}>Swap slots</Button>
          </form>
        ) : null}

        {payOpen ? (
          <form className="space-y-3 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); void run('pay', 'payments', { amount: Number(amount), method, ref: ref.trim() }, { queue: true }); }}>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Amount (K)" htmlFor="bp-amt"><Input id="bp-amt" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d-]/g, ''))} /></Field>
              <Field label="Method" htmlFor="bp-m">
                <Select id="bp-m" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
                  {(['cash', 'mtn', 'airtel', 'zamtel', 'bank', 'other'] as const).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                </Select>
              </Field>
            </div>
            {method !== 'cash' ? <Field label="Reference" htmlFor="bp-ref"><Input id="bp-ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={40} /></Field> : null}
            <Button type="submit" className="w-full" loading={busy === 'pay'}>Save payment</Button>
          </form>
        ) : null}

        {!isBlock && b.customerPhone ? (
          <div className="flex flex-wrap gap-2">
            {b.status === 'confirmed' ? (
              <>
                <a className="inline-flex h-10 items-center gap-1.5 rounded border border-success/60 px-3 text-sm text-success" target="_blank" rel="noopener noreferrer" href={waLink(b.customerPhone, confirmationText(v, b, venueLink))}><MessageCircle size={14} aria-hidden /> Send confirmation</a>
                <a className="inline-flex h-10 items-center gap-1.5 rounded border border-border-strong px-3 text-sm text-fg-2" target="_blank" rel="noopener noreferrer" href={waLink(b.customerPhone, reminderText(v, b, venueLink))}>Remind</a>
              </>
            ) : null}
            {['cancelled', 'declined'].includes(b.status) ? (
              <a className="inline-flex h-10 items-center gap-1.5 rounded border border-border-strong px-3 text-sm" target="_blank" rel="noopener noreferrer" href={waLink(b.customerPhone, cancelText(v, b, b.cancelReason))}><MessageCircle size={14} aria-hidden /> Tell them on WhatsApp</a>
            ) : null}
          </div>
        ) : null}

        {['pending', 'awaiting_payment', 'confirmed'].includes(b.status) ? (
          cancelOpen ? (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void run('cancel', 'cancel', { reason }); }}>
              <Field label="Reason" htmlFor="bc-r">
                <Select id="bc-r" value={reason} onChange={(e) => setReason(e.target.value)}>
                  <option value="">No reason</option><option>Power cut</option><option>Rain</option><option>Customer asked</option><option>Maintenance</option>
                </Select>
              </Field>
              <Button type="submit" variant="danger" className="w-full" loading={busy === 'cancel'}>{isBlock ? 'Remove block' : 'Cancel booking'}</Button>
            </form>
          ) : (
            <Button variant="ghost" className="w-full" onClick={() => setCancelOpen(true)}>{isBlock ? 'Remove block' : 'Cancel booking…'}</Button>
          )
        ) : null}

        {b.history.length ? (
          <details className="rounded-md border border-border">
            <summary className="flex h-10 cursor-pointer items-center px-3 text-sm text-fg-2">History</summary>
            <ol className="border-t border-border text-xs">
              {[...b.history].reverse().map((h) => (
                <li key={`${h.at}-${h.action}`} className="flex justify-between gap-2 border-b border-border px-3 py-1.5 last:border-0">
                  <span className="text-fg-2">{h.action.replace('_', ' ')} by {h.byName}{h.note ? ` · ${h.note}` : ''}</span>
                  <span className="text-fg-3 tnum">{new Date(h.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </div>
    </Sheet>
  );
}
