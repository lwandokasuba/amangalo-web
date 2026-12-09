'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { Notice, SectionTitle } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { api } from '@/lib/client/api';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';
import type { BookingStatus } from '@/lib/venues/types';
import { STATUS_TEXT } from './BookingPage';

interface Item { venueId: string; venueName: string; venueSlug: string; id: string; code: string; status: BookingStatus; date: string; startMin: number; endMin: number; startAt: number; court: string; price: number; paid: number }
interface MyVenue { id: string; slug: string; name: string; area: string; role: string }

const row = 'flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 hover:bg-hover lg:min-h-10 lg:px-3';

/** "Your venues" (desk shortcuts) and "My bookings" on the dashboard. */
export function MyBookings() {
  const [data, setData] = useState<{ bookings: Item[]; venues: MyVenue[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api<{ bookings: Item[]; venues: MyVenue[] }>('/api/me/bookings').then(setData).catch(() => setFailed(true)); }, []);
  if (failed) return <Notice tone="error">Couldn’t load your bookings and venues. Check your connection and reload.</Notice>;
  if (!data) return null;
  const now = Date.now();
  const upcoming = data.bookings.filter((b) => b.startAt >= now - 3 * 3600_000 && ['pending', 'awaiting_payment', 'confirmed'].includes(b.status)).sort((a, b) => a.startAt - b.startAt);
  const past = data.bookings.filter((b) => !upcoming.includes(b)).slice(0, 5);
  return (
    <>
      {data.venues.length ? (
        <section>
          <SectionTitle>Your venues</SectionTitle>
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {data.venues.map((v) => (
              <li key={v.id}>
                <Link href={`/venues/${v.slug}/desk`} data-row className={row}>
                  <MapPin size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{v.name}</span>
                  <span className="text-xs capitalize text-fg-3">{v.role}</span>
                  <span className="text-xs text-fg-2">Open desk</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {upcoming.length || past.length ? (
        <section>
          <SectionTitle action={<Link href="/venues" className="text-xs text-fg-2 hover:text-fg">Find a court</Link>}>My bookings</SectionTitle>
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {[...upcoming, ...past].map((b) => (
              <li key={`${b.venueId}-${b.id}`}>
                <Link href={`/b/${b.venueId}.${b.id}`} className={row}>
                  <CalendarDays size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{b.venueName} · {b.court}</span>
                    <span className="block text-xs text-fg-3 tnum">{fmtDate(b.date)} · {fmtRange(b.startMin, b.endMin)} · {formatKwacha(b.price)}</span>
                  </span>
                  <Pill tone={STATUS_TEXT[b.status].tone} dot>{STATUS_TEXT[b.status].label}</Pill>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
