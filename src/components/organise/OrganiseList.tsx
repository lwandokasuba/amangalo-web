'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { TemplateIcon } from '@/components/ui/icons';
import { EmptyState, Notice, Skeleton } from '@/components/ui/notice';
import { CompetitionList } from '@/components/home/CompetitionList';
import { useApi } from '@/lib/client/useApi';
import { TEMPLATES } from '@/lib/templates';
import type { DashboardItem } from '@/server/service';

/** Organising: a "To check" card first, then running, drafts and finished competitions. */
export function OrganiseList() {
  const { data, error, loading, user } = useApi<{ items: DashboardItem[] }>('/api/me/dashboard');
  const header = (
    <div className="flex items-center justify-between gap-2">
      <h1 className="page-title">Competitions</h1>
      <ButtonLink href="/competitions/new" size="sm">Create</ButtonLink>
    </div>
  );
  if (loading) return <div className="space-y-4">{header}<Skeleton className="h-16" /><Skeleton className="h-12" /></div>;

  const mine = (data?.items ?? []).filter((c) => c.role !== 'player');
  const toCheck = mine.filter((c) => c.attentionCount > 0);
  const total = toCheck.reduce((n, c) => n + c.attentionCount, 0);
  const rest = mine.filter((c) => !toCheck.includes(c));

  return (
    <div className="space-y-8">
      {header}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {user?.isAnonymous && mine.length ? (
        <Notice tone="accent" title="You’re a guest on this phone" action={<ButtonLink href="/register?next=/organise" size="sm" variant="secondary">Save</ButtonLink>}>
          Add Google or an email to keep your competitions if you change phones.
        </Notice>
      ) : null}
      {toCheck.length ? (
        <section aria-labelledby="to-check" className="rounded-md border border-warning/50">
          <h2 id="to-check" className="flex h-10 items-center justify-between border-b border-border px-3 text-sm">
            <span className="font-semibold">To check</span>
            <span className="text-xs text-fg-2 tnum">{total} result{total === 1 ? '' : 's'} waiting</span>
          </h2>
          <ul>
            {toCheck.map((c) => (
              <li key={c.id}>
                <Link href={`/competitions/${c.slug}/manage`} className="flex min-h-12 items-center gap-3 border-b border-border px-3 last:border-0 hover:bg-hover">
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <span className="text-xs text-warning tnum">{c.attentionCount} to check</span>
                  <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <CompetitionList title="Running" items={rest.filter((c) => c.status === 'active')} />
      <CompetitionList title="Drafts" items={rest.filter((c) => c.status === 'draft')} />
      <CompetitionList title="Finished" items={rest.filter((c) => c.status === 'completed')} />
      {!mine.length && !error ? (
        <EmptyState title="You’re not running anything yet" action={<ButtonLink href="/competitions/new" size="sm">Create a competition</ButtonLink>}>
          Run a league, knockout or leaderboard from your phone. Start from a template:
          <span className="mt-3 flex flex-wrap gap-1.5">
            {TEMPLATES.slice(0, 4).map((t) => (
              <Link key={t.id} href={`/competitions/new?template=${t.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong px-3 text-xs text-fg-2 hover:text-fg">
                <TemplateIcon icon={t.icon} /> {t.title}
              </Link>
            ))}
          </span>
        </EmptyState>
      ) : null}
    </div>
  );
}
