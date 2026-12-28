import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ShareButton } from '@/components/competition/ShareSheet';
import { loadCompetitionPage } from '@/server/pages';
import { shareInfo } from '@/server/view';

export const metadata: Metadata = { title: 'Share', robots: { index: false } };

/** Shareable route that opens the share sheet straight away. */
export default async function SharePage({ params }: { params: { slug: string } }) {
  const data = await loadCompetitionPage(params.slug);
  const info = shareInfo(data);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Link href={`/competitions/${params.slug}`} className="inline-flex h-10 items-center gap-1 text-sm text-fg-2 hover:text-fg">
        <ChevronLeft size={16} strokeWidth={1.5} aria-hidden /> {data.competition.name}
      </Link>
      <h1 className="font-display text-xl font-bold tracking-tight">Share {data.competition.name}</h1>
      <p className="text-sm text-fg-2">Post the link in your WhatsApp group. Everyone can follow the table and results without signing up.</p>
      <ShareButton info={info} open={undefined} />
      <pre className="whitespace-pre-wrap rounded-md border border-border bg-surface p-3 font-mono text-xs text-fg-2">{info.textTable || 'Results appear here once matches are played.'}</pre>
    </div>
  );
}
