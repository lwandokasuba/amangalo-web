'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, CalendarClock, CalendarPlus, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice, Skeleton } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { api, ApiError, track } from '@/lib/client/api';
import { idToken } from '@/lib/client/session';
import { cn } from '@/lib/cn';
import { guessNetwork, requestText, teamShareText, waLink } from '@/lib/venues/messages';
import { formatKwacha } from '@/lib/venues/pricing';
import { addDays, fmtDate, fmtRange, todayIn } from '@/lib/venues/time';
import type { Booking, BookingStatus } from '@/lib/venues/types';
import { rememberBooking } from './RequestSheet';
import { SlotChooser, type ChosenSlot } from './SlotChooser';
import { useVenueLive } from './useVenueLive';

interface SwapSlot { offerId: string; id: string; name: string; date: string; startMin: number; endMin: number; price: number; court: string }
interface Data {
  venue: { id: string; slug: string; name: string; address: string; area: string; whatsapp: string; phone: string; courts: { id: string; name: string }[]; payTo: string; paymentsConnected: boolean; cancelCutoffHours: number; timezone: string };
  booking: Booking;
  canCancel: boolean;
  canChange: boolean;
  swaps: { incoming: SwapSlot[]; outgoing: SwapSlot[] };
  venueSlot: { slotMinutes: number; advanceDays: number };
}

