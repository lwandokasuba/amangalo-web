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
import { formatKwacha, priceRange } from '@/lib/venues/pricing';
import { fmtMinutes, todayIn, WEEKDAYS } from '@/lib/venues/time';
import { SPORT_LABEL } from '@/lib/venues/types';
import { competitionsAtVenue, getDay, getVenue, venueIdForSlug } from '@/server/venueRepo';
import { ClassesList } from '@/components/venues/ClassesList';
import { featuresOf, PERIOD_LABEL, planLine } from '@/lib/venues/members';
import { upcomingClasses } from '@/server/memberService';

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
  const features = featuresOf(venue);
  const [day, comps, classes] = await Promise.all([getDay(venue.id, today), competitionsAtVenue(venue.id), features.classes ? upcomingClasses(venue.id) : []]);
  const plans = features.memberships ? (venue.plans ?? []).filter((p) => p.active) : [];
  const initial = venueSlots(venue, today, day, now);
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
          actions: <StaffLink venueId={venue.id} slug={venue.slug} />,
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

      {classes.length ? (
        <section aria-labelledby="classes">
          <h2 id="classes" className="mb-3 text-lg font-semibold">Classes this week</h2>
          <ClassesList venueId={venue.id} venueName={venue.name} items={classes} courtName={Object.fromEntries(venue.courts.map((c) => [c.id, c.name]))} />
        </section>
      ) : null}

      {plans.length ? (
        <section aria-labelledby="plans">
          <h2 id="plans" className="mb-3 text-lg font-semibold">Memberships</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {plans.map((p) => (
              <li key={p.id} className="rounded-md border border-border p-3">
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm tnum">{formatKwacha(p.price)} {PERIOD_LABEL[p.period]}</p>
                <p className="mt-1 text-xs text-fg-2">{planLine(p)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-fg-2">Join at the front desk{venue.whatsapp ? <> or <a href={waLink(venue.whatsapp, `Hi ${venue.name}, I'd like to join as a member.`)} className="underline underline-offset-4" target="_blank" rel="noopener noreferrer">ask on WhatsApp</a></> : null}. You pay by MoMo or cash each time; nothing renews by itself.</p>
        </section>
      ) : null}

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
