import type { LeaderRow, ScoreEntry, Settings } from '../models';

/** Ranks participants by best or total entry. Ties share a rank (1, 2, 2, 4). */
export function computeLeaderboard(
  participants: { id: string; name: string }[],
  entries: Pick<ScoreEntry, 'participantId' | 'value'>[],
  settings: Pick<Settings, 'sort' | 'aggregate'>,
): LeaderRow[] {
  const better = (a: number, b: number) => (settings.sort === 'highest' ? a > b : a < b);
  const agg = new Map<string, { value: number; attempts: number }>();

  for (const e of entries) {
    const cur = agg.get(e.participantId);
    if (!cur) {
      agg.set(e.participantId, { value: e.value, attempts: 1 });
    } else if (settings.aggregate === 'total') {
      cur.value += e.value;
      cur.attempts += 1;
    } else {
      if (better(e.value, cur.value)) cur.value = e.value;
      cur.attempts += 1;
    }
  }

  const rows: LeaderRow[] = participants.map((p) => {
    const a = agg.get(p.id);
    return {
      participantId: p.id,
      name: p.name,
      rank: null,
      value: a ? Math.round(a.value * 1000) / 1000 : null,
      attempts: a?.attempts ?? 0,
    };
  });

  rows.sort((x, y) => {
    if (x.value == null && y.value == null) return x.name.localeCompare(y.name);
    if (x.value == null) return 1;
    if (y.value == null) return -1;
    if (x.value !== y.value) return settings.sort === 'highest' ? y.value - x.value : x.value - y.value;
    return x.name.localeCompare(y.name);
  });

  rows.forEach((row, i) => {
    if (row.value == null) return;
    const prev = rows[i - 1];
    row.rank = prev && prev.value === row.value ? prev.rank : i + 1;
  });
  return rows;
}
