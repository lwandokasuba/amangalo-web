import type { Metadata } from 'next';
import { LiveProvider } from '@/components/competition/live';
import { MeHighlight } from '@/components/competition/me';
import { loadCompetitionPage, participantMap } from '@/server/pages';

type LayoutProps = { children: React.ReactNode; modal: React.ReactNode; params: { slug: string } };

/** Unlisted competitions stay out of search, along with their match and share pages. */
export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { competition: c } = await loadCompetitionPage(params.slug);
  return c.visibility === 'unlisted' ? { robots: { index: false } } : {};
}

export default async function CompetitionLayout({ children, modal, params }: LayoutProps) {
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
