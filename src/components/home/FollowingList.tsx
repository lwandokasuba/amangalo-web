'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { CompetitionRows } from '@/components/CompetitionRows';
import { SectionTitle } from '@/components/ui/notice';
import { getFollows } from '@/lib/client/storage';
import type { CompetitionSummary } from '@/server/repo';

/** Competitions followed on this phone (no account needed), live ones first. Shows `empty` (or nothing) until there are some. */
export function FollowingList({ title = 'Following', empty = null }: { title?: string | null; empty?: ReactNode }) {
  const [following, setFollowing] = useState<CompetitionSummary[] | null>(null);

  useEffect(() => {
    const ids = getFollows().map((f) => f.id);
    if (!ids.length) {
      setFollowing([]);
      return;
    }
    fetch(`/api/summaries?ids=${ids.join(',')}`)
      .then((r) => r.json())
      .then((d: { items: CompetitionSummary[] }) => {
        const order = new Map(ids.map((id, i) => [id, i]));
        setFollowing(d.items.sort((a, b) => (b.liveCount - a.liveCount) || (order.get(a.id)! - order.get(b.id)!)));
      })
      .catch(() => setFollowing([]));
  }, []);

  if (!following) return null;
  if (!following.length) return <>{empty}</>;
  return (
    <section>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      <CompetitionRows items={following} />
    </section>
  );
}
