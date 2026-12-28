'use client';

import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFollow } from '@/lib/client/follows';

/** Follow without an account: saved on this device, synced if you're signed in. */
export function FollowButton({ id, slug, name }: { id: string; slug: string; name: string }) {
  const { following, toggle } = useFollow({ id, slug, name });
  return (
    <Button variant="secondary" size="sm" onClick={toggle} aria-pressed={following}>
      <Star size={16} strokeWidth={1.5} aria-hidden className={following ? 'fill-accent text-accent' : undefined} />
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
