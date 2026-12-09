import type { StandingRow } from '@/lib/models';

/** Static product previews for the landing page: plain HTML, so they cost no image download and follow the theme. */

const TABLE: Pick<StandingRow, 'rank' | 'name' | 'played' | 'gd' | 'points'>[] = [
  { rank: 1, name: 'Kalingalinga Stars', played: 6, gd: 9, points: 16 },
  { rank: 2, name: 'Chawama United', played: 6, gd: 5, points: 13 },
  { rank: 3, name: 'Matero Rangers', played: 6, gd: 2, points: 10 },
  { rank: 4, name: 'Kabwata Eagles', played: 6, gd: -3, points: 7 },
  { rank: 5, name: 'Mtendere FC', played: 6, gd: -13, points: 2 },
];
const YOU = 3;

function LiveDot() {
  return <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-live" aria-hidden />;
}

export function LeagueTableMock() {
  return (
    <figure aria-label="Example league table" className="overflow-hidden rounded-md border border-border-strong bg-bg">
      <figcaption className="flex h-9 items-center justify-between border-b border-border bg-surface px-3 text-xs">
        <span className="font-medium text-fg">Sunday 5-a-side</span>
        <span className="inline-flex items-center gap-1.5 text-live"><LiveDot />Live</span>
      </figcaption>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-2xs uppercase text-fg-3">
            <th scope="col" className="h-7 w-8 px-3 text-left font-medium">#</th>
            <th scope="col" className="px-2 text-left font-medium">Team</th>
            <th scope="col" className="px-2 text-right font-medium">P</th>
            <th scope="col" className="px-2 text-right font-medium">GD</th>
            <th scope="col" className="px-3 text-right font-medium">Pts</th>
          </tr>
        </thead>
        <tbody>
          {TABLE.map((r) => (
            <tr key={r.name} className={r.rank === YOU ? 'border-b border-border bg-accent-soft last:border-0' : 'border-b border-border last:border-0'}>
              <td className="h-9 px-3 text-fg-3" style={r.rank === YOU ? { boxShadow: 'inset 2px 0 var(--accent)' } : undefined}>{r.rank}</td>
              <th scope="row" className="truncate px-2 text-left font-medium">{r.name}{r.rank === YOU ? <span className="font-normal text-fg-3"> (you)</span> : null}</th>
              <td className="px-2 text-right text-fg-2">{r.played}</td>
              <td className="px-2 text-right text-fg-2">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
              <td className="px-3 text-right font-semibold">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-border px-3 py-2 text-xs text-fg-2">You’re 3 pts behind 2nd.</p>
    </figure>
  );
}

export function LiveScoreMock() {
  return (
    <figure aria-label="Example live score" className="rounded-md border border-border-strong bg-bg p-3">
      <figcaption className="flex items-center justify-between text-2xs uppercase text-fg-3">
        <span>Lusaka Futsal Cup · Semi-final</span>
        <span className="inline-flex items-center gap-1.5 text-live"><LiveDot />34′</span>
      </figcaption>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span className="truncate font-medium">Kabwata Eagles</span>
        <span className="font-mono text-xl font-semibold tabular-nums">3 – 2</span>
        <span className="truncate text-right font-medium">Matero Rangers</span>
      </div>
    </figure>
  );
}

const COURTS = ['Futsal 1', 'Futsal 2', 'Basketball'];
const SLOTS: { time: string; cells: (string | null)[] }[] = [
  { time: '17:00', cells: ['K400', null, 'K300'] },
  { time: '18:00', cells: [null, 'K400', 'K300'] },
  { time: '19:00', cells: ['K400', 'K400', null] },
];
const PICKED = { row: 1, col: 1 };

export function SlotGridMock() {
  return (
    <figure aria-label="Example court availability" className="overflow-hidden rounded-md border border-border-strong bg-bg">
      <figcaption className="flex h-9 items-center justify-between border-b border-border bg-surface px-3 text-xs">
        <span className="font-medium text-fg">Woodlands Sports Centre</span>
        <span className="text-success">37 free tomorrow</span>
      </figcaption>
      <div className="grid grid-cols-[3rem_repeat(3,1fr)] gap-1.5 p-3 text-sm">
        <span />
        {COURTS.map((c) => <span key={c} className="truncate text-xs font-medium text-fg-2">{c}</span>)}
        {SLOTS.map((s, row) => (
          <div key={s.time} className="contents">
            <span className="self-center text-xs text-fg-3">{s.time}</span>
            {s.cells.map((price, col) => {
              const picked = row === PICKED.row && col === PICKED.col;
              if (!price) return <span key={col} className="flex h-9 items-center rounded bg-hover px-2 text-xs text-fg-3">Booked</span>;
              return (
                <span key={col} className={picked ? 'flex h-9 items-center rounded border border-accent bg-accent-soft px-2 font-medium' : 'flex h-9 items-center rounded border border-border-strong px-2'}>
                  {price}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="border-t border-border px-3 py-2 text-xs text-fg-2">Futsal 2 · 18:00–19:00 · K200 deposit by mobile money</p>
    </figure>
  );
}
