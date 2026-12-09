import Link from 'next/link';
import type { StandingRow } from '@/lib/models';
import { cn } from '@/lib/cn';

function FormDots({ form }: { form: StandingRow['form'] }) {
  const label = form.length ? `Last ${form.length}: ${form.map((f) => ({ W: 'won', D: 'drew', L: 'lost' }[f])).join(', ')}` : 'No games yet';
  return (
    <span className="inline-flex items-center gap-1" aria-label={label} role="img">
      {form.map((f, i) => (
        <span
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          aria-hidden
          className={cn('h-1.5 w-1.5 rounded-full', f === 'W' && 'bg-success', f === 'D' && 'bg-fg-3', f === 'L' && 'bg-live')}
        />
      ))}
    </span>
  );
}

const fmtPts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.5', '½').replace(/\.0$/, ''));

/** Linear-style list table: hairlines, no zebra, sticky position + name on phones. */
export function StandingsTable({ rows, full, fullHref, compactHref, matchesHref }: {
  rows: StandingRow[];
  full: boolean;
  fullHref: string;
  compactHref: string;
  matchesHref: (pid: string) => string;
}) {
  const th = 'h-8 bg-surface px-2 text-2xs font-medium uppercase text-fg-3';
  const num = 'text-right';
  const td = 'h-12 px-2 lg:h-9';
  const numTd = cn(td, 'text-right text-fg-2');
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-2xs font-medium uppercase text-fg-3">Table (log)</h2>
        <Link href={full ? compactHref : fullHref} scroll={false} className="text-xs text-fg-2 underline-offset-4 hover:text-fg hover:underline">
          {full ? 'Compact table' : 'Full table'}
        </Link>
      </div>
      <div className="-mx-4 overflow-x-auto border-y border-border lg:mx-0 lg:rounded-md lg:border">
        <table className="w-full min-w-full border-collapse text-base lg:text-sm">
          <caption className="sr-only">League table</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={cn(th, 'sticky left-0 z-10 w-10 text-left')}>#</th>
              <th scope="col" className={cn(th, 'sticky left-10 z-10 text-left')}>Name</th>
              <th scope="col" className={cn(th, num)}><abbr title="Played">P</abbr></th>
              {full ? (
                <>
                  <th scope="col" className={cn(th, num)}><abbr title="Won">W</abbr></th>
                  <th scope="col" className={cn(th, num)}><abbr title="Drawn">D</abbr></th>
                  <th scope="col" className={cn(th, num)}><abbr title="Lost">L</abbr></th>
                  <th scope="col" className={cn(th, num)}><abbr title="Goals for">GF</abbr></th>
                  <th scope="col" className={cn(th, num)}><abbr title="Goals against">GA</abbr></th>
                </>
              ) : null}
              <th scope="col" className={cn(th, num)}><abbr title="Goal difference">GD</abbr></th>
              <th scope="col" className={cn(th, num)}><abbr title="Points">Pts</abbr></th>
              <th scope="col" className={cn(th, 'pr-4 text-left lg:pr-3')}>Form</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.participantId} data-pid={r.participantId} className="border-b border-border last:border-0 hover:bg-hover">
                <td className={cn(td, 'sticky left-0 z-10 bg-bg text-left text-fg-3', r.rank === 1 && r.played > 0 && 'shadow-[inset_2px_0_var(--accent)]')}>{r.rank}</td>
                <th scope="row" className="sticky left-10 z-10 h-12 max-w-[42vw] bg-bg px-2 text-left font-medium lg:h-9 lg:max-w-none">
                  <Link href={matchesHref(r.participantId)} className="block truncate hover:underline" data-pid-name={r.participantId}>{r.name}</Link>
                </th>
                <td className={numTd}>{r.played}</td>
                {full ? (
                  <>
                    <td className={numTd}>{r.won}</td>
                    <td className={numTd}>{r.drawn}</td>
                    <td className={numTd}>{r.lost}</td>
                    <td className={numTd}>{r.gf}</td>
                    <td className={numTd}>{r.ga}</td>
                  </>
                ) : null}
                <td className={numTd}>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td className={cn(td, 'text-right font-semibold text-fg')}>{fmtPts(r.points)}</td>
                <td className={cn(td, 'pr-4 text-left lg:pr-3')}><FormDots form={r.form} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
