'use client';

import { useEffect, useRef, type ComponentPropsWithoutRef } from 'react';
import { isLite } from '@/lib/client/storage';

/**
 * Scroll parallax for decorative layers. Descendants opt in with `data-drift` (px moved per px scrolled;
 * positive lags behind the page, negative runs ahead) and optionally `data-spin` (degrees per px).
 * Only transforms change, at most once per frame, and only while the block is on screen.
 * Reduced motion and Lite mode leave everything where the markup put it (globals.css enforces that too).
 */
export function Parallax(props: ComponentPropsWithoutRef<'div'>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || !('IntersectionObserver' in window)) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-drift]')).map((el) => ({
      el,
      drift: Number(el.dataset.drift) || 0,
      spin: Number(el.dataset.spin) || 0,
    }));
    if (!items.length) return;

    let frame = 0;
    let visible = false;
    let moved = false;

    const paint = () => {
      frame = 0;
      if (reduced.matches || isLite()) {
        if (moved) for (const { el } of items) el.style.transform = '';
        moved = false;
        return;
      }
      // Pixels scrolled since the block could first be seen: 0 at the top of the page for a block
      // above the fold, otherwise 0 as it enters from the bottom. So nothing jumps on first paint.
      const y = window.scrollY;
      const enter = Math.max(0, root.getBoundingClientRect().top + y - window.innerHeight);
      const offset = Math.max(0, y - enter);
      for (const { el, drift, spin } of items) {
        el.style.transform = `translate3d(0,${(offset * drift).toFixed(1)}px,0) rotate(${(offset * spin).toFixed(1)}deg)`;
      }
      moved = true;
    };
    const schedule = () => {
      if (visible && !frame) frame = requestAnimationFrame(paint);
    };

    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      schedule();
    });
    io.observe(root);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return <div ref={ref} {...props} />;
}
