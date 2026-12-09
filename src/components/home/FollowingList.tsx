'use client';

import { useEffect, useState } from 'react';
import { CompetitionRows } from '@/components/CompetitionRows';
import { SectionTitle } from '@/components/ui/notice';
import { getFollows } from '@/lib/client/storage';
import type { CompetitionSummary } from '@/server/repo';

/** Competitions followed on this phone (no account needed), live ones first. Renders nothing until there are some. */
export function FollowingList() {
  const [following, setFollowing] = useState<CompetitionSummary[]>([]);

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

  if (!following.length) return null;
  return (
    <section className="mt-8">
      <SectionTitle>Following</SectionTitle>
      <CompetitionRows items={following} />
    </section>
  );
}
