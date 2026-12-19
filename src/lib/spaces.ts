import { can, type Capability, type Role } from './access/roles';

/**
 * Spaces: the three parts of the app (Playing, Organising, Venue). A person only
 * ever sees the spaces they have; one space means a flat menu with no switch.
 * Everything here is pure so the server, the shell and the tests share it.
 */
export const SPACES = ['playing', 'organising', 'venue'] as const;
export type Space = (typeof SPACES)[number];

export const SPACE_LABEL: Record<Space, string> = { playing: 'Playing', organising: 'Organising', venue: 'Venue' };

export interface SpaceVenue {
  id: string;
  slug: string;
  name: string;
  role: Role;
}

export interface SpacesInfo {
  spaces: Space[];
  venues: SpaceVenue[];
  /** Results waiting on an organiser (the "To check" count). */
  toCheck: number;
}

export interface SpaceSignals {
  organises: boolean;
  plays: boolean;
  follows: boolean;
  venues: SpaceVenue[];
}

/** What the server knows; follows live on the phone and are added there. */
export type ServerSignals = Omit<SpaceSignals, 'follows'> & { toCheck: number };

/**
 * Which spaces a person has. Anyone with nothing yet is a player (that is how
 * everyone arrives, from a shared link); a venue-only or organise-only person
 * never sees Playing.
 */
export function spacesFor(s: SpaceSignals): Space[] {
  const out: Space[] = [];
  const other = s.organises || s.venues.length > 0;
  if (s.plays || s.follows || !other) out.push('playing');
  if (s.organises) out.push('organising');
  if (s.venues.length) out.push('venue');
  return out;
}

export const GUEST_SPACES: SpacesInfo = { spaces: ['playing'], venues: [], toCheck: 0 };

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Extra paths that also light this item up. */
  match?: string[];
  exact?: boolean;
}

export type NavIcon = 'home' | 'matches' | 'bookings' | 'following' | 'list' | 'create' | 'today' | 'calendar' | 'people' | 'money' | 'more' | 'venues';

interface VenueTab { path: string; label: string; icon: NavIcon; cap?: Capability }

/** Fixed order; a tab the role can't use is left out rather than disabled. */
const VENUE_TABS: VenueTab[] = [
  { path: 'desk', label: 'Today', icon: 'today' },
  { path: 'calendar', label: 'Calendar', icon: 'calendar' },
  { path: 'people', label: 'People', icon: 'people' },
  { path: 'money', label: 'Money', icon: 'money', cap: 'money' },
  { path: 'manage', label: 'More', icon: 'more', cap: 'settings' },
];

export function venueNav(v: Pick<SpaceVenue, 'slug' | 'role'>): NavItem[] {
  return VENUE_TABS.filter((t) => !t.cap || can(v.role, t.cap)).map((t) => ({ href: `/venues/${v.slug}/${t.path}`, label: t.label, icon: t.icon }));
}

export const PLAYING_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Home', icon: 'home', exact: true },
  { href: '/matches', label: 'Matches', icon: 'matches', match: ['/competitions', '/c/', '/j'] },
  { href: '/bookings', label: 'Bookings', icon: 'bookings', match: ['/venues', '/v/', '/b/'] },
  { href: '/following', label: 'Following', icon: 'following' },
];

export const ORGANISING_NAV: NavItem[] = [
  { href: '/organise', label: 'Competitions', icon: 'list' },
  { href: '/competitions/new', label: 'Create', icon: 'create', exact: true },
];

/** The menu for one space. Venue needs the venue in view (or the first one). */
export function navFor(space: Space, venue: SpaceVenue | null): NavItem[] {
  if (space === 'playing') return PLAYING_NAV;
  if (space === 'organising') return ORGANISING_NAV;
  return venue ? venueNav(venue) : [];
}

export function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`)) return true;
  return (item.match ?? []).some((m) => pathname === m || pathname.startsWith(m.endsWith('/') ? m : `${m}/`));
}

/** The venue slug in a staff path (/venues/{slug}/desk and friends), if any. */
export function venueSlugOf(pathname: string): string | null {
  const m = /^\/venues\/([^/]+)\/(desk|calendar|people|money|manage)(\/|$)/.exec(pathname);
  return m ? m[1] : null;
}

/**
 * The space a page belongs to, or null for pages every space shares (profile,
 * a public competition page). The shell then keeps the last space.
 */
export function spaceOfPath(pathname: string): Space | null {
  if (venueSlugOf(pathname) || pathname === '/venues/all') return 'venue';
  if (pathname.startsWith('/organise') || pathname.startsWith('/competitions/new') || /^\/competitions\/[^/]+\/manage/.test(pathname)) return 'organising';
  if (PLAYING_NAV.some((i) => isActive(pathname, i))) return 'playing';
  return null;
}

/** Picks the space to show: the page's own, else the last one used, else the first the person has. */
export function currentSpace(info: SpacesInfo, pathname: string, last: Space | null): Space {
  const own = spaceOfPath(pathname);
  if (own && info.spaces.includes(own)) return own;
  if (last && info.spaces.includes(last)) return last;
  return info.spaces[0] ?? 'playing';
}

/** Where a space opens: Playing home, the organiser list, or the venue (All venues when there are several). */
export function spaceHome(space: Space, venues: SpaceVenue[]): string {
  if (space === 'playing') return '/dashboard';
  if (space === 'organising') return '/organise';
  return venues.length === 1 ? `/venues/${venues[0].slug}/desk` : '/venues/all';
}

/** The spaces a person can still add, in plain words for the account menu. */
export function addableSpaces(spaces: Space[]): { space: Space; label: string; href: string }[] {
  const all = [
    { space: 'organising' as const, label: 'Run a league', href: '/competitions/new' },
    { space: 'venue' as const, label: 'List your venue', href: '/venues/new' },
  ];
  return all.filter((a) => !spaces.includes(a.space));
}
