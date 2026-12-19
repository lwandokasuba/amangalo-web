import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { Pill } from '@/components/ui/status';
import { LIST, ROW } from '@/components/home/CompetitionList';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';
import type { BookingStatus } from '@/lib/venues/types';
import { STATUS_TEXT } from './statusText';

export interface MyBooking { venueId: string; venueName: string; venueSlug: string; id: string; code: string; status: BookingStatus; date: string; startMin: number; endMin: number; startAt: number; court: string; price: number; paid: number }

const LIVE: BookingStatus[] = ['pending', 'awaiting_payment', 'confirmed'];

/** Upcoming (soonest first, from three hours ago) and the rest. */
export function splitBookings(items: MyBooking[], now = Date.now()) {
  const upcoming = items.filter((b) => b.startAt >= now - 3 * 3600_000 && LIVE.includes(b.status)).sort((a, b) => a.startAt - b.startAt);
  const past = items.filter((b) => !upcoming.includes(b));
  return { upcoming, past };
}

export function BookingRows({ items }: { items: MyBooking[] }) {
  return (
    <ul className={LIST}>
      {items.map((b) => (
        <li key={`${b.venueId}-${b.id}`}>
          <Link href={`/b/${b.venueId}.${b.id}`} className={ROW}>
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
  );
}
