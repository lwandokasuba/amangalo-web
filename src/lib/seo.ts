import type { Competition, Match } from './models';
import { FORMAT_LABEL } from './models';
import { photoUrl } from './venues/photos';
import { priceRange } from './venues/pricing';
import { fmtMinutes } from './venues/time';
import type { Venue } from './venues/types';
import { isListedVenue, SPORT_LABEL } from './venues/types';
import { absoluteUrl, iconUrl, SITE_NAME, SITE_URL } from './site';

// schema.org JSON-LD builders. Each returns null for items the app doesn't list publicly.

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "HH:MM"; a close past midnight wraps, which schema.org reads as the next day, and midnight itself is 23:59. */
const hhmm = (mins: number) => (mins > 0 && mins % 1440 === 0 ? '23:59' : fmtMinutes(mins));

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: SITE_NAME, url: SITE_URL, logo: absoluteUrl(iconUrl(512)), areaServed: { '@type': 'Country', name: 'Zambia' } },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#site`,
        name: SITE_NAME,
        url: SITE_URL,
        publisher: { '@id': `${SITE_URL}/#org` },
        inLanguage: 'en-ZM',
        potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/competitions?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      },
    ],
  };
}

export function venueJsonLd(v: Venue) {
  if (!isListedVenue(v)) return null;
  const cover = v.photos?.[0];
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsActivityLocation',
    name: v.name,
    description: v.description || undefined,
    url: absoluteUrl(`/venues/${v.slug}`),
    image: cover ? absoluteUrl(photoUrl(v.id, cover, 'lg')) : undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: v.address || undefined,
      addressLocality: v.area || v.city,
      addressRegion: v.area ? v.city : undefined,
      addressCountry: 'ZM',
    },
    priceRange: priceRange(v),
    keywords: v.sports.map((s) => SPORT_LABEL[s]).join(', '),
    openingHoursSpecification: v.hours.flatMap((h, i) => (h ? [{ '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS[i], opens: hhmm(h.open), closes: hhmm(h.close) }] : [])),
  };
}

/**
 * A competition as a SportsEvent. Dates come only from scheduled fixtures; with none scheduled there is
 * no honest start date, so this returns null rather than invent one.
 */
export function competitionJsonLd(c: Competition, matches: Pick<Match, 'scheduledAt'>[]) {
  if (c.visibility !== 'public') return null;
  const times = matches.map((m) => m.scheduledAt).filter((t): t is number => t != null);
  if (!times.length) return null;
  const start = Math.min(...times);
  const end = c.summary?.finishedAt ?? Math.max(...times);
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: c.name,
    description: c.description || `${FORMAT_LABEL[c.format]} with ${c.participantCount} ${c.participantCount === 1 ? 'player' : 'players'}.`,
    url: absoluteUrl(`/competitions/${c.slug}`),
    startDate: new Date(start).toISOString(),
    endDate: new Date(Math.max(end, start)).toISOString(),
    // schema.org has no "completed" status; a past endDate says it.
    eventStatus: c.status === 'completed' ? undefined : 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: c.venueSlug
      ? { '@type': 'SportsActivityLocation', name: c.venueName ?? undefined, url: absoluteUrl(`/venues/${c.venueSlug}`), address: { '@type': 'PostalAddress', addressCountry: 'ZM' } }
      : { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: 'ZM' } },
  };
}
