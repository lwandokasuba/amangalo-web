import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clock, MapPin, Trophy } from 'lucide-react';
import { StaffLink } from '@/components/venues/StaffLink';
import { VenueHero, type HeroVariant } from '@/components/venues/VenueHero';
import { VenueBooking } from '@/components/venues/VenueBooking';
import { SectionTitle } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { FORMAT_LABEL } from '@/lib/models';
import { upcomingDates, venueSlots } from '@/lib/venues/availability';
import { waLink } from '@/lib/venues/messages';
import { priceRange } from '@/lib/venues/pricing';
import { fmtMinutes, todayIn, WEEKDAYS } from '@/lib/venues/time';
import { SPORT_LABEL } from '@/lib/venues/types';
import { competitionsAtVenue, getDay, getVenue, venueIdForSlug } from '@/server/venueRepo';

type Props = { params: { slug: string }; searchParams: { hero?: string } };

async function load(slug: string) {
  const id = await venueIdForSlug(slug);
  const venue = id ? await getVenue(id) : null;
  if (!venue) notFound();
  return venue;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await load(params.slug);
  const description = `${v.sports.map((s) => SPORT_LABEL[s]).join(', ')} in ${v.area || v.city}. ${priceRange(v)}. See free slots and request a booking.`;
  return { title: v.name, description, openGraph: { title: v.name, description }, robots: v.visibility === 'unlisted' ? { index: false } : undefined };
}

export default async function VenuePage({ params, searchParams }: Props) {
  const venue = await load(params.slug);
  const now = Date.now();
  const today = todayIn(venue.timezone, now);
  const [day, comps] = await Promise.all([getDay(venue.id, today), competitionsAtVenue(venue.id)]);
  const initial = venueSlots(venue, today, day, now);
  const staffIds = [venue.ownerId, ...(venue.managerIds ?? []), ...(venue.staffIds ?? [])];
  const hoursText = (() => {
    const groups: string[] = [];
    venue.hours.forEach((h, i) => {
      const t = h ? `${fmtMinutes(h.open)}–${fmtMinutes(h.close)}` : 'Closed';
      groups.push(`${WEEKDAYS[i]} ${t}`);
    });
    const allSame = venue.hours.every((h) => JSON.stringify(h) === JSON.stringify(venue.hours[0]));
    return allSame ? `Every day ${venue.hours[0] ? `${fmtMinutes(venue.hours[0].open)}–${fmtMinutes(venue.hours[0].close)}` : 'closed'}` : groups.join(' · ');
  })();

  return (
    <div className="space-y-6">
      <VenueHero
        venue={venue}
        variant={(['A', 'B', 'C', 'D'].includes(searchParams.hero ?? '') ? searchParams.hero : 'auto') as HeroVariant}
        breadcrumb={(
          <div className="flex items-center gap-2 text-xs text-fg-3">
          <Link href="/venues" className="hover:text-fg">Venues</Link><span aria-hidden>/</span><span>{venue.area || venue.city}</span>
        </div>
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold lg:text-2xl">{venue.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-2">
              {venue.status === 'paused' ? <Pill tone="warning" dot>Not taking bookings</Pill> : null}
              <span className="inline-flex items-center gap-1"><MapPin size={14} strokeWidth={1.5} aria-hidden />{[venue.address, venue.area, venue.city].filter(Boolean).join(', ')}</span>
              <span aria-hidden>·</span><span className="tnum">{priceRange(venue)}</span>
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs text-fg-3"><Clock size={12} strokeWidth={1.5} aria-hidden />{hoursText}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {venue.whatsapp ? (
              <a href={waLink(venue.whatsapp, `Hi ${venue.name}, I found you on Amangalo.`)} target="_blank" rel="noopener noreferrer"
                className="inline-flex h-8 items-center rounded border border-success/60 px-3 text-sm font-medium text-success hover:bg-success/10">WhatsApp</a>
            ) : null}
            <StaffLink slug={venue.slug} ids={staffIds} />
          </div>
        </div>
        {venue.description ? <p className="max-w-2xl text-sm text-fg-2">{venue.description}</p> : null}
      </VenueHero>

      <section aria-labelledby="book">
        <h2 id="book" className="mb-3 text-lg font-semibold">Pick a free slot</h2>
        {venue.status === 'active' ? (
          <VenueBooking
            venue={{
              id: venue.id, slug: venue.slug, name: venue.name, slotMinutes: venue.slotMinutes, courts: venue.courts, priceRules: venue.priceRules,
              deposit: venue.deposit, bookingMode: venue.bookingMode, cancelCutoffHours: venue.cancelCutoffHours, payTo: venue.payTo,
              paymentsConnected: venue.paymentsConnected, holdMinutes: venue.holdMinutes,
            }}
            dates={upcomingDates(venue, now)}
            today={today}
            initial={initial}
          />
        ) : (
          <p className="rounded-md border border-dashed border-border-strong p-6 text-sm text-fg-2">This venue isn’t taking online bookings right now. Message them on WhatsApp.</p>
        )}
      </section>

      {comps.length ? (
        <section>
          <SectionTitle>Competitions here</SectionTitle>
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {comps.map((c) => (
              <li key={c.id}>
                <Link href={`/competitions/${c.slug}`} className="flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 hover:bg-hover lg:px-3">
                  <Trophy size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <span className="text-xs text-fg-3">{FORMAT_LABEL[c.format]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
