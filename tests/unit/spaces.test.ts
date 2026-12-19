import { describe, expect, it } from 'vitest';
import { type SpacesInfo, addableSpaces, currentSpace, isActive, navFor, PLAYING_NAV, spaceHome, spaceOfPath, spacesFor, venueNav, venueSlugOf, type SpaceVenue } from '@/lib/spaces';
import { captainAction, needsWinnerPick, outcome, splitMatches, type MyMatch } from '@/lib/myMatches';
import { afterPoll, PIN_WINDOW_MS, resumable, secondsLeft } from '@/lib/momo';

const venue = (role: SpaceVenue['role'], slug = 'arena-x1'): SpaceVenue => ({ id: slug, slug, name: slug, role });
const none = { organises: false, plays: false, follows: false, venues: [] as SpaceVenue[] };

describe('spacesFor', () => {
  it('starts everyone as a player', () => {
    expect(spacesFor(none)).toEqual(['playing']);
  });
  it('a venue-only manager never sees Playing or Organising', () => {
    expect(spacesFor({ ...none, venues: [venue('manager')] })).toEqual(['venue']);
  });
  it('an organiser-only person sees only Organising', () => {
    expect(spacesFor({ ...none, organises: true })).toEqual(['organising']);
  });
  it('playing comes back once they play, book or follow', () => {
    expect(spacesFor({ ...none, organises: true, follows: true })).toEqual(['playing', 'organising']);
    expect(spacesFor({ ...none, plays: true, venues: [venue('staff')] })).toEqual(['playing', 'venue']);
  });
  it('all three in a fixed order', () => {
    expect(spacesFor({ organises: true, plays: true, follows: false, venues: [venue('owner')] })).toEqual(['playing', 'organising', 'venue']);
  });
});

describe('venue tabs', () => {
  it('front desk gets Today, Calendar and People only', () => {
    expect(venueNav(venue('staff')).map((i) => i.label)).toEqual(['Today', 'Calendar', 'People']);
  });
  it('managers and owners get Money and More too, in a fixed order', () => {
    expect(venueNav(venue('manager')).map((i) => i.label)).toEqual(['Today', 'Calendar', 'People', 'Money', 'More']);
    expect(venueNav(venue('owner', 'b')).map((i) => i.href)).toEqual(['/venues/b/desk', '/venues/b/calendar', '/venues/b/people', '/venues/b/money', '/venues/b/manage']);
  });
  it('no venue, no tabs', () => {
    expect(navFor('venue', null)).toEqual([]);
  });
});

describe('paths', () => {
  it('finds the venue in a staff path only', () => {
    expect(venueSlugOf('/venues/arena-x1/calendar')).toBe('arena-x1');
    expect(venueSlugOf('/venues/arena-x1')).toBeNull();
    expect(venueSlugOf('/venues/all')).toBeNull();
  });
  it('maps pages to spaces', () => {
    expect(spaceOfPath('/venues/a/desk')).toBe('venue');
    expect(spaceOfPath('/venues/all')).toBe('venue');
    expect(spaceOfPath('/organise')).toBe('organising');
    expect(spaceOfPath('/competitions/new')).toBe('organising');
    expect(spaceOfPath('/competitions/cup/manage')).toBe('organising');
    expect(spaceOfPath('/competitions/cup')).toBe('playing');
    expect(spaceOfPath('/bookings')).toBe('playing');
    expect(spaceOfPath('/profile')).toBeNull();
  });
  it('lights the right tab', () => {
    const [home, matches, bookings] = PLAYING_NAV;
    expect(isActive('/dashboard', home)).toBe(true);
    expect(isActive('/dashboard/x', home)).toBe(false);
    expect(isActive('/competitions/cup', matches)).toBe(true);
    expect(isActive('/venues', bookings)).toBe(true);
    expect(isActive('/b/abc', bookings)).toBe(true);
    expect(isActive('/bookingsx', bookings)).toBe(false);
  });
});

describe('currentSpace', () => {
  const info: SpacesInfo = { spaces: ['playing', 'venue'], venues: [venue('owner')], toCheck: 0 };
  it('uses the page’s own space when the person has it', () => {
    expect(currentSpace(info, '/venues/a/desk', 'playing')).toBe('venue');
  });
  it('falls back to the last space on shared pages, then the first', () => {
    expect(currentSpace(info, '/profile', 'venue')).toBe('venue');
    expect(currentSpace(info, '/profile', 'organising')).toBe('playing');
  });
  it('never shows a space the person lacks', () => {
    expect(currentSpace({ spaces: ['venue'], venues: [venue('staff')], toCheck: 0 }, '/dashboard', null)).toBe('venue');
  });
});

