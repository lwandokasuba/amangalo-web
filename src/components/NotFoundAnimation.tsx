'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { isLite } from '@/lib/client/storage';

// Lottie (~60 KB) and the animation JSON load only on the 404 page, and never in Lite mode.
const Lottie = dynamic(() => import('lottie-react'), { ssr: false });

export function NotFoundAnimation() {
  const [data, setData] = useState<object | null>(null);
  useEffect(() => {
    if (isLite() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    import('@/assets/404.json').then((m) => setData(m.default as object)).catch(() => undefined);
  }, []);
  if (!data) return <p className="text-2xl font-semibold text-fg-3">404</p>;
  return <Lottie animationData={data} loop className="mx-auto h-48 w-48" aria-hidden />;
}
