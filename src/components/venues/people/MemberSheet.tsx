'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { can, type Role } from '@/lib/access';
import { api, errorMessage } from '@/lib/client/api';
import { pollVenuePayment } from '@/lib/client/payments';
import { cn } from '@/lib/cn';
import { MEMBER_STATUS_TEXT, PERIOD_LABEL, planLine, type MemberView, type Plan } from '@/lib/venues';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate } from '@/lib/venues/time';
import { newRequestId } from '../useVenueLive';
import { ClaimLinkShare } from './ClaimLinkShare';

const MomoPay = dynamic(() => import('@/components/momo/MomoPay').then((m) => m.MomoPay), { ssr: false });

type Mode = null | 'cash' | 'momo' | 'plan';
const METHODS = { cash: 'Cash', mtn: 'MTN MoMo (sent to you)', airtel: 'Airtel Money (sent to you)', zamtel: 'Zamtel Kwacha (sent to you)', bank: 'Bank transfer', other: 'Other' } as const;

/** One member: status, then take payment (cash or a MoMo request; never automatic), claim link, plan. */
export default function MemberSheet({ venueId, venueName, member: m, plans, role, paymentsConnected, onClose, onChanged }: {
  venueId: string; venueName: string; member: MemberView; plans: Plan[]; role: Role; paymentsConnected: boolean; onClose: () => void; onChanged: () => void;
}) {
  const plan = plans.find((p) => p.id === m.planId) ?? null;
  const [mode, setMode] = useState<Mode>(null);
  const [amount, setAmount] = useState(String(plan?.price ?? ''));
  const [method, setMethod] = useState<keyof typeof METHODS>('cash');
  const [planId, setPlanId] = useState(m.planId);
  const [requestId, setRequestId] = useState(newRequestId);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [claim, setClaim] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      setMsg({ tone: 'success', text: done });
      setMode(null);
      onChanged();
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };
  const status = MEMBER_STATUS_TEXT[m.status];

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={m.name} description={plan ? `${plan.name} · ${formatKwacha(plan.price)} ${PERIOD_LABEL[plan.period]}` : 'No plan'}>
      <div className="space-y-4">
        <dl className="divide-y divide-border rounded-md border border-border text-sm">
          <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Status</dt><dd className={cn('font-semibold', { success: 'text-success', warning: 'text-warning', live: 'text-live', neutral: 'text-fg' }[status.tone])}>{status.label}</dd></div>
          <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Paid until</dt><dd className="tnum">{m.paidUntil ? fmtDate(m.paidUntil) : 'Not paid yet'}</dd></div>
          {m.phone ? <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Phone</dt><dd className="tnum">{m.phone}</dd></div> : null}
          {plan ? <div className="flex justify-between gap-3 px-3 py-2.5"><dt className="text-fg-2">Perks</dt><dd className="text-right">{planLine(plan)}</dd></div> : null}
          {m.lastCheckInAt ? <div className="flex justify-between px-3 py-2.5"><dt className="text-fg-2">Last in</dt><dd className="tnum">{new Date(m.lastCheckInAt).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</dd></div> : null}
        </dl>

        {mode === null && plan ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {paymentsConnected && m.phone ? <Button onClick={() => setMode('momo')}>Send MoMo request</Button> : null}
            <Button variant={paymentsConnected && m.phone ? 'secondary' : 'primary'} onClick={() => setMode('cash')}>Record payment</Button>
          </div>
        ) : null}

        {mode === 'momo' && plan ? (
          <MomoPay amount={plan.price} what={plan.name} payee={venueName} payerName={m.name.split(' ')[0]} defaultPhone={m.phone} pendingId={`member-${m.id}`}
            start={(phone, network) => api<{ paymentId: string }>(`/api/venues/${venueId}/members/${m.id}/momo`, { body: { phone, network } })}
            poll={pollVenuePayment(venueId)} onPaid={onChanged} />
        ) : null}

        {mode === 'cash' && plan ? (
          <form className="space-y-3" onSubmit={(e) => {
            e.preventDefault();
            void run('cash', () => api(`/api/venues/${venueId}/members/${m.id}/cash`, { body: { requestId, amount: Number(amount) || 0, method } }), 'Payment recorded.').then(() => setRequestId(newRequestId()));
          }}>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Amount (K)" htmlFor="mc-amt" hint={`${formatKwacha(plan.price)} per ${plan.period}`}><Input id="mc-amt" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} /></Field>
              <Field label="How" htmlFor="mc-how"><Select id="mc-how" value={method} onChange={(e) => setMethod(e.target.value as keyof typeof METHODS)}>{Object.entries(METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            </div>
            <div className="flex gap-2">
              <Button type="submit" loading={busy === 'cash'}>Record {formatKwacha(Number(amount) || 0)}</Button>
              <Button type="button" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
            </div>
          </form>
        ) : null}

        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

        {!m.claimed ? (
          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="section-title">Not on their phone yet</h3>
            {claim ? <ClaimLinkShare link={claim} phone={m.phone} name={m.name} venueName={venueName} /> : (
              <Button variant="secondary" loading={busy === 'claim'} onClick={() => void run('claim', async () => {
                const r = await api<{ claimPath: string }>(`/api/venues/${venueId}/members/${m.id}/claim-link`, { body: {} });
                setClaim(`${window.location.origin}${r.claimPath}`);
              }, 'New link ready. The old one no longer works.')}>Get a link for their phone</Button>
            )}
          </section>
        ) : null}

        <section className="space-y-2 border-t border-border pt-4">
          <Field label="Plan" htmlFor="ms-plan">
            <Select id="ms-plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((p) => <option key={p.id} value={p.id} disabled={!p.active && p.id !== m.planId}>{p.name} · {formatKwacha(p.price)} {PERIOD_LABEL[p.period]}</option>)}
            </Select>
          </Field>
          {planId !== m.planId ? <Button variant="secondary" loading={busy === 'plan'} onClick={() => void run('plan', () => api(`/api/venues/${venueId}/members/${m.id}`, { method: 'PATCH', body: { planId } }), 'Plan changed. It applies from the next payment.')}>Change plan</Button> : null}
        </section>

        {can(role, 'money') && m.payments.length ? (
          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="section-title">Payments</h3>
            <ul className="divide-y divide-border rounded-md border border-border text-sm">
              {[...m.payments].reverse().slice(0, 12).map((p) => (
                <li key={p.id} className="flex justify-between px-3 py-2 tnum"><span>{new Date(p.at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} · {p.byName}</span><span>{formatKwacha(p.amount)}</span></li>
              ))}
            </ul>
          </section>
        ) : null}

        {can(role, 'settings') ? (
          <Button variant="ghost" loading={busy === 'remove'} onClick={() => void run('remove', () => api(`/api/venues/${venueId}/members/${m.id}`, { method: 'DELETE' }), 'Removed.').then(onClose)}>Remove member</Button>
        ) : null}
      </div>
    </Sheet>
  );
}
