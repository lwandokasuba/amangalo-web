'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { SectionTitle } from '@/components/ui/notice';
import { CompetitionStatusPill } from '@/components/ui/status';
import { FormatIcon } from '@/components/ui/icons';
import { api } from '@/lib/client/api';
import { useSession } from '@/lib/client/hooks';
import { getFollows } from '@/lib/client/storage';
import type { CompetitionSummary } from '@/server/repo';
import type { DashboardItem } from '@/server/service';

interface Confirmation { competitionId: string; slug: string; competitionName: string; matchId: string; label: string; homeScore: number | null; awayScore: number | null }

/** "Needs you", Following and Yours, for returning visitors. Nothing renders for first-timers. */
export function HomePersonal() {
  const { user } = useSession();
  const [following, setFollowing] = useState<CompetitionSummary[]>([]);
  const [mine, setMine] = useState<DashboardItem[]>([]);
  const [needs, setNeeds] = useState<Confirmation[]>([]);

  useEffect(() => {
    const ids = getFollows().map((f) => f.id);
    if (!ids.length) return;
    fetch(`/api/summaries?ids=${ids.join(',')}`)
      .then((r) => r.json())
      .then((d: { items: CompetitionSummary[] }) => {
        const order = new Map(ids.map((id, i) => [id, i]));
        setFollowing(d.items.sort((a, b) => (b.liveCount - a.liveCount) || (order.get(a.id)! - order.get(b.id)!)));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user) return;
    api<{ items: DashboardItem[]; confirmations: Confirmation[] }>('/api/me/dashboard')
      .then((d) => { setMine(d.items.slice(0, 5)); setNeeds(d.confirmations); })
      .catch(() => undefined);
  }, [user]);

  if (!following.length && !mine.length && !needs.length) return null;
  const row = 'flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 hover:bg-hover lg:min-h-10 lg:px-3';

  return (
    <div className="mb-10 space-y-6">
      {needs.length ? (
        <section>
          <SectionTitle>Needs you</SectionTitle>
          <ul className="-mx-4 border-y border-accent/50 bg-accent-soft lg:mx-0 lg:rounded-md lg:border">
            {needs.map((n) => (
              <li key={n.matchId}>
                <Link href={`/competitions/${n.slug}/matches/${n.matchId}`} className={row}>
                  <span className="min-w-0 flex-1 truncate">Confirm {n.homeScore}–{n.awayScore} · {n.label}</span>
                  <span className="truncate text-xs text-fg-3">{n.competitionName}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {following.length ? (
        <section>
          <SectionTitle>Following</SectionTitle>
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {following.map((c) => (
              <li key={c.id}>
                <Link href={`/competitions/${c.slug}`} className={row}>
                  <span className="text-fg-3"><FormatIcon format={c.format} /></span>
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <CompetitionStatusPill status={c.status} live={c.liveCount} />
                  <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {mine.length ? (
        <section>
          <SectionTitle action={<Link href="/dashboard" className="text-xs text-fg-2 hover:text-fg">All</Link>}>Yours</SectionTitle>
          <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
            {mine.map((c) => (
              <li key={c.id}>
                <Link href={`/competitions/${c.slug}`} className={row}>
                  <span className="text-fg-3"><FormatIcon format={c.format} /></span>
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  {c.attentionCount ? <span className="rounded-full bg-warning/15 px-2 text-2xs font-medium text-warning">{c.attentionCount} to check</span> : null}
                  <CompetitionStatusPill status={c.status} live={c.liveCount} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
