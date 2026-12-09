'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { SectionTitle } from '@/components/ui/notice';
import { CompetitionStatusPill } from '@/components/ui/status';
import { FormatIcon } from '@/components/ui/icons';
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
      <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
        {following.map((c) => (
          <li key={c.id}>
            <Link href={`/competitions/${c.slug}`} className="flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 hover:bg-hover lg:min-h-10 lg:px-3">
              <span className="text-fg-3"><FormatIcon format={c.format} /></span>
              <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
              <CompetitionStatusPill status={c.status} live={c.liveCount} />
              <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
