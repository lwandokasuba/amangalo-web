'use client';

import Link from 'next/link';
import { Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { LIST } from '@/components/home/CompetitionList';
import { useApi } from '@/lib/client/useApi';
import type { Owed, Received } from '@/lib/venues/money';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtMinutes } from '@/lib/venues/time';
import type { PaymentMethod } from '@/lib/venues/types';
import { waLink } from '@/lib/venues/messages';
import { METHOD_LABEL } from '../desk/shared';

interface Money { range: string; today: string; from: string; received: Received[]; total: number; byMethod: { method: PaymentMethod; amount: number }[]; owed: Owed[] }

const when = (at: number) => new Date(at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function ReceivedList({ items }: { items: Received[] }) {
  if (!items.length) return <p className="text-sm text-fg-3">Nothing taken in this time.</p>;
  return (
    <ul className={LIST}>
      {items.map((r) => (
        <li key={r.id} className="flex min-h-12 items-center gap-3 border-b border-border px-4 py-2 last:border-0 lg:px-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate">{r.what}</span>
            <span className="block truncate text-xs text-fg-3 tnum">{when(r.at)} · {METHOD_LABEL[r.method]} · {r.byName}</span>
          </span>
          <span className="font-semibold tnum">{formatKwacha(r.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function MethodTotals({ total, byMethod }: Pick<Money, 'total' | 'byMethod'>) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
      <div className="bg-bg p-3"><p className="text-xs text-fg-3">Total</p><p className="text-lg font-semibold tnum">{formatKwacha(total)}</p></div>
      {byMethod.slice(0, 3).map((m) => (
        <div key={m.method} className="bg-bg p-3"><p className="text-xs text-fg-3">{METHOD_LABEL[m.method]}</p><p className="text-lg font-semibold tnum">{formatKwacha(m.amount)}</p></div>
      ))}
    </div>
  );
}

/** Today (what came in, cash to count), Owed (played but unpaid) and Received (a week or a month). */
export function MoneyView({ venueId, venueName, tab }: { venueId: string; venueName: string; tab: 'today' | 'owed' | 'received'; }) {
  const range = tab === 'received' ? 'month' : 'today';
  const { data, error } = useApi<Money>(`/api/venues/${venueId}/money?range=${range}`);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <div className="space-y-2"><Skeleton className="h-20" /><Skeleton className="h-12" /></div>;
  const owedTotal = data.owed.reduce((a, o) => a + o.due, 0);

  if (tab === 'owed') {
    return data.owed.length ? (
      <div className="space-y-3">
        <p className="text-sm text-fg-2 tnum">{formatKwacha(owedTotal)} owed on {data.owed.length} booking{data.owed.length === 1 ? '' : 's'} from the last 30 days.</p>
        <ul className={LIST}>
          {data.owed.map((o) => (
            <li key={o.bookingId} className="flex min-h-12 flex-wrap items-center gap-3 border-b border-border px-4 py-2 last:border-0 lg:px-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{o.customerName}</span>
                <span className="block truncate text-xs text-fg-3 tnum">{fmtDate(o.date)} · {fmtMinutes(o.startMin)} · paid {formatKwacha(o.paid)} of {formatKwacha(o.price)}</span>
              </span>
              <span className="font-semibold text-warning tnum">{formatKwacha(o.due)}</span>
              {o.customerPhone ? (
                <a href={waLink(o.customerPhone, `Hi ${o.customerName}, a reminder from ${venueName}: ${formatKwacha(o.due)} is still due for your booking ${o.code} on ${fmtDate(o.date)}. Thank you!`)}
                  target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded border border-border-strong px-3 text-sm">Remind</a>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    ) : <p className="text-sm text-fg-3">Nobody owes anything. Every booking played in the last 30 days is paid.</p>;
  }

  return (
    <div className="space-y-6">
      <MethodTotals total={data.total} byMethod={data.byMethod} />
      {tab === 'today' && owedTotal > 0 ? (
        <p className="text-sm"><Link href="?tab=owed" className="font-semibold text-warning underline underline-offset-4">{formatKwacha(owedTotal)} still owed</Link> <span className="text-fg-2">on bookings already played.</span></p>
      ) : null}
      <section>
        <SectionTitle>{tab === 'today' ? 'Taken today' : `Since ${fmtDate(data.from)}`}</SectionTitle>
        <ReceivedList items={data.received} />
      </section>
    </div>
  );
}