export const STATUS_TEXT: Record<BookingStatus, { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'live' }> = {
  pending: { label: 'Waiting for the venue', tone: 'accent' },
  awaiting_payment: { label: 'Pay deposit to confirm', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  completed: { label: 'Played', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'live' },
  no_show: { label: 'No-show', tone: 'live' },
  expired: { label: 'Expired', tone: 'neutral' },
  declined: { label: 'Declined', tone: 'live' },
};

export function BookingPage({ token }: { token: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');

  const load = useCallback(async () => {
    try {
      const auth = await idToken().catch(() => null);
      const res = await fetch(`/api/bookings/${encodeURIComponent(token)}`, { headers: auth ? { Authorization: `Bearer ${auth}` } : {}, cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) throw new ApiError(res.status, body.error ?? 'Could not load this booking.');
      setData(body as Data);
      rememberBooking(token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load this booking. Check your connection.');
    }
  }, [token]);

  useEffect(() => {
    setOrigin(window.location.origin);
    void load();
  }, [load]);

  if (error && !data) return <div className="mx-auto max-w-md pt-6"><Notice tone="error" title="Booking unavailable">{error}</Notice></div>;
  if (!data) return <div className="mx-auto max-w-md space-y-3 pt-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-32" /><Skeleton className="h-12" /></div>;
  return <BookingView data={data} token={token} origin={origin} reload={load} />;
}

function BookingView({ data, token, origin, reload }: { data: Data; token: string; origin: string; reload: () => void }) {
  const { venue, booking: b } = data;
  useVenueLive(venue.id, b.date, reload);
  const court = venue.courts.find((c) => c.id === b.courtId)?.name ?? 'Court';
  const link = `${origin}/b/${token}`;
  const owed = Math.max(0, b.price - b.paid);
  const depositOwed = Math.max(0, b.depositDue - b.paid);
  const s = STATUS_TEXT[b.status];
  const [cancelling, setCancelling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const v = { name: venue.name, courts: venue.courts as never, payTo: venue.payTo };

  const cancel = async () => {
    if (!window.confirm('Cancel this booking?')) return;
    setCancelling(true);
    try {
      await api(`/api/bookings/${encodeURIComponent(token)}/cancel`, { body: { reason: '' } });
      track('booking_cancelled', { by: 'customer' });
      reload();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Could not cancel.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <Pill tone={s.tone} dot>{s.label}</Pill>
        <h1 className="mt-2 text-xl font-semibold">{court} at {venue.name}</h1>
        <p className="mt-1 text-md text-fg-2">{fmtDate(b.date, { weekday: 'long', day: 'numeric', month: 'long' })} · <span className="tnum">{fmtRange(b.startMin, b.endMin)}</span></p>
        <p className="text-sm text-fg-3">{[venue.address, venue.area].filter(Boolean).join(', ')} · Ref <span className="font-mono text-fg-2">{b.code}</span></p>
      </div>

      <dl className="divide-y divide-border rounded-md border border-border text-sm">
        <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Price</dt><dd className="font-semibold tnum">{formatKwacha(b.price)}</dd></div>
        {b.depositDue > 0 ? <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Deposit</dt><dd className="tnum">{formatKwacha(b.depositDue)}</dd></div> : null}
        <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Paid</dt><dd className={cn('tnum', b.paid > 0 && 'text-success')}>{formatKwacha(b.paid)}</dd></div>
        {owed > 0 && ['confirmed', 'awaiting_payment'].includes(b.status) ? <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">To pay at the venue</dt><dd className="tnum">{formatKwacha(owed - depositOwed)}</dd></div> : null}
      </dl>

      {b.status === 'pending' ? (
        <Notice tone="accent" title="Request sent">
          {venue.name} will confirm soon. We’re holding the slot until {b.holdExpiresAt ? new Date(b.holdExpiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'they reply'}.
          {venue.whatsapp ? <> <a className="underline underline-offset-4" href={waLink(venue.whatsapp, requestText(v, b, link))} target="_blank" rel="noopener noreferrer">Message them on WhatsApp</a> to speed it up.</> : null}
        </Notice>
      ) : null}

      {b.status === 'awaiting_payment' && depositOwed > 0 ? (
        venue.paymentsConnected ? (
          <PayDeposit token={token} venueId={venue.id} amount={depositOwed} onPaid={reload} />
        ) : (
          <Notice tone="accent" title={`Pay ${formatKwacha(depositOwed)} deposit`}>
            Send it to <span className="font-medium text-fg">{venue.payTo || venue.phone}</span> with reference <span className="font-mono text-fg">{b.code}</span>, then send the proof.
            {venue.whatsapp ? <div className="mt-2"><a className="inline-flex h-10 items-center rounded border border-success/60 px-3 font-medium text-success" href={waLink(venue.whatsapp, `Deposit for booking ${b.code}: ${formatKwacha(depositOwed)} sent. ${link}`)} target="_blank" rel="noopener noreferrer">Send proof on WhatsApp</a></div> : null}
          </Notice>
        )
      ) : null}

      {['declined', 'expired', 'cancelled'].includes(b.status) ? (
        <Notice title="This slot is no longer held">{b.cancelReason ? `Reason: ${b.cancelReason}. ` : ''}<Link href={`/venues/${venue.slug}`} className="underline underline-offset-4">Pick another time</Link>.</Notice>
      ) : null}

      {data.swaps.incoming.map((o) => <SwapOfferCard key={o.offerId} offer={o} token={token} mine={b} onDone={reload} />)}

      {msg ? <Notice tone="error">{msg}</Notice> : null}

      {data.canChange ? <ChangeBooking data={data} token={token} onDone={reload} /> : null}
      {b.fixture ? <Notice tone="accent" title="League match in this slot">{b.fixture.label}. To change it, ask the league organiser or the venue.</Notice> : null}

      <div className="grid grid-cols-2 gap-2">
        <a href={`/api/bookings/${encodeURIComponent(token)}/ics`} className="inline-flex h-12 items-center justify-center gap-2 rounded border border-border-strong text-sm hover:bg-hover lg:h-10">
          <CalendarPlus size={16} strokeWidth={1.5} aria-hidden /> Add to calendar
        </a>
        <a href={`https://wa.me/?text=${encodeURIComponent(teamShareText(v, b, link))}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded border border-border-strong text-sm hover:bg-hover lg:h-10">
          <Share2 size={16} strokeWidth={1.5} aria-hidden /> Share with team
        </a>
      </div>
      {data.canCancel ? (
        <Button variant="ghost" className="w-full" onClick={cancel} loading={cancelling}>Cancel booking</Button>
      ) : ['confirmed'].includes(b.status) ? (
        <p className="text-center text-xs text-fg-3">Too late to cancel online ({venue.cancelCutoffHours}h before). Message the venue.</p>
      ) : null}
      <p className="text-center text-xs text-fg-3">Keep this page: it’s your booking link. <Link href={`/venues/${venue.slug}`} className="underline underline-offset-4">{venue.name}</Link></p>
    </div>
  );
}

function PayDeposit({ token, venueId, amount, onPaid }: { token: string; venueId: string; amount: number; onPaid: () => void }) {
  const [network, setNetwork] = useState<'mtn' | 'airtel' | 'zamtel'>('mtn');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'waiting' | 'failed'>('idle');
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ama.contact') ?? '{}') as { phone?: string };
      if (saved.phone) {
        setPhone(saved.phone);
        const n = guessNetwork(saved.phone);
        if (n) setNetwork(n);
      }
    } catch { /* ignore */ }
  }, []);

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    setError(null);
    try {
      const res = await api<{ paymentId: string }>(`/api/bookings/${encodeURIComponent(token)}/pay`, { body: { phone, network } });
      track('deposit_started', { network });
      setState('waiting');
      const started = Date.now();
      timer.current = setInterval(async () => {
        const r = await fetch(`/api/venues/${venueId}/payments/${res.paymentId}`, { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
        if (r?.status === 'successful') { clearInterval(timer.current); track('deposit_paid'); onPaid(); }
        else if (r?.status === 'failed') { clearInterval(timer.current); setState('failed'); setError('The payment didn’t go through. Check your balance and try again.'); }
        else if (Date.now() - started > 120000) { clearInterval(timer.current); setState('idle'); setError('Still waiting for your network. If you approved it, this page updates when it arrives.'); }
      }, 3000);
    } catch (err) {
      setState('failed');
      setError(err instanceof ApiError ? err.message : 'Could not start the payment.');
    }
  };

  return (
    <form onSubmit={pay} className="space-y-3 rounded-md border border-accent/50 bg-accent-soft p-3">
      <p className="font-medium">Pay {formatKwacha(amount)} deposit by mobile money</p>
      <div role="radiogroup" aria-label="Network" className="grid grid-cols-3 gap-1.5">
        {(['mtn', 'airtel', 'zamtel'] as const).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={network === n} onClick={() => setNetwork(n)}
            className={cn('h-11 rounded border text-sm', network === n ? 'border-accent bg-bg font-medium' : 'border-border-strong text-fg-2')}>
            {{ mtn: 'MTN', airtel: 'Airtel', zamtel: 'Zamtel' }[n]}
          </button>
        ))}
      </div>
      <Field label="Mobile money number" htmlFor="pay-phone"><Input id="pay-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="097…" /></Field>
      {state === 'waiting' ? <Notice tone="accent" title="Check your phone">Approve the prompt and enter your PIN. This page updates by itself.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" size="lg" className="w-full" loading={state === 'sending' || state === 'waiting'}>Pay {formatKwacha(amount)}</Button>
      <p className="text-xs text-fg-3">Paid straight to the venue. Amangalo never holds your money.</p>
    </form>
  );
}

/** Reschedule to a free slot of the same length, or offer a swap to another team by their booking ref. */
function ChangeBooking({ data, token, onDone }: { data: Data; token: string; onDone: () => void }) {
  const { venue, booking: b, swaps } = data;
  const [mode, setMode] = useState<'move' | 'swap' | null>(null);
  const [to, setTo] = useState<ChosenSlot | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const today = todayIn(venue.timezone);
  const dates = Array.from({ length: data.venueSlot.advanceDays + 1 }, (_, i) => addDays(today, i));
  const courtName = (id: string) => venue.courts.find((c) => c.id === id)?.name ?? 'Court';

  const post = async (path: string, body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      return await api<Record<string, unknown>>(`/api/bookings/${encodeURIComponent(token)}/${path}`, { body });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That didn’t go through. Check your connection and try again.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Change booking" className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button variant={mode === 'move' ? 'primary' : 'secondary'} onClick={() => { setMode(mode === 'move' ? null : 'move'); setError(null); }}><CalendarClock size={16} strokeWidth={1.5} aria-hidden /> Change time</Button>
        <Button variant={mode === 'swap' ? 'primary' : 'secondary'} onClick={() => { setMode(mode === 'swap' ? null : 'swap'); setError(null); }}><ArrowLeftRight size={16} strokeWidth={1.5} aria-hidden /> Swap with team</Button>
      </div>
      {mode === 'move' ? (
        <div className="space-y-3 rounded-md border border-border p-3">
          <p className="text-sm text-fg-2">Pick a free time. You keep your booking, ref and anything you’ve paid.</p>
          <SlotChooser venueId={venue.id} dates={dates} today={today} length={b.endMin - b.startMin} slotMinutes={data.venueSlot.slotMinutes} current={b} value={to} onChange={setTo} />
          {to && Math.round(to.price) !== b.price ? <p className="text-xs text-fg-3">New price {formatKwacha(Math.round(to.price))} (was {formatKwacha(b.price)}).</p> : null}
          <Button className="w-full" disabled={!to} loading={busy} onClick={async () => {
            if (!to) return;
            const ok = await post('move', { courtId: to.courtId, date: to.date, startMin: to.startMin, endMin: to.endMin });
            if (ok) { track('booking_rescheduled', { by: 'customer' }); setMode(null); setTo(null); onDone(); }
          }}>{to ? `Move to ${fmtDate(to.date)} · ${fmtRange(to.startMin, to.endMin)} · ${courtName(to.courtId)}` : 'Pick a new time'}</Button>
        </div>
      ) : null}
      {mode === 'swap' ? (
        <form className="space-y-3 rounded-md border border-border p-3" onSubmit={async (e) => {
          e.preventDefault();
          const r = await post('swap-offer', { code: code.trim() });
          if (r) {
            const w = r.with as { name: string; date: string; startMin: number; endMin: number; court: string };
            setSent(`Offer sent to ${w.name} for ${fmtDate(w.date)} · ${fmtRange(w.startMin, w.endMin)} · ${w.court}. If they accept on their booking link, you swap.`);
            track('swap_offered');
            setCode('');
            onDone();
          }
        }}>
          <p className="text-sm text-fg-2">Agreed a swap with another team? Ask for their booking ref (it’s on their booking page). They accept from their link and you trade slots. Each team keeps what it has paid.</p>
          <Field label="Their booking ref" htmlFor="sw-code"><Input id="sw-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} className="font-mono" placeholder="e.g. K7P2QD" /></Field>
          <Button type="submit" className="w-full" loading={busy} disabled={code.trim().length < 4}>Offer swap</Button>
          {b.code ? <p className="text-xs text-fg-3">Your ref to give them: <span className="font-mono text-fg-2">{b.code}</span></p> : null}
        </form>
      ) : null}
      {sent ? <Notice tone="success">{sent}</Notice> : null}
      {swaps.outgoing.map((o) => (
        <Notice key={o.offerId} title={`Swap offered to ${o.name}`} action={<Button size="sm" variant="ghost" loading={busy} onClick={async () => { if (await post('swap-reply', { offerId: o.offerId, accept: false })) onDone(); }}>Withdraw</Button>}>
          Their slot: {fmtDate(o.date)} · {fmtRange(o.startMin, o.endMin)} · {o.court}. Waiting for them to accept.
        </Notice>
      ))}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </section>
  );
}

function SwapOfferCard({ offer: o, token, mine, onDone }: { offer: SwapSlot; token: string; mine: Booking; onDone: () => void }) {
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reply = async (accept: boolean) => {
    setBusy(accept ? 'yes' : 'no');
    setError(null);
    try {
      await api(`/api/bookings/${encodeURIComponent(token)}/swap-reply`, { body: { offerId: o.offerId, accept } });
      track(accept ? 'swap_accepted' : 'swap_declined');
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That didn’t go through. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };
  return (
    <section aria-label="Swap offer" className="space-y-2 rounded-md border border-accent/60 bg-accent-soft p-3">
      <p className="font-medium">{o.name} wants to swap slots</p>
      <p className="text-sm text-fg-2">
        You’d play <span className="font-medium text-fg tnum">{fmtDate(o.date)} · {fmtRange(o.startMin, o.endMin)} · {o.court}</span> instead of {fmtDate(mine.date)} · {fmtRange(mine.startMin, mine.endMin)}.
        {o.price !== mine.price ? ` That slot costs ${formatKwacha(o.price)} (yours is ${formatKwacha(mine.price)}).` : ''}
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" loading={busy === 'no'} onClick={() => reply(false)}>Decline</Button>
        <Button loading={busy === 'yes'} onClick={() => reply(true)}>Accept swap</Button>
      </div>
    </section>
  );
}
