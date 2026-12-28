'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Sheet, SHEET_STICKY_FOOTER } from '@/components/ui/sheet';
import { api, errorMessage } from '@/lib/client/api';
import { formatKwacha } from '@/lib/venues/pricing';
import { PERIOD_LABEL, planLine, type Plan } from '@/lib/venues';
import { newRequestId } from '../useVenueLive';
import { ClaimLinkShare } from './ClaimLinkShare';

/** Sign-up at the desk: name, phone, plan. Then a claim link to send on WhatsApp. */
export default function AddMemberSheet({ venueId, venueName, plans, onClose, onDone }: { venueId: string; venueName: string; plans: Plan[]; onClose: () => void; onDone: () => void }) {
  const [requestId] = useState(newRequestId);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState(plans[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claim, setClaim] = useState<string | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ claimPath: string }>(`/api/venues/${venueId}/members`, { body: { requestId, name: name.trim(), phone: phone.trim() || null, planId } });
      setClaim(`${window.location.origin}${res.claimPath}`);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={claim ? `${name} is a member` : 'Add a member'}>
      {claim ? (
        <div className="space-y-3">
          <p className="text-sm text-fg-2">They pay at the desk or by a MoMo request from their page. Send them this link so the plan shows on their phone.</p>
          <ClaimLinkShare link={claim} phone={phone} name={name} venueName={venueName} />
          <Button variant="secondary" className="w-full" onClick={onClose}>Done</Button>
        </div>
      ) : (
        <form onSubmit={add} className="space-y-3">
          <Field label="Name" htmlFor="am-name"><Input id="am-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="off" /></Field>
          <Field label="Phone" htmlFor="am-phone" hint="For MoMo requests and the WhatsApp link."><Input id="am-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="097…" /></Field>
          <Field label="Plan" htmlFor="am-plan">
            <Select id="am-plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatKwacha(p.price)} {PERIOD_LABEL[p.period]}</option>)}
            </Select>
          </Field>
          <p className="text-xs text-fg-3">{planLine(plans.find((p) => p.id === planId) ?? plans[0])}</p>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <div className={SHEET_STICKY_FOOTER}><Button type="submit" className="w-full" loading={busy} disabled={!name.trim() || !planId}>Add member</Button></div>
        </form>
      )}
    </Sheet>
  );
}
