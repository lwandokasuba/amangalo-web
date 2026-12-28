'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Switch } from '@/components/ui/switch';
import { featuresOf, PERIOD_LABEL, planLine, type Plan, type PlanPeriod, type Venue, type VenueFeatures } from '@/lib/venues';
import { formatKwacha } from '@/lib/venues/pricing';
import { useSave } from './useSave';

const digits = (s: string) => Number(s.replace(/\D/g, '')) || 0;
/** Made here, not on save, so saving twice keeps the id that members already point at. */
const newPlanId = () => `m${crypto.randomUUID().slice(0, 8)}`;

/** Switches on classes, memberships and check-in, and edits membership plans (two perks each). */
export function FeaturesTab({ venue }: { venue: Venue }) {
  const [features, setFeatures] = useState<VenueFeatures>(featuresOf(venue));
  const [plans, setPlans] = useState<Plan[]>(venue.plans ?? []);
  const { busy, msg, save } = useSave(venue.id);
  const flip = (k: keyof VenueFeatures) => (v: boolean) => setFeatures((f) => ({ ...f, [k]: v }));
  const set = (i: number, patch: Partial<Plan>) => setPlans((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const setPerk = (i: number, patch: Partial<Plan['perks']>) => setPlans((ps) => ps.map((p, j) => (j === i ? { ...p, perks: { ...p.perks, ...patch } } : p)));

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <p className="text-sm text-fg-2">Any venue can switch these on: a gym, or a futsal venue selling a monthly plan. Courts stay on either way; a studio is just a court.</p>
        <Switch id="f-classes" checked={features.classes} onCheckedChange={flip('classes')} label="Classes" hint="Sessions with a set number of spots that people take one by one. They show on your calendar." />
        <Switch id="f-members" checked={features.memberships} onCheckedChange={flip('memberships')} label="Memberships" hint="Plans people pay for by the week, month or year. You send a MoMo request or take cash each time; nothing renews by itself." />
        <Switch id="f-checkin" checked={features.checkIn} onCheckedChange={flip('checkIn')} label="Check-in" hint="Front desk finds a member by name and checks them in, even offline." />
      </section>

      {features.memberships ? (
        <section className="space-y-3">
          <h2 className="section-title">Plans</h2>
          {plans.map((p, i) => (
            <div key={p.id} className="space-y-3 rounded-md border border-border p-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Name" htmlFor={`mn-${i}`}><Input id={`mn-${i}`} value={p.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={40} /></Field>
                <Field label="Price (K)" htmlFor={`mp-${i}`}><Input id={`mp-${i}`} inputMode="numeric" value={String(p.price)} onChange={(e) => set(i, { price: digits(e.target.value) })} /></Field>
                <Field label="Every" htmlFor={`mt-${i}`}>
                  <Select id={`mt-${i}`} value={p.period} onChange={(e) => set(i, { period: e.target.value as PlanPeriod })}>
                    {(Object.keys(PERIOD_LABEL) as PlanPeriod[]).map((k) => <option key={k} value={k}>{k === 'week' ? 'Week' : k === 'month' ? 'Month' : 'Year'}</option>)}
                  </Select>
                </Field>
                <Field label="Member rate (% off)" htmlFor={`mr-${i}`} hint="Courts and classes, 0 to 50.">
                  <Input id={`mr-${i}`} inputMode="numeric" value={String(p.perks.memberRatePct)} onChange={(e) => setPerk(i, { memberRatePct: Math.min(50, digits(e.target.value)) })} />
                </Field>
              </div>
              <Switch id={`md-${i}`} checked={p.perks.noDeposit} onCheckedChange={(v) => setPerk(i, { noDeposit: v })} label="No deposit on bookings" />
              <Switch id={`ma-${i}`} checked={p.active} onCheckedChange={(v) => set(i, { active: v })} label="On sale" hint="Turn off to stop new sign-ups; current members keep it." />
              <p className="text-xs text-fg-3">{formatKwacha(p.price)} {PERIOD_LABEL[p.period]} · {planLine(p)}</p>
              <Button variant="ghost" size="sm" onClick={() => setPlans((ps) => ps.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden /> Remove</Button>
            </div>
          ))}
          <Button variant="secondary" onClick={() => setPlans((ps) => [...ps, { id: newPlanId(), name: 'Monthly', price: 300, period: 'month', perks: { memberRatePct: 20, noDeposit: true }, active: true }])}>
            <Plus size={16} aria-hidden /> Add a plan
          </Button>
        </section>
      ) : null}

      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
      <Button loading={busy} onClick={() => save({ features, plans })}>Save</Button>
    </div>
  );
}
