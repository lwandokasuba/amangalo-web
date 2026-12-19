'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleX, Clock, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { errorMessage } from '@/lib/client/api';
import { store } from '@/lib/client/storage';
import { cn } from '@/lib/cn';
import { afterPoll, NETWORK_LABEL, PENDING_PREFIX, POLL_MS, resumable, secondsLeft, type MomoState, type Network, type PendingPayment, type PollStatus } from '@/lib/momo';
import { formatKwacha } from '@/lib/venues/pricing';
import { guessNetwork } from '@/lib/venues/messages';

const CONTACT = 'ama.contact';

export interface MomoPayProps {
  amount: number;
  /** What the money is for, e.g. "deposit" or "Gold membership". */
  what: string;
  /** Who receives it, shown so the payer knows the money goes straight to the venue. */
  payee: string;
  /** Starts the collection; resolves to the payment id to poll. */
  start: (phone: string, network: Network) => Promise<{ paymentId: string }>;
  poll: (paymentId: string) => Promise<PollStatus>;
  /** Names the payment in flight (stored under PENDING_PREFIX), so leaving and coming back resumes it. */
  pendingId: string;
  onPaid: () => void;
  /** At the desk: the person whose phone gets the prompt, so the copy speaks to staff. */
  payerName?: string;
  /** Number to fill in (the member's); otherwise the last one used on this phone. */
  defaultPhone?: string | null;
}

/** "Pay by MoMo" in five states: number, waiting for PIN, paid, failed, expired. */
export function MomoPay({ amount, what, payee, start, poll, pendingId, onPaid, payerName, defaultPhone }: MomoPayProps) {
  const pendingKey = `${PENDING_PREFIX}${pendingId}`;
  const [state, setState] = useState<MomoState>({ kind: 'enter' });
  const [phone, setPhone] = useState('');
  const [network, setNetwork] = useState<Network>('mtn');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const paid = useRef(onPaid);
  paid.current = onPaid;
  const current = useRef(state);
  current.current = state;

  useEffect(() => {
    const initial = defaultPhone ?? store.get<{ phone?: string }>(CONTACT, {}).phone;
    if (initial) {
      setPhone(initial);
      setNetwork(guessNetwork(initial) ?? 'mtn');
    }
    const pending = store.get<PendingPayment | null>(pendingKey, null);
    if (resumable(pending, Date.now())) setState({ kind: 'waiting', paymentId: pending.paymentId, startedAt: pending.startedAt });
  }, [pendingKey, defaultPhone]);

  const settle = useCallback((next: MomoState) => {
    setState(next);
    if (next.kind === 'paid' || next.kind === 'failed') store.remove(pendingKey);
    if (next.kind === 'paid') paid.current();
  }, [pendingKey]);

  // Poll while waiting, and slowly after expiry (a late PIN still counts).
  useEffect(() => {
    if (state.kind !== 'waiting' && state.kind !== 'expired') return;
    const id = state.paymentId;
    const tick = async () => {
      const status = await poll(id).catch(() => null);
      const t = Date.now();
      setNow(t);
      const next = afterPoll(current.current, status, t);
      if (next !== current.current) settle(next);
    };
    const timer = setInterval(tick, state.kind === 'waiting' ? POLL_MS : POLL_MS * 5);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(timer); clearInterval(clock); };
  }, [state, poll, settle]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const { paymentId } = await start(phone, network);
      const startedAt = Date.now();
      if (!payerName) store.set(CONTACT, { ...store.get<object>(CONTACT, {}), phone });
      store.set(pendingKey, { paymentId, startedAt, amount, what, href: window.location.pathname } satisfies PendingPayment);
      setNow(startedAt);
      setState({ kind: 'waiting', paymentId, startedAt });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const box = 'space-y-3 rounded-md border p-4';
  if (state.kind === 'paid') {
    return (
      <div role="status" className={cn(box, 'border-success/60')}>
        <p className="flex items-center gap-2 font-semibold text-success"><CircleCheck size={20} aria-hidden /> Paid {formatKwacha(amount)}</p>
        <p className="text-sm text-fg-2">{payee} has your {what}. Keep the SMS from your network as your receipt.</p>
      </div>
    );
  }
  if (state.kind === 'waiting') {
    const left = secondsLeft(state, now);
    return (
      <div role="status" aria-live="polite" className={cn(box, 'border-accent/60 bg-accent-soft')}>
        <p className="flex items-center gap-2 font-semibold"><Smartphone size={20} aria-hidden className="text-accent-text" /> {payerName ? `Ask ${payerName} to check their phone` : 'Check your phone'}</p>
        <p className="text-sm text-fg-2">{payerName ? 'Their' : 'Your'} network is asking to approve {formatKwacha(amount)} to {payee}. {payerName ? 'They enter their' : 'Enter your'} MoMo PIN on the prompt.</p>
        <p className="text-sm tnum text-fg-2"><Clock size={14} aria-hidden className="mr-1 inline" />{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left · this page updates by itself</p>
      </div>
    );
  }
  const retry = state.kind === 'failed' || state.kind === 'expired';
  return (
    <form onSubmit={submit} className={cn(box, retry ? 'border-live/50' : 'border-accent/50')}>
      {state.kind === 'failed' ? (
        <p className="flex items-center gap-2 font-semibold text-live"><CircleX size={20} aria-hidden /> Payment didn’t go through</p>
      ) : state.kind === 'expired' ? (
        <p className="flex items-center gap-2 font-semibold text-live"><Clock size={20} aria-hidden /> The PIN prompt timed out</p>
      ) : (
        <p className="font-semibold">Pay {formatKwacha(amount)} {what} by MoMo</p>
      )}
      {retry ? (
        <p className="text-sm text-fg-2">
          {state.kind === 'failed' ? 'Nothing was taken. Check your balance or the number, then try again.' : 'Nothing was taken. If you did enter your PIN, this updates when your network confirms.'}
        </p>
      ) : null}
      <div role="radiogroup" aria-label="Network" className="grid grid-cols-3 gap-1.5">
        {(Object.keys(NETWORK_LABEL) as Network[]).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={network === n} onClick={() => setNetwork(n)}
            className={cn('h-11 rounded border text-sm', network === n ? 'border-accent bg-bg font-semibold' : 'border-border-strong text-fg-2')}>
            {NETWORK_LABEL[n]}
          </button>
        ))}
      </div>
      <Field label="Number to charge" htmlFor="momo-phone" hint={payerName ? `The prompt goes to ${payerName}’s phone.` : 'The prompt goes to this phone.'}>
        <Input id="momo-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} required
          onChange={(e) => { setPhone(e.target.value); const g = guessNetwork(e.target.value); if (g) setNetwork(g); }} placeholder="097…" />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" size="lg" className="w-full" loading={sending}>{retry ? 'Try again' : `Pay ${formatKwacha(amount)}`}</Button>
      <p className="text-xs text-fg-3">Paid straight to {payee}. Amangalo never holds your money.</p>
    </form>
  );
}
