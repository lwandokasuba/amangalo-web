'use client';

import { CalendarDays } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { useVenueRole } from '@/lib/client/spaces';

/** "Open Today" on a venue's public page, for anyone on its team. */
export function StaffLink({ venueId, slug }: { venueId: string; slug: string }) {
  if (!useVenueRole(venueId)) return null;
  return (
    <ButtonLink href={`/venues/${slug}/desk`} size="sm" variant="secondary">
      <CalendarDays size={16} strokeWidth={1.5} aria-hidden /> Open Today
    </ButtonLink>
  );
}
