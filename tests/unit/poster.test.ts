import { describe, expect, it } from 'vitest';
import type { Match, StandingRow } from '@/lib/models';
import { fitText, textWidth } from '@/lib/poster/fit';
import {
  availablePosters, buildChampionPoster, buildListPoster, buildMatchPoster, posterKindFor, posterVersion, type PosterData,
} from '@/lib/poster/model';
import { badgeShape, monogram, shortCode, stripEmoji } from '@/lib/poster/monogram';
import { contrastRatio, deltaE, kitFor, PALETTE, resolveClash } from '@/lib/poster/palette';
import { formatKickoff } from '@/lib/poster/time';

const INK = '#0b0b0c';

describe('palette', () => {
  it('every kit has readable text and stands out on the dark poster', () => {
    for (const k of PALETTE) {
      expect(contrastRatio(k.fg, k.bg), k.key).toBeGreaterThanOrEqual(4.5);
      if (!k.ring) expect(contrastRatio(k.bg, INK), k.key).toBeGreaterThanOrEqual(3);
    }
  });
  it('derives a stable colour from the id, not the name', () => {
    expect(kitFor({ id: 'abc' }).kit).toEqual(kitFor({ id: 'abc' }).kit);
    expect(kitFor({ id: 'abc', kit: 'violet' })).toEqual({ kit: PALETTE.find((k) => k.key === 'violet'), explicit: true });
    expect(kitFor({ id: 'abc', kit: 'nonsense' }).explicit).toBe(false);
  });
  it('resolves every clash, and home keeps its colour', () => {
    for (const h of PALETTE) {
      for (const a of PALETTE) {
        const [hk, ak] = resolveClash({ kit: h, explicit: false }, { kit: a, explicit: false });
        expect(hk).toBe(h);
        expect(hk.family !== ak.family && deltaE(hk.bg, ak.bg) >= 25, `${h.key} v ${a.key} → ${ak.key}`).toBe(true);
      }
    }
  });
  it('keeps an organiser-chosen away colour when home is derived', () => {
    const red = PALETTE[0];
    const [hk, ak] = resolveClash({ kit: red, explicit: false }, { kit: red, explicit: true });
    expect(ak).toBe(red);
    expect(hk).not.toBe(red);
  });
});

describe('monogram', () => {
  it.each([
    ['Kabwe Warriors FC', 'KW'], ['Zesco', 'ZE'], ['The Lions', 'LI'], ['7 Stars', '7S'], ['Manchester United', 'MA'],
    ['🔥 Fire Ballers 🔥', 'FB'], ['', '?'], ['X', 'X'], ['Nkana-Red Devils', 'NR'],
  ])('%s → %s', (name, out) => expect(monogram(name)).toBe(out));
  it('makes 3-letter codes and stable shapes', () => {
    expect(shortCode('Kabwe Warriors')).toBe('KAB');
    expect(shortCode('FC')).toBe('FC');
    expect(badgeShape('team-1')).toBe(badgeShape('team-1'));
    expect(stripEmoji('Lions 🦁 FC')).toBe('Lions FC');
  });
});

describe('fitText', () => {
  it('uses the biggest size that fits, within the line limit', () => {
    const short = fitText('Zesco', { maxWidth: 600, maxLines: 2, sizes: [132, 112, 96] });
    expect(short).toEqual({ fontSize: 132, lines: ['ZESCO'] });
    const long = fitText('Lusaka Dynamos Football Academy Under 17', { maxWidth: 600, maxLines: 2, sizes: [132, 112, 96, 80] });
    expect(long.lines.length).toBeLessThanOrEqual(2);
    for (const l of long.lines) expect(textWidth(l, long.fontSize)).toBeLessThanOrEqual(600);
  });
  it('truncates with an ellipsis when nothing fits', () => {
    const r = fitText('Supercalifragilisticexpialidocious Wanderers Athletic', { maxWidth: 300, maxLines: 1, sizes: [80, 60] });
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].endsWith('…')).toBe(true);
    expect(textWidth(r.lines[0], 60)).toBeLessThanOrEqual(300);
  });
});

describe('kick-off time', () => {
  it('prints Lusaka time with the zone', () => {
    // Sat 5 Dec 2026 13:00 UTC = 15:00 in Lusaka
    expect(formatKickoff(Date.UTC(2026, 11, 5, 13, 0))).toEqual({ date: 'SAT 5 DEC', time: '15:00 CAT' });
  });
});

/* --- poster models ------------------------------------------------------ */

