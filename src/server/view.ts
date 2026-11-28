import 'server-only';
import { championOf, upcoming } from '@/lib/formats';
import type { MatchSheetData } from '@/components/competition/MatchSheet';
import type { OrganizerInfo } from '@/components/competition/OrganizerBar';
import type { ShareInfo } from '@/components/competition/ShareSheet';
import { describeSource } from '@/lib/formats';
import { FORMAT_LABEL } from '@/lib/models';
import { availablePosters, buildChampionPoster, buildListPoster, buildMatchPoster, posterVersion, type CompPosterKind } from '@/lib/poster/model';
import { posterSite } from './poster/request';
import type { CompetitionData } from './repo';

export function organizerInfo(d: CompetitionData): OrganizerInfo {
  const c = d.competition;
  const championId = c.status === 'active'
    ? championOf(c.format, d.matches, d.participants, c.settings)
    : null;
  return {
    id: c.id,
    slug: c.slug,
    ownerId: c.ownerId,
    adminIds: c.adminIds ?? [],
    status: c.status,
    championReady: Boolean(championId) || (c.format === 'round_robin' && d.matches.length > 0 && d.matches.every((m) => m.status === 'confirmed')),
    championName: championId ? d.participants.find((p) => p.id === championId)?.name ?? null : null,
    hasResults: d.matches.some((m) => m.status === 'confirmed') || d.scores.length > 0,
  };
}

export function shareInfo(d: CompetitionData): ShareInfo {
  const c = d.competition;
  let textTable = '';
  if (c.format === 'round_robin' && c.standings.length) {
    textTable = c.standings.slice(0, 10).map((r) => `${r.rank}. ${r.name}  ${r.points} pts (P${r.played})`).join('\n');
  } else if (c.format === 'leaderboard' && c.leaderboard.length) {
    textTable = c.leaderboard.filter((r) => r.rank != null).slice(0, 10).map((r) => `${r.rank}. ${r.name}  ${r.value}`).join('\n');
  } else {
    const names = new Map(d.participants.map((p) => [p.id, p.name]));
    textTable = upcoming(d.matches).slice(0, 8)
      .map((m) => `${m.label}: ${names.get(m.homeId ?? '') ?? describeSource(m.homeFrom, d.matches)} v ${names.get(m.awayId ?? '') ?? describeSource(m.awayFrom, d.matches)}`)
      .join('\n');
  }
  if (c.summary?.championName) textTable = `🏆 Champion: ${c.summary.championName}\n${textTable}`;
  return {
    name: c.name,
    slug: c.slug,
    joinCode: c.joinCode,
    format: FORMAT_LABEL[c.format],
    textTable,
    posters: compPosters(d),
    venueId: c.venueId ?? null,
    canJoin: c.registration !== 'closed' && (c.status === 'draft' || (c.format === 'leaderboard' && c.status === 'active')),
  };
}

export function matchSheetData(d: CompetitionData, matchId: string): MatchSheetData | null {
  const m = d.matches.find((x) => x.id === matchId);
  if (!m) return null;
  const c = d.competition;
  const person = (id: string | null, fallback: string) => {
    const p = id ? d.participants.find((x) => x.id === id) : null;
    return { id, name: p?.name ?? fallback, userId: p?.userId ?? null };
  };
  return {
    competition: {
      id: c.id,
      slug: c.slug,
      format: c.format,
      status: c.status,
      ownerId: c.ownerId,
      adminIds: c.adminIds ?? [],
      reporting: c.settings.reporting,
      scoreLabel: c.settings.scoreLabel,
    },
    match: m,
    poster: (() => {
      const p = buildMatchPoster(d, m.id, posterSite());
      return p ? { kind: p.kind, version: posterVersion(p), alt: p.alt, name: c.name, venueId: m.venueId ?? c.venueId ?? null } : null;
    })(),
    home: person(m.homeId, m.homeDead ? 'Bye' : describeSource(m.homeFrom, d.matches)),
    away: person(m.awayId, m.awayDead ? 'Bye' : describeSource(m.awayFrom, d.matches)),
  };
}

/** Competition posters that have something to show, with their cache versions. */
export function compPosters(d: CompetitionData): { kind: CompPosterKind; version: string; alt: string }[] {
  const site = posterSite();
  return availablePosters(d).flatMap((kind) => {
    const p = kind === 'champion' ? buildChampionPoster(d, site) : buildListPoster(d, kind, site);
    return p ? [{ kind, version: posterVersion(p), alt: p.alt }] : [];
  });
}
