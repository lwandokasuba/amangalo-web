import type { Metadata } from 'next';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import { DoubleElimBracket, SingleElimBracket } from '@/components/competition/Bracket';
import { FixtureList } from '@/components/competition/FixtureList';
import { FollowButton } from '@/components/competition/FollowButton';
import { LeaderboardView, RecentScores } from '@/components/competition/LeaderboardView';
import { Ticker, WatchingCount } from '@/components/competition/live';
import { GapCaption } from '@/components/competition/me';
import { NextMatchCard } from '@/components/competition/NextMatchCard';
import { JoinLink, ManageLink, OrganizerPrompts } from '@/components/competition/OrganizerBar';
import { ScoreButton } from '@/components/competition/ScoreButtonLazy';
import { ShareButton } from '@/components/competition/ShareSheet';
import { StandingsTable } from '@/components/competition/StandingsTable';
import { SegmentedLinks, TabLinks } from '@/components/ui/segmented';
import { FormatIcon } from '@/components/ui/icons';
import { EmptyState, SectionTitle } from '@/components/ui/notice';
import { CompetitionStatusPill } from '@/components/ui/status';
import { JsonLd } from '@/components/seo/JsonLd';
import { bracketChampion, describeSource, upcoming } from '@/lib/formats';
import { FORMAT_LABEL } from '@/lib/models';
import { competitionJsonLd } from '@/lib/seo';
import { OG_BASE } from '@/lib/site';
import { loadCompetitionPage, participantMap } from '@/server/pages';
import { organizerInfo, shareInfo } from '@/server/view';
import { matchHref } from '@/components/competition/FixtureList';
import { FirstVisit } from '@/components/competition/FirstVisit';

type Props = {
  params: { slug: string };
  searchParams: { tab?: string; full?: string; b?: string; p?: string; src?: string };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competition: c } = await loadCompetitionPage(params.slug);
  const description = c.summary?.championName
    ? `🏆 ${c.summary.championName} won ${c.name}. See the final ${c.format === 'round_robin' ? 'table' : 'results'}.`
    : `${FORMAT_LABEL[c.format]} · ${c.participantCount} ${c.participantCount === 1 ? 'player' : 'players'}. Live table, fixtures and results on Amangalo.`;
  return {
    title: c.name,
    description,
    robots: c.visibility === 'unlisted' ? { index: false } : undefined,
    openGraph: { ...OG_BASE, title: c.name, description },
    twitter: { card: 'summary_large_image', title: c.name, description },
  };
}

