'use client';

import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, track } from '@/lib/client/api';
import { getFollows, setFollowLocal } from '@/lib/client/storage';
import { session } from '@/lib/client/session';

/** Follow without an account: saved on this device, synced if you're signed in. */
export function FollowButton({ id, slug, name }: { id: string; slug: string; name: string }) {
  const [following, setFollowing] = useState(false);
  useEffect(() => setFollowing(getFollows().some((f) => f.id === id)), [id]);

  const toggle = () => {
    const next = !following;
    setFollowing(next);
    setFollowLocal({ id, slug, name }, next);
    track('follow', { on: next });
    if (session.get().user) {
      api('/api/follows', { body: { competitionId: id, follow: next } }).catch(() => undefined);
    }
  };

  return (
    <Button variant="secondary" size="sm" onClick={toggle} aria-pressed={following}>
      <Star size={16} strokeWidth={1.5} aria-hidden className={following ? 'fill-accent text-accent' : undefined} />
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
