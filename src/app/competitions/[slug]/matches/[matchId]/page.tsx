import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { MatchPage } from '@/components/competition/MatchSheet';
import { loadCompetitionPage } from '@/server/pages';
import { matchSheetData } from '@/server/view';

type Props = { params: { slug: string; matchId: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadCompetitionPage(params.slug);
  const sheet = matchSheetData(data, params.matchId);
  return { title: sheet ? `${sheet.home.name} v ${sheet.away.name} · ${data.competition.name}` : 'Match' };
}

export default async function MatchFullPage({ params }: Props) {
  const data = await loadCompetitionPage(params.slug);
  const sheet = matchSheetData(data, params.matchId);
  if (!sheet) notFound();
  return (
    <div className="mx-auto max-w-md">
      <Link href={`/competitions/${params.slug}?tab=matches`} className="mb-4 inline-flex h-10 items-center gap-1 text-sm text-fg-2 hover:text-fg">
        <ChevronLeft size={16} strokeWidth={1.5} aria-hidden /> {data.competition.name}
      </Link>
      <h1 className="mb-4 text-center text-lg font-semibold">{sheet.home.name} v {sheet.away.name}</h1>
      <MatchPage data={sheet} />
    </div>
  );
}
