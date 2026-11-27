'use client';

import { CalendarDays } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { useSession } from '@/lib/client/hooks';

export function StaffLink({ slug, ids }: { slug: string; ids: string[] }) {
  const { user } = useSession();
  if (!user || !ids.includes(user.uid)) return null;
  return (
    <ButtonLink href={`/venues/${slug}/desk`} size="sm" variant="secondary">
      <CalendarDays size={16} strokeWidth={1.5} aria-hidden /> Open desk
    </ButtonLink>
  );
}
