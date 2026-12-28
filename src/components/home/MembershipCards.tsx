'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/status';
import { api } from '@/lib/client/api';
import { pollVenuePayment } from '@/lib/client/payments';
import { useApi } from '@/lib/client/useApi';
import { MEMBER_STATUS_TEXT, PERIOD_LABEL, planLine, type MemberStatus, type PlanPerks, type PlanPeriod } from '@/lib/venues/members';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate } from '@/lib/venues/time';

const MomoPay = dynamic(() => import('@/components/momo/MomoPay').then((m) => m.MomoPay), { ssr: false });

interface Membership {
  venueId: string; venueName: string; venueSlug: string; memberId: string; name: string; paidUntil: string | null; status: MemberStatus; canPayOnline: boolean;
  plan: { name: string; price: number; period: PlanPeriod; perks: PlanPerks } | null;
}

/** Playing home: each membership with its status, perks and a Pay button (MoMo needs your PIN each time). */
export function MembershipCards() {
  const { data, reload } = useApi<{ items: Membership[] }>('/api/me/memberships');
  if (!data?.items.length) return null;
  return (
    <section aria-label="Memberships" className="space-y-2">
      {data.items.map((m) => <Card key={m.memberId} m={m} onPaid={() => void reload()} />)}
    </section>
  );
}

function Card({ m, onPaid }: { m: Membership; onPaid: () => void }) {
  const [paying, setPaying] = useState(false);
  const s = MEMBER_STATUS_TEXT[m.status];
  const renew = m.status !== 'active';
  return (
    <div className="space-y-3 rounded-md border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-fg-3"><Link href={`/venues/${m.venueSlug}`} className="hover:underline">{m.venueName}</Link></p>
          <p className="font-semibold">{m.plan?.name ?? 'Membership'}</p>
          <p className="text-sm text-fg-2 tnum">{m.paidUntil ? `Covered until ${fmtDate(m.paidUntil)}` : 'Not paid yet'}{m.plan ? ` · ${planLine(m.plan)}` : ''}</p>
        </div>
        <Pill tone={s.tone} dot>{s.label}</Pill>
      </div>
      {m.plan && m.canPayOnline ? (
        paying ? (
          <MomoPay amount={m.plan.price} what={m.plan.name} payee={m.venueName} pendingId={`member-${m.memberId}`}
            start={(phone, network) => api<{ paymentId: string }>(`/api/venues/${m.venueId}/members/${m.memberId}/momo`, { body: { phone, network } })}
            poll={pollVenuePayment(m.venueId)} onPaid={onPaid} />
        ) : (
          <Button variant={renew ? 'primary' : 'secondary'} onClick={() => setPaying(true)}>
            Pay {formatKwacha(m.plan.price)} for {PERIOD_LABEL[m.plan.period]}
          </Button>
        )
      ) : m.plan ? <p className="text-xs text-fg-3">Pay {formatKwacha(m.plan.price)} at the desk.</p> : null}
    </div>
  );
}
