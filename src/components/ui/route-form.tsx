'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMediaQuery } from '@/lib/client/hooks';
import { Sheet } from './sheet';

/**
 * Design rule for forms that have their own URL (List your venue, Create a competition, …):
 * a full page on tablets and desktop, a bottom sheet over the page you came from on phones
 * (the switch is `md`, where Sheet stops being a bottom sheet).
 * Used by intercepted routes in `(app)/@modal`; a direct visit renders the page itself.
 *
 * In page mode the form renders in <main> and globals.css hides the page underneath
 * (`[data-intercepted]`), so focus, tab order and screen readers see only the form.
 * `id` matches the `data-route-form` on the direct page, so opening the form while
 * already on it does not mount a second copy. `children` gets the mode.
 */
export function RouteForm({ id, title, description, children }: {
  id: string;
  title: string;
  description?: string;
  children: (mode: 'page' | 'sheet') => ReactNode;
}) {
  const router = useRouter();
  const page = useMediaQuery('(min-width: 768px)');
  const [alreadyOpen, setAlreadyOpen] = useState<boolean | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAlreadyOpen(Boolean(document.querySelector(`[data-route-form="${id}"]:not([data-intercepted])`)));
  }, [id]);
  useEffect(() => {
    if (!page || alreadyOpen !== false) return;
    window.scrollTo(0, 0);
    const h1 = box.current?.querySelector('h1');
    h1?.setAttribute('tabindex', '-1');
    h1?.focus();
  }, [page, alreadyOpen]);

  if (page === null || alreadyOpen !== false) return null;
  if (page) return <div ref={box} data-route-form={id} data-intercepted>{children('page')}</div>;
  return <Sheet open onOpenChange={(v) => !v && router.back()} title={title} description={description}>{children('sheet')}</Sheet>;
}