let n = 0;
function match(p: Partial<Match>): Match {
  n += 1;
  return {
    id: `m${n}`, round: 1, position: n, bracket: null, label: 'Round 1', homeId: 'a', awayId: 'b', homeScore: null, awayScore: null,
    winnerId: null, loserId: null, status: 'scheduled', homeDead: false, awayDead: false, homeFrom: null, awayFrom: null,
    nextMatchId: null, nextSlot: null, loserNextMatchId: null, loserNextSlot: null, resetOf: null, reportedBy: null, reportedAt: null,
    reportedWinnerId: null, pendingFor: [], confirmDeadline: null, disputeNote: null, scheduledAt: null, venue: null, history: [],
    ...p,
  } as Match;
}
const row = (id: string, name: string, rank: number, points: number, played = 3): StandingRow => ({
  participantId: id, name, rank, played, won: 1, drawn: 0, lost: 2, gf: 4, ga: 5, gd: -1, points, form: [],
});
function data(matches: Match[], extra: Partial<PosterData['competition']> = {}): PosterData {
  return {
    competition: {
      name: 'Lusaka Sunday League ⚽', joinCode: 'AB12CD', format: 'round_robin', status: 'active', venueName: 'Arena 5',
      settings: { scoreLabel: 'Goals' } as PosterData['competition']['settings'],
      standings: [row('a', 'Kabwe Warriors', 1, 9), row('b', 'Zesco Stars', 2, 6)], leaderboard: [],
      summary: { championId: null, championName: null, finishedAt: null },
      ...extra,
    },
    participants: [{ id: 'a', name: 'Kabwe Warriors' }, { id: 'b', name: 'Zesco Stars' }, { id: 'c', name: 'Nkana' }, { id: 'd', name: 'Power Dynamos' }],
    matches,
  };
}
const SITE = 'amangalo.app';

describe('posterKindFor', () => {
  it.each([
    ['scheduled', 'matchday'], ['live', 'matchday'], ['confirmed', 'fulltime'], ['reported', null], ['disputed', null],
    ['bye', null], ['void', null], ['pending', null],
  ] as const)('%s → %s', (status, kind) => {
    expect(posterKindFor(match({ status, homeScore: 1, awayScore: 0 }))).toBe(kind);
  });
  it('needs both teams', () => expect(posterKindFor(match({ awayId: null }))).toBeNull());
});

describe('match posters', () => {
  it('matchday: date TBC, venue falls back to the competition venue, emoji stripped', () => {
    const m = match({});
    const p = buildMatchPoster(data([m]), m.id, SITE)!;
    expect(p).toMatchObject({ kind: 'matchday', headline: 'MATCHDAY', date: 'DATE TBC', time: null, venue: 'Arena 5', competition: 'Lusaka Sunday League', footer: 'amangalo.app/c/AB12CD' });
    expect(p.home.kit.key).not.toBe(p.away.kit.key);
    expect(p.alt).toContain('Kabwe Warriors v Zesco Stars');
  });
  it('full time: the loser is dimmed', () => {
    const m = match({ status: 'confirmed', homeScore: 3, awayScore: 1, venue: 'Woodlands', scheduledAt: Date.UTC(2026, 11, 5, 13) });
    const p = buildMatchPoster(data([m]), m.id, SITE)!;
    expect(p).toMatchObject({ kind: 'fulltime', headline: 'FULL TIME', chip: null, venue: 'Woodlands', date: 'SAT 5 DEC' });
    expect([p.home.dim, p.away.dim]).toEqual([false, true]);
    expect(p.alt).toBe('Full time: Kabwe Warriors 3, Zesco Stars 1. Lusaka Sunday League, Round 1.');
  });
  it('a draw dims nobody', () => {
    const m = match({ status: 'confirmed', homeScore: 2, awayScore: 2 });
    const p = buildMatchPoster(data([m]), m.id, SITE)!;
    expect(p.chip).toBe('DRAW');
    expect([p.home.dim, p.away.dim]).toEqual([false, false]);
  });
  it('a level knockout says who went through; special rounds become the headline', () => {
    const m = match({ status: 'confirmed', homeScore: 1, awayScore: 1, winnerId: 'b', label: 'Semi-final' });
    const p = buildMatchPoster(data([m], { format: 'single_elim' }), m.id, SITE)!;
    expect(p.chip).toBe('ZESCO STARS GO THROUGH');
    expect(p.home.dim).toBe(true);
    const next = match({ label: 'Final' });
    expect(buildMatchPoster(data([next], { format: 'single_elim' }), next.id, SITE)!.headline).toBe('FINAL');
  });
  it('returns null for unpublishable matches', () => {
    const m = match({ status: 'reported', homeScore: 1, awayScore: 0 });
    expect(buildMatchPoster(data([m]), m.id, SITE)).toBeNull();
    expect(buildMatchPoster(data([m]), 'nope', SITE)).toBeNull();
  });
  it('version changes with the score, a name or a colour, and only then', () => {
    const m = match({ status: 'confirmed', homeScore: 3, awayScore: 1 });
    const v = posterVersion(buildMatchPoster(data([m]), m.id, SITE)!);
    expect(posterVersion(buildMatchPoster(data([m]), m.id, SITE)!)).toBe(v);
    expect(posterVersion(buildMatchPoster(data([{ ...m, awayScore: 2 }]), m.id, SITE)!)).not.toBe(v);
    const renamed = data([m]);
    renamed.participants[0] = { id: 'a', name: 'Kabwe Warriors FC' };
    expect(posterVersion(buildMatchPoster(renamed, m.id, SITE)!)).not.toBe(v);
    const recoloured = data([m]);
    recoloured.participants[0] = { id: 'a', name: 'Kabwe Warriors', kit: 'violet' };
    expect(posterVersion(buildMatchPoster(recoloured, m.id, SITE)!)).not.toBe(v);
  });
});

