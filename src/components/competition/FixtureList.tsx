import Link from 'next/link';
import type { Match } from '@/lib/models';
import { describeSource } from '@/lib/formats';
import { MatchStatusDot } from '@/components/ui/status';
import { cn } from '@/lib/cn';
import type { ParticipantMap } from '@/server/pages';
import { LiveScoreText } from './live';
import { LocalTime } from './LocalTime';

function groupLabel(m: Match): string {
  if (m.bracket === 'losers') return `Losers bracket · Round ${m.round}`;
  if (m.bracket === 'grand_final') return 'Grand final';
  if (m.bracket === 'third_place') return 'Third place';
  if (m.bracket === 'winners') return m.label.replace(/^W /, '').replace(/ \d+$/, '');
  return m.label;
}

export function matchHref(slug: string, id: string) {
  return `/competitions/${slug}/matches/${id}`;
}

export function MatchRow({ m, slug, people, all }: { m: Match; slug: string; people: ParticipantMap; all: Match[] }) {
  const home = m.homeId ? people[m.homeId]?.name ?? '—' : describeSource(m.homeFrom, all);
  const away = m.awayId ? people[m.awayId]?.name ?? '—' : describeSource(m.awayFrom, all);
  const hasScore = m.homeScore != null && m.awayScore != null;
  const final = m.status === 'confirmed';
  const homeWon = final && m.winnerId === m.homeId;
  const awayWon = final && m.winnerId === m.awayId;
  const href = matchHref(slug, m.id);
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        data-row
        data-edit-href={href}
        className="grid min-h-12 grid-cols-[16px_1fr_auto_1fr] items-center gap-2 border-b border-border px-2 text-base outline-none hover:bg-hover focus-visible:bg-hover lg:min-h-9 lg:text-sm"
      >
        <MatchStatusDot status={m.status} />
        <span className={cn('truncate text-right', m.homeId && !awayWon ? 'text-fg' : 'text-fg-3', homeWon && 'font-medium')} data-pid-name={m.homeId ?? undefined}>{home}</span>
        <span className="min-w-[52px] text-center font-semibold">
          {m.status === 'live' ? (
            <LiveScoreText matchId={m.id} home={m.homeScore} away={m.awayScore} className="text-live" />
          ) : hasScore && m.status !== 'bye' ? (
            <span className={cn('tnum', m.status !== 'confirmed' && 'text-fg-3')}>{m.homeScore}–{m.awayScore}</span>
          ) : m.status === 'bye' ? (
            <span className="text-2xs uppercase text-fg-3">Bye</span>
          ) : m.scheduledAt ? (
            <LocalTime ms={m.scheduledAt} mode="time" className="text-xs font-normal text-fg-3" />
          ) : (
            <span className="text-fg-3">v</span>
          )}
        </span>
        <span className={cn('truncate', m.awayId && !homeWon ? 'text-fg' : 'text-fg-3', awayWon && 'font-medium')} data-pid-name={m.awayId ?? undefined}>
          {away}
          {m.venue ? <span className="ml-2 hidden text-xs text-fg-3 sm:inline">· {m.venue}</span> : null}
        </span>
      </Link>
    </li>
  );
}

/** Matches grouped by round (Linear-style grouped list with sticky headers). */
export function FixtureList({ matches, slug, people, filter }: {
  matches: Match[];
  slug: string;
  people: ParticipantMap;
  filter?: (m: Match) => boolean;
}) {
  const visible = matches.filter((m) => m.status !== 'void' && (!filter || filter(m)));
  const groups = new Map<string, Match[]>();
  for (const m of visible) {
    const key = groupLabel(m);
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  if (!visible.length) return <p className="py-6 text-sm text-fg-3">No matches here.</p>;
  return (
    <div className="-mx-4 lg:mx-0 lg:rounded-md lg:border lg:border-border">
      {[...groups.entries()].map(([label, list]) => {
        const done = list.filter((m) => m.status === 'confirmed' || m.status === 'bye').length;
        return (
          <section key={label} aria-label={label}>
            <h3 className="sticky top-12 z-10 flex h-8 items-center justify-between border-b border-border bg-surface px-4 text-2xs font-medium uppercase text-fg-3 lg:top-0 lg:px-2">
              <span>{label}</span>
              <span className="tnum">{done}/{list.length}</span>
            </h3>
            <ul>{list.map((m) => <MatchRow key={m.id} m={m} slug={slug} people={people} all={matches} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}
