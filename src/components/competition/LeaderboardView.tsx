import type { LeaderRow, ScoreEntry } from '@/lib/models';
import { cn } from '@/lib/cn';
import { LocalTime } from './LocalTime';

const RANK_TINT: Record<number, string> = {
  1: 'text-accent-text font-semibold',
  2: 'text-[#9ca3af] font-semibold',
  3: 'text-[#c08457] font-semibold',
};

export function LeaderboardView({ rows, label, aggregate }: { rows: LeaderRow[]; label: string; aggregate: 'best' | 'total' }) {
  return (
    <div>
      <h2 className="mb-2 text-2xs font-medium uppercase text-fg-3">
        Leaderboard · {aggregate === 'total' ? `Total ${label.toLowerCase()}` : `Best ${label.toLowerCase()}`}
      </h2>
      <ol className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
        {rows.map((r) => (
          <li key={r.participantId} data-pid={r.participantId} data-row tabIndex={-1} className="flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 lg:min-h-9 lg:px-3">
            <span className={cn('w-6 shrink-0 text-right tnum', (r.rank && RANK_TINT[r.rank]) || 'text-fg-3')}>{r.rank ?? '–'}</span>
            <span className="min-w-0 flex-1 truncate font-medium" data-pid-name={r.participantId}>{r.name}</span>
            <span className="text-xs text-fg-3 tnum">{r.attempts ? `${r.attempts} ${r.attempts === 1 ? 'entry' : 'entries'}` : 'No entries'}</span>
            <span className="w-16 shrink-0 text-right font-semibold tnum">{r.value ?? ''}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function RecentScores({ scores, names }: { scores: ScoreEntry[]; names: Record<string, string> }) {
  if (!scores.length) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-2xs font-medium uppercase text-fg-3">Recent entries</h2>
      <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
        {scores.slice(0, 15).map((s) => (
          <li key={s.id} className="flex min-h-11 items-center gap-3 border-b border-border px-4 text-sm last:border-0 lg:min-h-9 lg:px-3">
            <span className="min-w-0 flex-1 truncate">{names[s.participantId] ?? '—'}{s.note ? <span className="text-fg-3"> · {s.note}</span> : null}</span>
            <LocalTime ms={s.createdAt} mode="relative" className="text-xs text-fg-3" />
            <span className="w-14 text-right font-medium tnum">{s.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
