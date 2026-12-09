import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Trophy } from 'lucide-react';
import { JsonLd } from '@/components/seo/JsonLd';
import { StaffLink } from '@/components/venues/StaffLink';
import { HERO_VARIANTS, VenueHero, type HeroVariant } from '@/components/venues/VenueHero';
import { VenueBooking } from '@/components/venues/VenueBooking';
import { EmptyState, SectionTitle } from '@/components/ui/notice';
import { Pill } from '@/components/ui/status';
import { FORMAT_LABEL } from '@/lib/models';
import { upcomingDates, venueSlots } from '@/lib/venues/availability';
import { photoUrl } from '@/lib/venues/photos';
import { waLink } from '@/lib/venues/messages';
import { venueJsonLd } from '@/lib/seo';
import { OG_BASE } from '@/lib/site';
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
  const cover = v.photos?.[0];
  // Setting openGraph here drops the inherited site-wide image, so name it when there's no photo.
  const images = [cover ? { url: photoUrl(v.id, cover, 'lg'), alt: v.name } : '/opengraph-image'];
  return {
    title: v.name,
    description,
    openGraph: { ...OG_BASE, title: v.name, description, images },
    robots: v.visibility === 'unlisted' ? { index: false } : undefined,
  };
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
      <JsonLd data={venueJsonLd(venue)} />
      <VenueHero
        venue={venue}
        variant={((HERO_VARIANTS as readonly string[]).includes(searchParams.hero ?? '') ? searchParams.hero : 'auto') as HeroVariant}
        content={{
          crumbs: [{ href: '/venues', label: 'Venues' }, { label: venue.area || venue.city }],
          title: venue.name,
          address: [venue.address, venue.area, venue.city].filter(Boolean).join(', '),
          price: priceRange(venue),
          hours: hoursText,
          badge: venue.status === 'paused' ? <Pill tone="warning" dot>Not taking bookings</Pill> : undefined,
          whatsappHref: venue.whatsapp ? waLink(venue.whatsapp, `Hi ${venue.name}, I found you on Amangalo.`) : null,
          actions: <StaffLink slug={venue.slug} ids={staffIds} />,
        }}
      >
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
          <EmptyState title="Not taking online bookings right now">{venue.whatsapp ? 'Message them on WhatsApp to ask about a court.' : 'Check back later, or ask at the venue.'}</EmptyState>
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
