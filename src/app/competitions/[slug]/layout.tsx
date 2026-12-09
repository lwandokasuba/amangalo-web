import { LiveProvider } from '@/components/competition/live';
import { MeHighlight } from '@/components/competition/me';
import { loadCompetitionPage, participantMap } from '@/server/pages';

export default async function CompetitionLayout({ children, modal, params }: {
  children: React.ReactNode;
  modal: React.ReactNode;
  params: { slug: string };
}) {
  const data = await loadCompetitionPage(params.slug);
  const people = Object.fromEntries(Object.entries(participantMap(data)).map(([id, p]) => [id, { userId: p.userId }]));
  return (
    <LiveProvider competitionId={data.competition.id} active={data.competition.status === 'active'}>
      <MeHighlight competitionId={data.competition.id} participants={people} />
      {children}
      {modal}
    </LiveProvider>
  );
}