describe('spaceHome and adding spaces', () => {
  it('opens one venue directly, several on All venues', () => {
    expect(spaceHome('venue', [venue('owner')])).toBe('/venues/arena-x1/desk');
    expect(spaceHome('venue', [venue('owner'), venue('staff', 'b')])).toBe('/venues/all');
  });
  it('offers only the spaces a person lacks, in plain words', () => {
    expect(addableSpaces(['playing']).map((a) => a.label)).toEqual(['Run a league', 'List your venue']);
    expect(addableSpaces(['playing', 'organising', 'venue'])).toEqual([]);
  });
});

const match = (over: Partial<MyMatch>): MyMatch => ({
  competitionId: 'c', competitionName: 'Cup', slug: 'cup', matchId: 'm', label: 'R1', side: 'home', homeName: 'A', awayName: 'B',
  homeScore: null, awayScore: null, status: 'scheduled', scheduledAt: null, venue: null, needsMe: false,
  canReport: false, reportedByMe: false, knockout: false, ...over,
});

describe('my matches', () => {
  it('puts results to confirm first, then live, then soonest', () => {
    const items = [
      match({ matchId: 'late', scheduledAt: 300 }),
      match({ matchId: 'soon', scheduledAt: 100 }),
      match({ matchId: 'live', status: 'live', scheduledAt: 200 }),
      match({ matchId: 'confirm', status: 'reported', needsMe: true, scheduledAt: 50 }),
      match({ matchId: 'done', status: 'confirmed', homeScore: 2, awayScore: 1 }),
    ];
    const { upcoming, played } = splitMatches(items);
    expect(upcoming.map((m) => m.matchId)).toEqual(['confirm', 'live', 'soon', 'late']);
    expect(played.map((m) => m.matchId)).toEqual(['done']);
  });
  it('reads the result from the caller’s side', () => {
    expect(outcome(match({ homeScore: 2, awayScore: 1 }))).toBe('won');
    expect(outcome(match({ side: 'away', homeScore: 2, awayScore: 1 }))).toBe('lost');
    expect(outcome(match({ homeScore: 1, awayScore: 1 }))).toBe('drew');
    expect(outcome(match({}))).toBeNull();
  });
});

describe('MoMo states', () => {
  const waiting = { kind: 'waiting' as const, paymentId: 'p', startedAt: 0 };
  it('moves to paid or failed on the provider’s answer', () => {
    expect(afterPoll(waiting, 'successful', 1)).toEqual({ kind: 'paid' });
    expect(afterPoll(waiting, 'failed', 1)).toEqual({ kind: 'failed' });
  });
  it('expires after the PIN window, and a late PIN still lands', () => {
    const expired = afterPoll(waiting, 'pending', PIN_WINDOW_MS + 1);
    expect(expired).toEqual({ kind: 'expired', paymentId: 'p' });
    expect(afterPoll(expired, 'successful', PIN_WINDOW_MS + 5)).toEqual({ kind: 'paid' });
  });
  it('keeps waiting without an answer, and ignores polls once settled', () => {
    expect(afterPoll(waiting, null, 1000)).toBe(waiting);
    expect(afterPoll({ kind: 'paid' }, 'failed', 1)).toEqual({ kind: 'paid' });
  });
  it('counts down and forgets stale payments', () => {
    expect(secondsLeft(waiting, 60_000)).toBe(60);
    expect(resumable({ paymentId: 'p', startedAt: 0, amount: 1, what: 'x', href: '/' }, 60_000)).toBe(true);
    expect(resumable({ paymentId: 'p', startedAt: 0, amount: 1, what: 'x', href: '/' }, 16 * 60_000)).toBe(false);
  });
});

describe('captain action', () => {
  it('confirming comes before reporting', () => {
    const items = [match({ matchId: 'r', canReport: true, scheduledAt: 0 }), match({ matchId: 'c', needsMe: true })];
    expect(captainAction(items, 10)).toEqual({ kind: 'confirm', match: items[1] });
  });
  it('only asks for a score once the match has started (or has no time)', () => {
    expect(captainAction([match({ canReport: true, scheduledAt: 100 })], 50)).toBeNull();
    expect(captainAction([match({ canReport: true, scheduledAt: 100 })], 150)?.kind).toBe('report');
    expect(captainAction([match({ canReport: true })], 0)?.kind).toBe('report');
    expect(captainAction([match({})], 0)).toBeNull();
  });
  it('a level knockout score goes to the match page', () => {
    expect(needsWinnerPick({ knockout: true }, 1, 1)).toBe(true);
    expect(needsWinnerPick({ knockout: false }, 1, 1)).toBe(false);
    expect(needsWinnerPick({ knockout: true }, 2, 1)).toBe(false);
  });
});