describe('list and champion posters', () => {
  it('fixtures: the first round with games to play, capped at 8 with a count', () => {
    const ms = [
      match({ round: 1, status: 'confirmed', homeScore: 1, awayScore: 0 }),
      ...Array.from({ length: 10 }, (_, i) => match({ round: 2, label: 'Round 2', homeId: i % 2 ? 'c' : 'a', awayId: i % 2 ? 'd' : 'b', scheduledAt: Date.UTC(2026, 11, 12, 8 + i) })),
    ];
    const p = buildListPoster(data(ms), 'fixtures', SITE)!;
    expect(p.subtitle).toBe('Round 2 · SAT 12 DEC');
    expect(p.rows).toHaveLength(8);
    expect(p.more).toBe(2);
    expect(p.rows[0].centre).toBe('10:00');
  });
  it('results: the latest round with results', () => {
    const ms = [
      match({ round: 1, status: 'confirmed', homeScore: 2, awayScore: 0, history: [{ at: 1, by: null, byName: '', action: 'confirmed', homeScore: 2, awayScore: 0 }] }),
      match({ round: 2, label: 'Round 2', status: 'confirmed', homeScore: 0, awayScore: 1, history: [{ at: 5, by: null, byName: '', action: 'confirmed', homeScore: 0, awayScore: 1 }] }),
    ];
    const p = buildListPoster(data(ms), 'results', SITE)!;
    expect(p.subtitle).toBe('Round 2');
    expect(p.rows[0]).toMatchObject({ centre: '0–1' });
    expect(p.rows[0].home!.dim).toBe(true);
  });
  it('table and champion', () => {
    const d = data([], { status: 'completed', summary: { championId: 'a', championName: 'Kabwe Warriors', finishedAt: 1 } });
    const t = buildListPoster(d, 'table', SITE)!;
    expect(t.columns).toEqual(['P', 'W', 'D', 'L', 'GD', 'PTS']);
    expect(t.rows[0]).toMatchObject({ rank: 1, highlight: true, cells: ['3', '1', '0', '2', '-1', '9'] });
    const c = buildChampionPoster(d, SITE)!;
    expect(c).toMatchObject({ headline: 'CHAMPIONS', line: 'P3 W1 D0 L2 · 9 PTS' });
    expect(c.team.name).toBe('Kabwe Warriors');
    expect(availablePosters(d)).toEqual(['table', 'champion']);
  });
});

describe('photo backdrops', () => {
  it('cover-crops a landscape photo into a story, centred or nudged', async () => {
    const { coverRect } = await import('@/lib/poster/cover');
    const r = coverRect(1600, 900, 810, 1440);
    expect(r.sh).toBe(900);
    expect(r.sw).toBeCloseTo(506.25);
    expect(r.sx).toBeCloseTo((1600 - 506.25) / 2);
    expect(coverRect(900, 1600, 810, 1013, 0).sy).toBe(0);
    expect(coverRect(900, 1600, 810, 1013, 1).sy).toBeCloseTo(1600 - 900 * (1013 / 810));
  });
  it('keeps white text readable on any photo (scrim of at least 0.55)', async () => {
    const { PHOTO_SCRIM } = await import('@/lib/poster/model');
    for (const a of Object.values(PHOTO_SCRIM)) {
      expect(a).toBeGreaterThanOrEqual(0.55);
      // Worst case: a pure white photo under the scrim, white text on top.
      const bg = Math.round(255 * (1 - a));
      const hex = `#${bg.toString(16).padStart(2, '0').repeat(3)}`;
      expect(contrastRatio('#ffffff', hex)).toBeGreaterThanOrEqual(3);
    }
  });
});
