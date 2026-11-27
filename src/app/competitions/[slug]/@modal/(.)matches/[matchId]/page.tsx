import { notFound } from 'next/navigation';
import { MatchModal } from '@/components/competition/MatchSheet';
import { loadCompetitionPage } from '@/server/pages';
import { matchSheetData } from '@/server/view';

export default async function MatchModalPage({ params }: { params: { slug: string; matchId: string } }) {
  const data = await loadCompetitionPage(params.slug);
  const sheet = matchSheetData(data, params.matchId);
  if (!sheet) notFound();
  return <MatchModal data={sheet} />;
}
