'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Sheet } from './sheet';

/** Where Sheet stops being a bottom sheet (tailwind `md`): from here on a form is a page. */
const PAGE = '(min-width: 768px)';

/**
 * Design rule for forms that have their own URL (List your venue, Create a competition, …):
 * a full page on tablets and desktop, a bottom sheet over the page you came from on phones.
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
  const [mode, setMode] = useState<'page' | 'sheet' | 'none' | null>(null);
  const [open, setOpen] = useState(true);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (document.querySelector(`[data-route-form="${id}"]:not([data-intercepted])`)) {
      setMode('none');
      return;
    }
    const mq = window.matchMedia(PAGE);
    const sync = () => setMode(mq.matches ? 'page' : 'sheet');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [id]);
  useEffect(() => {
    if (mode !== 'page') return;
    window.scrollTo(0, 0);
    box.current?.querySelector<HTMLElement>('h1')?.setAttribute('tabindex', '-1');
    box.current?.querySelector<HTMLElement>('h1')?.focus();
  }, [mode]);

  if (mode === null || mode === 'none') return null;
  if (mode === 'page') return <div ref={box} data-route-form={id} data-intercepted>{children('page')}</div>;
  const close = () => {
    setOpen(false);
    router.back();
  };
  return <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : close())} title={title} description={description}>{children('sheet')}</Sheet>;
}
