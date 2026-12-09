import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { competitionIdForSlug, getCompetitionData, getCompetitionDataFresh, type CompetitionData } from './repo';
import { autoAcceptOverdue } from './service';

/**
 * Loads a competition for a page. Overdue reported results (24h without the
 * opponent confirming) are accepted here as well as by the daily job.
 */
export const loadCompetitionPage = cache(async (slug: string): Promise<CompetitionData> => {
  const id = await competitionIdForSlug(slug);
  if (!id) notFound();
  let data = await getCompetitionData(id);
  if (!data) notFound();
  const overdue = data.matches.some((m) => m.status === 'reported' && m.confirmDeadline != null && m.confirmDeadline <= Date.now());
  if (overdue && data.competition.status === 'active') {
    const accepted = await autoAcceptOverdue(id).catch(() => 0);
    if (accepted) data = (await getCompetitionDataFresh(id)) ?? data;
  }
  return data;
});

/** Public, client-safe participant info (no claim token hashes). */
export function participantMap(data: CompetitionData) {
  return Object.fromEntries(data.participants.map((p) => [p.id, { name: p.name, userId: p.userId, seed: p.seed }]));
}
export type ParticipantMap = ReturnType<typeof participantMap>;
