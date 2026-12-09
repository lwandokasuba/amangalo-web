'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Sheet } from './sheet';

/** Where the sidebar appears (tailwind `lg`): from here on a form is a page, below it a sheet. */
const DESKTOP = '(min-width: 1024px)';

/**
 * Design rule for forms that have their own URL (List your venue, Create a competition, …):
 * a full page on desktop, a bottom sheet over the page you came from on phones and tablets.
 * Used by intercepted routes in `(app)/@modal`; a direct visit renders the page itself.
 * `children` gets the mode, so the form can leave its own title to the sheet.
 */
export function RouteForm({ title, description, children }: {
  title: string;
  description?: string;
  children: (mode: 'page' | 'sheet') => ReactNode;
}) {
  const router = useRouter();
  const [desktop, setDesktop] = useState<boolean | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (desktop === null) return null;
  if (!desktop) {
    const close = () => {
      setOpen(false);
      router.back();
    };
    return <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : close())} title={title} description={description}>{children('sheet')}</Sheet>;
  }
  // Covers the main column (not the sidebar) with the same box as AppShell's <main>: it is the page.
  return (
    <div className="fixed inset-y-0 left-[var(--chrome-left,0px)] right-0 z-30 overflow-y-auto bg-bg">
      <div className="mx-auto w-full max-w-[960px] px-8 pb-16 pt-6">{children('page')}</div>
    </div>
  );
}
