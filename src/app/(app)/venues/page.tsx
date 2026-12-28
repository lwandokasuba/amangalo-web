import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, MapPin, Search } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { VenueThumb } from '@/components/venues/VenueHero';
import { EmptyState, Notice } from '@/components/ui/notice';
import { cn } from '@/lib/cn';
import { SPORT_LABEL, SPORTS } from '@/lib/venues/types';
import { listPublicVenues, type VenueSummary } from '@/server/venueRepo';

export const metadata: Metadata = { title: 'Courts and venues', description: 'Find a court, see free slots and request a booking.' };

export default async function VenuesPage({ searchParams }: { searchParams: { q?: string; sport?: string } }) {
  const q = searchParams.q?.trim().slice(0, 40) || undefined;
  const sport = SPORTS.includes(searchParams.sport as never) ? searchParams.sport : undefined;
  let items: VenueSummary[] = [];
  let failed = false;
  try {
    items = await listPublicVenues(q, sport);
  } catch (err) {
    console.error(err);
    failed = true;
  }
  const href = (s?: string) => `/venues?${new URLSearchParams({ ...(q ? { q } : {}), ...(s ? { sport: s } : {}) }).toString()}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-xl font-bold tracking-tight">Courts and venues</h1>
        <ButtonLink href="/venues/new" size="sm" variant="secondary">List your venue</ButtonLink>
      </div>
      <form action="/venues" className="relative">
        <Search size={16} strokeWidth={1.5} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
        <label htmlFor="vq" className="sr-only">Search venues</label>
        <input id="vq" name="q" type="search" defaultValue={q} placeholder="Search by name or area"
          className="h-12 w-full rounded border border-border-control bg-transparent pl-9 pr-3 text-md placeholder:text-fg-3 focus:border-accent focus:outline-none focus:shadow-glow lg:h-10" />
      </form>
      <nav aria-label="Sport" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {[undefined, 'futsal', 'football', 'basketball', 'netball', 'tennis', 'padel', 'pool', 'gaming'].map((s) => (
          <Link key={s ?? 'all'} href={href(s)} aria-current={sport === s ? 'page' : undefined}
            className={cn('inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-sm lg:h-7 lg:text-xs', sport === s ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong text-fg-2 hover:text-fg')}>
            {s ? SPORT_LABEL[s as keyof typeof SPORT_LABEL] : 'All'}
          </Link>
        ))}
      </nav>
      {failed ? <Notice tone="error" title="Couldn’t load venues">Check your connection and try again.</Notice> : null}
      {items.length ? (
        <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
          {items.map((v) => (
            <li key={v.id}>
              <Link href={`/venues/${v.slug}`} data-row className="flex min-h-14 items-center gap-3 border-b border-border px-4 py-2 hover:bg-hover lg:px-3">
                <VenueThumb venueId={v.id} photo={v.cover} fallback={<MapPin size={16} strokeWidth={1.5} aria-hidden />} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{v.name}</span>
                  <span className="block truncate text-xs text-fg-3">{[v.area, v.city].filter(Boolean).join(', ')} · {v.sports.map((s) => SPORT_LABEL[s]).join(', ')} · {v.courtCount} {v.courtCount === 1 ? 'court' : 'courts'}</span>
                </span>
                <span className="hidden text-xs text-fg-2 sm:inline tnum">{v.priceLabel}</span>
                <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : !failed ? (
        <EmptyState title={q ? `No venues match “${q}”.` : 'No venues listed here yet.'} action={<ButtonLink href="/venues/new">List your venue free</ButtonLink>}>
          Run a court, pitch or sports centre? Show your free slots and take bookings without the notebook.
        </EmptyState>
      ) : null}
    </div>
  );
}
