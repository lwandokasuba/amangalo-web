'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFollow } from '@/lib/client/follows';
import { hasPreviousSession } from '@/lib/client/session';
import { store } from '@/lib/client/storage';

/**
 * The first minute after opening a shared WhatsApp link: what this is, and one
 * gold button to follow it on this phone, with no account. Hidden for anyone who
 * already follows it, dismissed it, or uses the app and came in another way.
 * `gold` is false when the page already has a gold Join button.
 */
export function FirstVisit({ id, slug, name, fromLink, playersHref, gold }: { id: string; slug: string; name: string; fromLink: boolean; playersHref: string | null; gold: boolean }) {
  const { following, set } = useFollow({ id, slug, name });
  const key = `ama.seen.${id}`;
  const [show, setShow] = useState(false);
  const [justFollowed, setJustFollowed] = useState(false);

  useEffect(() => {
    setShow(!store.get(key, false) && (fromLink || !hasPreviousSession()));
  }, [key, fromLink]);

  const dismiss = () => {
    store.set(key, true);
    setShow(false);
  };

  if (!show || (following && !justFollowed)) return null;
  if (justFollowed) {
    return (
      <div role="status" className="mb-4 flex items-center gap-3 rounded-md border border-success/50 p-3 text-sm">
        <Star size={18} aria-hidden className="fill-accent text-accent" />
        <p className="min-w-0 flex-1">Following. Scores for {name} are under <Link href="/following" className="font-semibold underline underline-offset-4">Following</Link> on this phone.</p>
        <button type="button" onClick={dismiss} aria-label="Close" className="-mr-1 inline-flex h-10 w-10 items-center justify-center rounded text-fg-3 hover:text-fg"><X size={16} /></button>
      </div>
    );
  }
  return (
    <section aria-label="Follow this competition" className="mb-4 rounded-md border border-accent/50 bg-accent-soft p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">Keep up with {name}</p>
          <p className="text-sm text-fg-2">Follow to see the table, fixtures and live scores on this phone. No account, no sign-up.</p>
        </div>
        <button type="button" onClick={dismiss} aria-label="Not now" className="-mr-2 -mt-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded text-fg-3 hover:text-fg"><X size={16} /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant={gold ? 'primary' : 'secondary'} onClick={() => { set(true); setJustFollowed(true); store.set(key, true); }}>
          <Star size={16} aria-hidden /> Follow
        </Button>
        {playersHref ? <Link href={playersHref} className="text-sm text-fg-2 underline underline-offset-4 hover:text-fg">Playing in it? Find your name</Link> : null}
      </div>
    </section>
  );
}
