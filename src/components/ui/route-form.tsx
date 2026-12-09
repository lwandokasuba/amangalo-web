'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Sheet } from './sheet';

/** Where the sidebar appears (tailwind `lg`): from here on a form is a page, below it a sheet. */
const DESKTOP = '(min-width: 1024px)';

/**
 * Design rule for forms that have their own URL (List your venue, Create a competition, …):
 * a full page on desktop, a bottom sheet over the page you came from on phones and tablets.
 * Used by intercepted routes in `(app)/@modal`; a direct visit renders the page itself.
 */
export function RouteForm({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const router = useRouter();
  const [desktop, setDesktop] = useState<boolean | null>(null);
  const [open, setOpen] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (desktop) heading.current?.focus();
  }, [desktop]);

  const close = () => {
    setOpen(false);
    router.back();
  };

  if (desktop === null) return null;
  if (!desktop) {
    return <Sheet open={open} onOpenChange={(v) => (v ? setOpen(true) : close())} title={title} description={description}>{children}</Sheet>;
  }
  // Covers the main column, not the sidebar, so it reads exactly like the full page.
  return (
    <div className="fixed inset-y-0 left-[var(--chrome-left,0px)] right-0 z-30 overflow-y-auto bg-bg">
      <div className="mx-auto max-w-[560px] px-8 py-6">
        <button type="button" onClick={close} className="-ml-1 mb-4 inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg">
          <ChevronLeft size={16} strokeWidth={1.5} aria-hidden /> Back
        </button>
        <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{title}</h1>
        {description ? <p className="mb-5 mt-1 text-sm text-fg-2">{description}</p> : <div className="mb-5" />}
        {children}
      </div>
    </div>
  );
}
