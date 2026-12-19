'use client';

import Link from 'next/link';
import { ChevronRight, MapPin } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/notice';
import { LIST, ROW } from '@/components/home/CompetitionList';
import { ROLE_LABEL } from '@/lib/access';
import { useSpaces } from '@/lib/client/spaces';

/** Every venue the person works at, for owners and managers with more than one. */
export function AllVenues() {
  const { info, ready } = useSpaces();
  const header = (
    <div className="flex items-center justify-between gap-2">
      <h1 className="page-title">All venues</h1>
      <ButtonLink href="/venues/new" size="sm" variant="secondary">Add a venue</ButtonLink>
    </div>
  );
  if (!ready) return <div className="space-y-4">{header}<Skeleton className="h-12" /><Skeleton className="h-12" /></div>;
  return (
    <div className="space-y-4">
      {header}
      {info.venues.length ? (
        <ul className={LIST}>
          {info.venues.map((v) => (
            <li key={v.id}>
              <Link href={`/venues/${v.slug}/desk`} className={ROW}>
                <MapPin size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">{v.name}</span>
                <span className="text-xs text-fg-3">{ROLE_LABEL[v.role]}</span>
                <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="You don’t run a venue yet" action={<ButtonLink href="/venues/new" size="sm">List your venue</ButtonLink>}>
          List your courts, pitches or studio and take bookings without the notebook.
        </EmptyState>
      )}
    </div>
  );
}
