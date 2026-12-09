'use client';

import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { flushOutbox, outboxSize } from '@/lib/client/api';
import { useOnline } from '@/lib/client/hooks';

const CommandMenu = dynamic(() => import('./CommandMenu'), { ssr: false });

/** Offline strip, outbox replay, service worker and the desktop command menu. */
export function ClientChrome() {
  const online = useOnline();
  const router = useRouter();
  const pathname = usePathname();
  const [queued, setQueued] = useState(0);
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    const mq = window.matchMedia('(min-width: 1024px) and (pointer: fine)');
    setDesktop(mq.matches);
    const onChange = () => setDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    setQueued(outboxSize());
    if (!online) return;
    flushOutbox().then((sent) => {
      setQueued(outboxSize());
      if (sent) router.refresh();
    });
  }, [online, pathname, router]);

  return (
    <>
      {!online || queued ? (
        <div role="status" className="offline-banner fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 flex items-center justify-center gap-2 border-t border-border bg-surface px-4 py-2 text-xs text-fg-2 lg:bottom-0 lg:left-60">
          <WifiOff size={14} strokeWidth={1.5} aria-hidden />
          {!online ? <OfflineLabel /> : null}
          {queued ? <span>{queued} change{queued === 1 ? '' : 's'} will send when you’re back online</span> : null}
        </div>
      ) : null}
      {desktop ? <CommandMenu /> : null}
    </>
  );
}

function OfflineLabel() {
  const [renderedAt, setRenderedAt] = useState<string | null>(null);
  useEffect(() => {
    const el = document.querySelector('[data-rendered-at]');
    const at = el ? Number(el.getAttribute('data-rendered-at')) : NaN;
    if (Number.isFinite(at)) setRenderedAt(new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, []);
  return <span>Offline{renderedAt ? ` · showing results from ${renderedAt}` : ''}</span>;
}
