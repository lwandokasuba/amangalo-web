import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { FixtureList } from '@/components/competition/FixtureList';
import { ManageClient } from '@/components/manage/ManageClient';
import { upcoming } from '@/lib/formats';
import { loadCompetitionPage, participantMap } from '@/server/pages';
import { shareInfo } from '@/server/view';

export const metadata: Metadata = { title: 'Manage', robots: { index: false } };

export default async function ManagePage({ params, searchParams }: { params: { slug: string }; searchParams: { share?: string } }) {
  const data = await loadCompetitionPage(params.slug);
  const { competition: c, matches } = data;
  const people = participantMap(data);
  const disputed = matches.filter((m) => m.status === 'disputed');
  const reported = matches.filter((m) => m.status === 'reported');
  const live = matches.filter((m) => m.status === 'live');
  const nextUp = upcoming(matches).filter((m) => m.status === 'scheduled').slice(0, 8);
  const attentionIds = new Set([...disputed, ...reported, ...live, ...nextUp].map((m) => m.id));
  const order = new Map([...disputed, ...reported, ...live, ...nextUp].map((m, i) => [m.id, i]));

  const attention = attentionIds.size ? (
    <FixtureList
      matches={[...matches].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9))}
      slug={c.slug}
      people={people}
      filter={(m) => attentionIds.has(m.id)}
    />
  ) : null;

  return (
    <div>
      <Link href={`/competitions/${c.slug}`} className="mb-2 inline-flex h-10 items-center gap-1 text-sm text-fg-2 hover:text-fg">
        <ChevronLeft size={16} strokeWidth={1.5} aria-hidden /> {c.name}
      </Link>
      <ManageClient
        competition={{
          id: c.id,
          slug: c.slug,
          name: c.name,
          description: c.description,
          format: c.format,
          status: c.status,
          visibility: c.visibility,
          registration: c.registration,
          ownerId: c.ownerId,
          adminIds: c.adminIds ?? [],
          settings: c.settings,
          joinCode: c.joinCode,
          venueId: c.venueId ?? null,
          venueName: c.venueName ?? null,
        }}
        participants={data.participants.sort((a, b) => a.seed - b.seed)}
        counts={{ disputed: disputed.length, reported: reported.length, live: live.length, total: matches.length, done: matches.filter((m) => m.status === 'confirmed').length }}
        share={shareInfo(data)}
        openShare={searchParams.share === '1'}
        attention={attention}
      />
    </div>
  );
}
