'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { FormatIcon, TemplateIcon } from '@/components/ui/icons';
import { EmptyState, Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { CompetitionStatusPill } from '@/components/ui/status';
import { api, ApiError } from '@/lib/client/api';
import { useRequiredSession } from '@/lib/client/hooks';
import { TEMPLATES } from '@/lib/templates';
import type { DashboardItem } from '@/server/service';
import { MyBookings } from '@/components/venues/MyBookings';

interface Data {
  items: DashboardItem[];
  confirmations: { competitionId: string; slug: string; competitionName: string; matchId: string; label: string; homeScore: number | null; awayScore: number | null }[];
}

const row = 'flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 hover:bg-hover lg:min-h-10 lg:px-3';

function List({ title, items }: { title: string; items: DashboardItem[] }) {
  if (!items.length) return null;
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
        {items.map((c) => (
          <li key={c.id}>
            <Link href={c.role === 'player' ? `/competitions/${c.slug}` : c.attentionCount ? `/competitions/${c.slug}/manage` : `/competitions/${c.slug}`} data-row className={row}>
              <span className="text-fg-3"><FormatIcon format={c.format} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-fg-3">{c.role === 'owner' ? 'Owner' : c.role === 'admin' ? 'Co-organizer' : 'Playing'} · {c.participantCount} players</span>
              </span>
              {c.attentionCount ? <span className="rounded-full bg-warning/15 px-2 text-2xs font-medium text-warning">{c.attentionCount} to check</span> : null}
              <CompetitionStatusPill status={c.status} live={c.liveCount} />
              <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardClient() {
  const { status, user } = useRequiredSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<Data>('/api/me/dashboard').then(setData).catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load.'));
  }, [user]);

  // Create already sits in the top bar (phone) and the sidebar (desktop); a third button here only repeats it.
  const header = <h1 className="mb-4 text-xl font-semibold">Yours</h1>;

  if (status === 'unknown' || (user && !data && !error)) {
    return <div>{header}<div className="space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div></div>;
  }

  const empty = (
    <EmptyState
      title="Nothing here yet"
      action={(
        <span className="flex flex-wrap gap-2">
          <ButtonLink href="/competitions/new" size="sm">Create a competition</ButtonLink>
          <ButtonLink href="/j" size="sm" variant="secondary">Join with a code</ButtonLink>
        </span>
      )}
    >
      Competitions you run or play in, and courts you book, show up here. Start from a template:
      <span className="mt-3 flex flex-wrap gap-1.5">
        {TEMPLATES.slice(0, 4).map((t) => (
          <Link key={t.id} href={`/competitions/new?template=${t.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong px-3 text-xs text-fg-2 hover:text-fg">
            <TemplateIcon icon={t.icon} /> {t.title}
          </Link>
        ))}
      </span>
    </EmptyState>
  );

  if (!user || !data) return <div className="space-y-8">{header}{user ? <MyBookings /> : null}{error ? <Notice tone="error">{error}</Notice> : empty}</div>;

  const needs = data.items.filter((c) => c.role !== 'player' && c.attentionCount > 0);
  const running = data.items.filter((c) => c.status === 'active' && !needs.includes(c));
  const drafts = data.items.filter((c) => c.status === 'draft');
  const finished = data.items.filter((c) => c.status === 'completed');

  return (
    <div className="space-y-8">
      {header}
      {user.isAnonymous && data.items.length ? (
        <Notice tone="accent" title="You’re a guest on this phone" action={<ButtonLink href="/register?next=/dashboard" size="sm">Save</ButtonLink>}>
          Add Google or an email to keep these competitions if you change phones.
        </Notice>
      ) : null}
      {data.confirmations.length ? (
        <section>
          <SectionTitle>Needs you</SectionTitle>
          <ul className="-mx-4 border-y border-accent/50 bg-accent-soft lg:mx-0 lg:rounded-md lg:border">
            {data.confirmations.map((n) => (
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
      <MyBookings />
      <List title="Needs attention" items={needs} />
      <List title="Running" items={running} />
      <List title="Drafts" items={drafts} />
      <List title="Finished" items={finished} />
      {!data.items.length && !data.confirmations.length ? empty : null}
    </div>
  );
}
