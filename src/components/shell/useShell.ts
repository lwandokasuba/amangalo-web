'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { lastSpace, rememberSpace, useSpaces } from '@/lib/client/spaces';
import { store } from '@/lib/client/storage';
import { currentSpace, navFor, venueSlugOf, type Space } from '@/lib/spaces';

const LAST_VENUE = 'ama.venue';

/** Everything the shell draws from: the person's spaces, the one in view, its venue and its menu. */
export function useShell() {
  const pathname = usePathname();
  const { info, ready } = useSpaces();
  // Read after mount so the server render and the first client render agree.
  const [last, setLast] = useState<{ space: Space | null; venue: string | null }>({ space: null, venue: null });
  useEffect(() => setLast({ space: lastSpace(), venue: store.get<string | null>(LAST_VENUE, null) }), []);

  const space = currentSpace(info, pathname, last.space);
  const slug = venueSlugOf(pathname);
  const wanted = slug ?? last.venue;
  const venue = info.venues.find((v) => v.slug === wanted) ?? info.venues[0] ?? null;

  useEffect(() => {
    if (ready) rememberSpace(space);
  }, [ready, space]);
  useEffect(() => {
    if (slug) store.set(LAST_VENUE, slug);
  }, [slug]);

  return { pathname, info, ready, space, venue, items: navFor(space, venue) };
}
