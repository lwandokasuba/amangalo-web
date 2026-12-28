'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Notice } from '@/components/ui/notice';
import { store } from '@/lib/client/storage';
import { PENDING_PREFIX, resumable, type PendingPayment } from '@/lib/momo';
import { formatKwacha } from '@/lib/venues/pricing';

/** On Home and Bookings: any MoMo payment started on this phone that hasn't settled yet. */
export function PendingPayments() {
  const [items, setItems] = useState<PendingPayment[]>([]);
  useEffect(() => {
    const now = Date.now();
    const found: PendingPayment[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k?.startsWith(PENDING_PREFIX)) continue;
        const p = store.get<PendingPayment | null>(k, null);
        if (resumable(p, now) && p.href) found.push(p);
        else store.remove(k);
      }
    } catch { /* storage blocked */ }
    setItems(found);
  }, []);
  return (
    <>
      {items.map((p) => (
        <Notice key={p.paymentId} tone="accent" title={`${formatKwacha(p.amount)} ${p.what} is waiting`} action={<Link href={p.href} className="inline-flex h-10 items-center text-sm font-semibold underline underline-offset-4">Open</Link>}>
          Approve the prompt on your phone, or open it to try again.
        </Notice>
      ))}
    </>
  );
}
