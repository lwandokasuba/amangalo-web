import Link from 'next/link';
import { Check } from 'lucide-react';
import type { Match } from '@/lib/models';
import { describeSource, roundLabel } from '@/lib/formats';
import { cn } from '@/lib/cn';
import type { ParticipantMap } from '@/server/pages';
import { matchHref } from './FixtureList';
import { LiveSideValue } from './live';

function Side({ pid, score, won, lost, people, placeholder, live, matchId, side }: {
  pid: string | null;
  score: number | null;
  won: boolean;
  lost: boolean;
  people: ParticipantMap;
  placeholder: string;
  live: boolean;
  matchId: string;
  side: 'home' | 'away';
}) {
  const p = pid ? people[pid] : null;
  return (
    <div data-pid={pid ?? undefined} className="flex h-11 items-center gap-2 px-2 lg:h-8">
      <span className="w-4 shrink-0 text-right text-2xs text-fg-3 tnum">{p?.seed ?? ''}</span>
      <span className={cn('min-w-0 flex-1 truncate', !p && 'text-fg-3', won && 'font-medium text-fg', lost && 'text-fg-3')} data-pid-name={pid ?? undefined}>
        {p?.name ?? placeholder}
      </span>
      {won ? <Check size={14} strokeWidth={2} className="shrink-0 text-success" aria-label="won" /> : null}
      <span className={cn('w-6 shrink-0 text-right tnum', won ? 'font-semibold text-fg' : 'text-fg-2')}>
        {live ? <LiveSideValue matchId={matchId} side={side} fallback={score} /> : score ?? ''}
      </span>
    </div>
  );
}


export function MatchBox({ m, slug, people, all, champion }: { m: Match; slug: string; people: ParticipantMap; all: Match[]; champion: string | null }) {
  const final = m.status === 'confirmed' || m.status === 'bye';
  const isChampionBox = Boolean(champion) && final && m.winnerId === champion && !m.nextMatchId && m.bracket !== 'third_place';
  const live = m.status === 'live';
  return (
    <Link
      href={matchHref(slug, m.id)}
      scroll={false}
      data-row
      data-edit-href={matchHref(slug, m.id)}
      aria-label={`${m.label}: ${m.homeId ? people[m.homeId]?.name : describeSource(m.homeFrom, all)} versus ${m.awayId ? people[m.awayId]?.name : describeSource(m.awayFrom, all)}`}
      className={cn(
        'block w-full overflow-hidden rounded border border-border bg-bg text-base outline-none transition-colors hover:border-border-strong focus-visible:border-accent lg:text-sm',
        isChampionBox && 'border-accent shadow-glow',
        m.status === 'bye' && 'opacity-60',
        (m.status === 'reported' || m.status === 'disputed') && 'border-dashed',
      )}
    >
      <div className="flex h-5 items-center justify-between bg-surface px-2 text-2xs text-fg-3">
        <span>{m.label}</span>
        {live ? <span className="font-medium uppercase text-live">Live</span> : m.status === 'reported' ? <span>Reported</span> : m.status === 'disputed' ? <span className="text-warning">Disputed</span> : m.status === 'bye' ? <span>Bye</span> : null}
      </div>
      <Side pid={m.homeId} score={m.homeScore} won={final && m.winnerId === m.homeId && m.status !== 'bye'} lost={final && m.winnerId !== m.homeId && m.status !== 'bye'} people={people} placeholder={m.homeDead ? 'Bye' : describeSource(m.homeFrom, all)} live={live} matchId={m.id} side="home" />
      <div className="h-px bg-border" />
      <Side pid={m.awayId} score={m.awayScore} won={final && m.winnerId === m.awayId && m.status !== 'bye'} lost={final && m.winnerId !== m.awayId && m.status !== 'bye'} people={people} placeholder={m.awayDead ? 'Bye' : describeSource(m.awayFrom, all)} live={live} matchId={m.id} side="away" />
    </Link>
  );
}

interface Column { key: string; title: string; matches: Match[] }

/**
 * Rounds as columns. On phones each round is a full-width snap page (swipe
 * between rounds); on desktop it's a classic tree with 1px connectors.
 */