export default async function CompetitionPage({ params, searchParams }: Props) {
  const data = await loadCompetitionPage(params.slug);
  const { competition: c, matches, scores } = data;
  const people = participantMap(data);
  const peopleUsers = Object.fromEntries(Object.entries(people).map(([id, p]) => [id, { userId: p.userId }]));
  const base = `/competitions/${c.slug}`;

  const mainKey = c.format === 'round_robin' ? 'table' : c.format === 'leaderboard' ? 'leaderboard' : 'bracket';
  const mainLabel = c.format === 'round_robin' ? 'Table' : c.format === 'leaderboard' ? 'Leaderboard' : 'Bracket';
  const tab = ['matches', 'players', 'info'].includes(searchParams.tab ?? '') ? searchParams.tab! : mainKey;
  const tabs = [
    { href: base, label: mainLabel, active: tab === mainKey },
    ...(c.format !== 'leaderboard' ? [{ href: `${base}?tab=matches`, label: 'Matches', active: tab === 'matches', count: c.liveCount || undefined }] : []),
    { href: `${base}?tab=players`, label: 'Players', active: tab === 'players' },
    { href: `${base}?tab=info`, label: 'Info', active: tab === 'info' },
  ];

  const champion = c.format === 'single_elim' || c.format === 'double_elim' ? bracketChampion(matches) : c.summary?.championId ?? null;
  const liveNow = matches.filter((m) => m.status === 'live');
  const next = upcoming(matches).filter((m) => m.status !== 'live').slice(0, 5);
  const canJoin = c.registration !== 'closed' && (c.status === 'draft' || (c.format === 'leaderboard' && c.status === 'active'));
  const org = organizerInfo(data);
  const share = shareInfo(data);
  const nameOf = (id: string | null) => (id ? people[id]?.name ?? '—' : '—');
  const nextCards = upcoming(matches).slice(0, 40).map((m) => ({
    id: m.id,
    label: m.label,
    homeId: m.homeId,
    awayId: m.awayId,
    home: m.homeId ? nameOf(m.homeId) : describeSource(m.homeFrom, matches),
    away: m.awayId ? nameOf(m.awayId) : describeSource(m.awayFrom, matches),
    status: m.status,
    scheduledAt: m.scheduledAt,
    href: matchHref(c.slug, m.id),
  }));

  return (
    <div data-rendered-at={c.updatedAt}>
      <JsonLd data={competitionJsonLd(c, matches)} />
      <header className="mb-4 space-y-3">
        <div className="flex items-center gap-2 text-xs text-fg-3">
          <Link href="/competitions" className="hover:text-fg">Competitions</Link>
          <span aria-hidden>/</span>
          <span className="inline-flex items-center gap-1"><FormatIcon format={c.format} size={14} /> {FORMAT_LABEL[c.format]}</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold tracking-tight lg:text-2xl">{c.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-fg-2">
              <CompetitionStatusPill status={c.status} live={c.liveCount} />
              <span>{c.participantCount} {c.participantCount === 1 ? 'player' : 'players'}</span>
              <span aria-hidden>·</span>
              <span>by {c.ownerName}</span>
              {c.venueSlug && c.venueName ? <><span aria-hidden>·</span><Link href={`/venues/${c.venueSlug}`} className="underline-offset-4 hover:underline">{c.venueName}</Link></> : null}
              <WatchingCount />
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canJoin ? <JoinLink joinCode={c.joinCode} /> : null}
            <FollowButton id={c.id} slug={c.slug} name={c.name} />
            <ShareButton info={share} />
            <ManageLink c={org} />
          </div>
        </div>
      </header>

      <FirstVisit gold={!canJoin} id={c.id} slug={c.slug} name={c.name} fromLink={!!searchParams.src} playersHref={c.participantCount ? `${base}?tab=players` : null} />

      {c.status === 'completed' && c.summary?.championName ? (
        <div className="mb-4 flex items-center gap-3 rounded-md border border-accent p-4">
          <Trophy size={20} strokeWidth={1.5} className="text-accent" aria-hidden />
          <div>
            <p className="text-xs font-medium text-fg-3">Champion</p>
            <p className="text-lg font-semibold">{c.summary.championName}</p>
          </div>
        </div>
      ) : null}

      <div className="mb-4 space-y-2">
        <OrganizerPrompts c={org} />
        <NextMatchCard competitionId={c.id} participants={peopleUsers} matches={nextCards} />
      </div>

      <TabLinks items={tabs} label="Competition sections" />

      <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-8">
        <div className="min-w-0">
          {tab === 'table' ? (
            c.status === 'draft' ? (
              <EmptyState title="The table fills in after the first match.">
                {c.participantCount} players so far. Fixtures are generated when the organizer starts the league.
              </EmptyState>
            ) : (
              <>
                <StandingsTable
                  rows={c.standings}
                  full={searchParams.full === '1'}
                  fullHref={`${base}?full=1`}
                  compactHref={base}
                  matchesHref={(pid) => `${base}?tab=matches&p=${pid}`}
                />
                <GapCaption competitionId={c.id} participants={peopleUsers} rows={c.standings.map((r) => ({ participantId: r.participantId, rank: r.rank, value: r.points }))} />
              </>
            )
          ) : null}

          {tab === 'bracket' ? (
            c.status === 'draft' ? (
              <EmptyState title="The bracket appears when the competition starts.">
                {c.participantCount} players so far. Seeds 1 and 2 can only meet in the final.
              </EmptyState>
            ) : c.format === 'single_elim' ? (
              <SingleElimBracket matches={matches} slug={c.slug} people={people} champion={champion} />
            ) : (
              <div className="space-y-3">
                <SegmentedLinks
                  label="Bracket"
                  items={[
                    { href: base, label: 'Winners', active: !searchParams.b || searchParams.b === 'winners' },
                    { href: `${base}?b=losers`, label: 'Losers', active: searchParams.b === 'losers' },
                    { href: `${base}?b=finals`, label: 'Finals', active: searchParams.b === 'finals' },
                  ]}
                />
                <DoubleElimBracket
                  matches={matches}
                  slug={c.slug}
                  people={people}
                  champion={champion}
                  view={searchParams.b === 'losers' ? 'losers' : searchParams.b === 'finals' ? 'finals' : 'winners'}
                />
              </div>
            )
          ) : null}

          {tab === 'leaderboard' ? (
            <>
              <div className="mb-3 flex items-center justify-between gap-2">
                <Ticker />
                {c.status === 'active' ? (
                  <ScoreButton
                    competitionId={c.id}
                    ownerId={c.ownerId}
                    adminIds={c.adminIds ?? []}
                    selfSubmit={c.settings.reporting === 'players'}
                    label={c.settings.scoreLabel}
                    participants={Object.entries(people).map(([id, p]) => ({ id, name: p.name, userId: p.userId }))}
                  />
                ) : null}
              </div>
              {c.status === 'draft' ? (
                <EmptyState title="Scores open when the leaderboard starts." />
              ) : (
                <>
                  <LeaderboardView rows={c.leaderboard} label={c.settings.scoreLabel} aggregate={c.settings.aggregate} />
                  <GapCaption competitionId={c.id} participants={peopleUsers} unit={c.settings.scoreLabel.toLowerCase()} rows={c.leaderboard.map((r) => ({ participantId: r.participantId, rank: r.rank, value: r.value }))} />
                  <RecentScores scores={scores} names={Object.fromEntries(Object.entries(people).map(([id, p]) => [id, p.name]))} />
                </>
              )}
            </>
          ) : null}

          {tab === 'matches' ? (
            <>
              {searchParams.p && people[searchParams.p] ? (
                <p className="mb-3 text-sm text-fg-2">
                  Matches for <span className="font-medium text-fg">{people[searchParams.p].name}</span> ·{' '}
                  <Link href={`${base}?tab=matches`} className="underline underline-offset-4">Show all</Link>
                </p>
              ) : null}
              {matches.length ? (
                <FixtureList
                  matches={matches}
                  slug={c.slug}
                  people={people}
                  filter={searchParams.p ? (m) => m.homeId === searchParams.p || m.awayId === searchParams.p : undefined}
                />
              ) : (
                <EmptyState title="No fixtures yet.">They’re generated when the organizer starts the competition.</EmptyState>
              )}
            </>
          ) : null}

          {tab === 'players' ? (
            <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
              {data.participants.filter((p) => !p.pending).sort((a, b) => a.seed - b.seed).map((p) => (
                <li key={p.id} data-pid={p.id} className="flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 lg:min-h-9 lg:px-3">
                  <span className="w-6 text-right text-xs text-fg-3 tnum">{p.seed}</span>
                  <Link href={`${base}?tab=matches&p=${p.id}`} className="min-w-0 flex-1 truncate hover:underline" data-pid-name={p.id}>{p.name}</Link>
                  {p.userId ? <span className="text-xs text-fg-3">Joined</span> : <span className="text-xs text-fg-3">Guest</span>}
                </li>
              ))}
            </ul>
          ) : null}

          {tab === 'info' ? (
            <dl className="-mx-4 divide-y divide-border border-y border-border text-sm lg:mx-0 lg:rounded-md lg:border">
              {[
                ['Format', FORMAT_LABEL[c.format]],
                ...(c.description ? [['About', c.description]] : []),
                ...(c.format === 'round_robin' ? [
                  ['Points', `Win ${c.settings.points.win} · Draw ${c.settings.points.draw} · Loss ${c.settings.points.loss}`],
                  ['Tiebreakers', c.settings.tiebreakers.map((t) => ({ points: 'Points', gd: 'Goal difference', gf: 'Goals scored', wins: 'Wins', h2h: 'Head-to-head' }[t])).join(' → ')],
                  ['Legs', c.settings.legs === 2 ? 'Home and away' : 'Single round'],
                ] : []),
                ...(c.format === 'leaderboard' ? [['Ranking', `${c.settings.aggregate === 'total' ? 'Total' : 'Best'} ${c.settings.scoreLabel.toLowerCase()}, ${c.settings.sort === 'highest' ? 'highest' : 'lowest'} wins`]] : []),
                ['Results entered by', c.settings.reporting === 'players' ? 'Players, confirmed by their opponent (auto after 24h)' : 'Organizers'],
                ...(c.settings.entryFee ? [['Entry fee', `K${c.settings.entryFee.amount}${c.settings.entryFee.payTo ? ` · pay ${c.settings.entryFee.payTo}` : ''}`]] : []),
                ['Code', c.joinCode],
                ['Organizer', c.ownerName],
              ].map(([k, v]) => (
                <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-4 py-3 lg:px-3">
                  <dt className="text-fg-3">{k}</dt>
                  <dd className="text-fg">{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        <aside className="mt-8 hidden space-y-6 lg:mt-0 lg:block" aria-label="At a glance">
          {liveNow.length ? (
            <section>
              <SectionTitle>Live now</SectionTitle>
              <ul className="space-y-1">
                {liveNow.map((m) => (
                  <li key={m.id}>
                    <Link href={matchHref(c.slug, m.id)} scroll={false} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-hover">
                      <span className="h-2 w-2 shrink-0 animate-pulse-dot rounded-full bg-live" aria-hidden />
                      <span className="truncate">{nameOf(m.homeId)} v {nameOf(m.awayId)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {next.length ? (
            <section>
              <SectionTitle>Up next</SectionTitle>
              <ul className="space-y-1">
                {next.map((m) => (
                  <li key={m.id}>
                    <Link href={matchHref(c.slug, m.id)} scroll={false} className="block rounded px-2 py-1.5 text-sm hover:bg-hover">
                      <span className="block truncate">{m.homeId ? nameOf(m.homeId) : describeSource(m.homeFrom, matches)} v {m.awayId ? nameOf(m.awayId) : describeSource(m.awayFrom, matches)}</span>
                      <span className="text-xs text-fg-3">{m.label}{m.venue ? ` · ${m.venue}` : ''}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="rounded-md border border-border p-3">
            <SectionTitle>{canJoin ? 'Join code' : 'Code'}</SectionTitle>
            <p className="font-mono text-xl font-semibold tracking-[0.2em]">{c.joinCode}</p>
            <p className="mt-1 text-xs text-fg-3">Share the link or this code in your group.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
