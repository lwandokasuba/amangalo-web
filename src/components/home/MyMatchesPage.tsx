'use client';

import { ButtonLink } from '@/components/ui/button';
import { EmptyState, Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { useApi } from '@/lib/client/useApi';
import { splitMatches, type MyMatch } from '@/lib/myMatches';
import { MatchRows } from './MatchRows';

export function MyMatchesPage() {
  const { data, error, loading } = useApi<{ items: MyMatch[] }>('/api/me/matches');
  const header = (
    <div className="flex items-center justify-between gap-2">
      <h1 className="page-title">Matches</h1>
      <ButtonLink href="/competitions" size="sm" variant="secondary">Find a competition</ButtonLink>
    </div>
  );
  if (loading) return <div className="space-y-4">{header}<Skeleton className="h-12" /><Skeleton className="h-12" /></div>;
  const { upcoming, played } = splitMatches(data?.items ?? []);
  return (
    <div className="space-y-8">
      {header}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {upcoming.length ? <section><SectionTitle>Coming up</SectionTitle><MatchRows items={upcoming} /></section> : null}
      {played.length ? <section><SectionTitle>Played</SectionTitle><MatchRows items={played} /></section> : null}
      {!upcoming.length && !played.length && !error ? (
        <EmptyState title="No matches yet" action={<ButtonLink href="/j" size="sm">Join with a code</ButtonLink>}>
          When you join a league or knockout, your matches and results show up here.
        </EmptyState>
      ) : null}
    </div>
  );
}