function Columns({ columns, slug, people, all, champion, connectors }: {
  columns: Column[];
  slug: string;
  people: ParticipantMap;
  all: Match[];
  champion: string | null;
  connectors: boolean;
}) {
  return (
    <div>
      <nav aria-label="Rounds" className="scrollbar-none -mx-4 mb-2 flex gap-1 overflow-x-auto px-4 lg:hidden">
        {columns.map((c) => (
          <a key={c.key} href={`#round-${c.key}`} className="inline-flex h-9 shrink-0 items-center rounded-full border border-border-strong px-3 text-sm text-fg-2">
            {c.title}
          </a>
        ))}
      </nav>
      <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 lg:mx-0 lg:snap-none lg:gap-6 lg:px-0 lg:pb-2">
        {columns.map((col, ci) => {
          const pairs: Match[][] = [];
          const pairable = connectors && ci < columns.length - 1 && columns[ci + 1].matches.length * 2 === col.matches.length;
          if (pairable) for (let i = 0; i < col.matches.length; i += 2) pairs.push(col.matches.slice(i, i + 2));
          else col.matches.forEach((m) => pairs.push([m]));
          return (
            <section
              key={col.key}
              id={`round-${col.key}`}
              aria-label={col.title}
              className="w-[88%] shrink-0 snap-start scroll-mt-16 pr-3 lg:w-48 lg:pr-0"
            >
              <h3 className="mb-2 text-2xs font-medium uppercase text-fg-3">{col.title}</h3>
              <ol className="flex flex-col gap-2 lg:h-[calc(100%-24px)] lg:justify-around lg:gap-0">
                {pairs.map((pair) => (
                  <li key={pair[0].id} className={cn('relative flex flex-col gap-2 lg:flex-1 lg:justify-around lg:gap-3 lg:py-1.5')}>
                    {pair.map((m) => (
                      <div key={m.id} className={cn('relative', connectors && ci > 0 && 'lg:before:absolute lg:before:-left-3 lg:before:top-1/2 lg:before:h-px lg:before:w-3 lg:before:bg-border-strong')}>
                        <MatchBox m={m} slug={slug} people={people} all={all} champion={champion} />
                      </div>
                    ))}
                    {pairable && pair.length === 2 ? (
                      <span aria-hidden className="absolute -right-3 bottom-1/4 top-1/4 hidden w-3 rounded-r-sm border-y border-r border-border-strong lg:block" />
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function roundsOf(matches: Match[], bracket: Match['bracket']) {
  const map = new Map<number, Match[]>();
  for (const m of matches.filter((x) => x.bracket === bracket)) map.set(m.round, [...(map.get(m.round) ?? []), m]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([round, list]) => ({ round, list: list.sort((a, b) => a.position - b.position) }));
}

export function SingleElimBracket({ matches, slug, people, champion }: { matches: Match[]; slug: string; people: ParticipantMap; champion: string | null }) {
  const rounds = roundsOf(matches, 'winners');
  const columns: Column[] = rounds.map(({ round, list }) => ({ key: `w${round}`, title: roundLabel(round, rounds.length), matches: list }));
  const third = matches.find((m) => m.bracket === 'third_place');
  return (
    <div className="space-y-6">
      <Columns columns={columns} slug={slug} people={people} all={matches} champion={champion} connectors />
      {third ? (
        <section aria-label="Third place" className="max-w-xs">
          <h3 className="mb-2 text-2xs font-medium uppercase text-fg-3">Third place</h3>
          <MatchBox m={third} slug={slug} people={people} all={matches} champion={null} />
        </section>
      ) : null}
    </div>
  );
}

export function DoubleElimBracket({ matches, slug, people, champion, view }: {
  matches: Match[];
  slug: string;
  people: ParticipantMap;
  champion: string | null;
  view: 'winners' | 'losers' | 'finals';
}) {
  if (view === 'finals') {
    const finals = matches.filter((m) => m.bracket === 'grand_final' && m.status !== 'void');
    const reset = matches.find((m) => m.resetOf);
    return (
      <div className="max-w-xs space-y-3">
        {finals.map((m) => (
          <div key={m.id}>
            <MatchBox m={m} slug={slug} people={people} all={matches} champion={champion} />
          </div>
        ))}
        {reset && reset.status === 'pending' ? (
          <p className="rounded border border-dashed border-border-strong p-3 text-sm text-fg-3">
            Grand final (reset) is played only if the losers-bracket finalist wins the first grand final.
          </p>
        ) : null}
      </div>
    );
  }
  const bracket = view === 'winners' ? 'winners' : 'losers';
  const rounds = roundsOf(matches, bracket);
  const columns: Column[] = rounds.map(({ round, list }) => ({
    key: `${bracket[0]}${round}`,
    title: bracket === 'winners' ? roundLabel(round, rounds.length) : round === rounds.length ? 'Losers final' : `Round ${round}`,
    matches: list,
  }));
  return <Columns columns={columns} slug={slug} people={people} all={matches} champion={champion} connectors={bracket === 'winners'} />;
}
