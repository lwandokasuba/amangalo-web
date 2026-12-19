import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Pill } from '@/components/ui/status';
import { cn } from '@/lib/cn';
import { outcome, type MyMatch } from '@/lib/myMatches';
import { LIST, ROW } from '@/components/ui/list';

const when = (at: number | null) => (at ? new Date(at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Time to be set');

function Status({ m }: { m: MyMatch }) {
  if (m.needsMe) return <Pill tone="accent" dot>Confirm score</Pill>;
  if (m.status === 'live') return <Pill tone="live" dot>Live</Pill>;
  if (m.status === 'reported') return <Pill tone="warning">{m.reportedByMe ? 'Waiting on them' : 'Reported'}</Pill>;
  if (m.canReport && m.scheduledAt != null && m.scheduledAt <= Date.now()) return <Pill tone="accent">Add score</Pill>;
  if (m.status === 'disputed') return <Pill tone="warning">Disputed</Pill>;
  const o = outcome(m);
  if (m.status === 'confirmed' && o) return <Pill tone={o === 'won' ? 'success' : 'neutral'}>{o === 'won' ? 'Won' : o === 'lost' ? 'Lost' : 'Drew'}</Pill>;
  return null;
}

/** "You vs them" rows; your side is in bold. */
export function MatchRows({ items }: { items: MyMatch[] }) {
  return (
    <ul className={LIST}>
      {items.map((m) => (
        <li key={`${m.competitionId}-${m.matchId}`}>
          <Link href={`/competitions/${m.slug}/matches/${m.matchId}`} data-row className={cn(ROW, 'py-2')}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                <span className={m.side === 'home' ? 'font-semibold' : undefined}>{m.homeName}</span>
                <span className="px-1.5 text-fg-3 tnum">{m.homeScore != null && m.awayScore != null ? `${m.homeScore}–${m.awayScore}` : 'vs'}</span>
                <span className={m.side === 'away' ? 'font-semibold' : undefined}>{m.awayName}</span>
              </span>
              <span className="block truncate text-xs text-fg-3">{m.competitionName} · {m.label} · {when(m.scheduledAt)}{m.venue ? ` · ${m.venue}` : ''}</span>
            </span>
            <Status m={m} />
            <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
