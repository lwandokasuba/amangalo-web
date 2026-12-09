'use client';

import { useEffect, useRef, useState } from 'react';
import { isLite } from '@/lib/client/storage';
import { BOOKING_REST_SVG } from './bookingRest';

/**
 * The Hairline booking board (public/hairline/booking.js on the unedited Hairline kernel). The rest pose is
 * server-rendered, so the board shows before any script, with scripting off and in Lite mode; the scripts
 * (about 10 kB gzipped) load after hydration and make it answer the pointer.
 */

interface Figure { range: [number, number, number]; mount: (ctx: { stage: HTMLElement; svg: SVGSVGElement; read: { textContent: string } }, value: number) => { destroy: () => void } }
interface HL { inject: (root: Document) => void; mk: (tag: string, attrs: Record<string, string>, parent: Element) => SVGSVGElement }
type HairlineWindow = Window & { HL?: HL; hairline?: (figure: Figure) => void };

let figurePromise: Promise<Figure> | null = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.append(s);
  });
}

/** Loads the kernel, then the figure, which hands itself to window.hairline. Once per page. */
function loadFigure() {
  figurePromise ??= new Promise<Figure>((resolve, reject) => {
    (window as HairlineWindow).hairline = resolve;
    loadScript('/hairline/kernel.js').then(() => loadScript('/hairline/booking.js')).catch(reject);
  });
  return figurePromise;
}

export function HairlineBooking({ className }: { className?: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState('rest');

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || isLite()) return;
    let handle: { destroy: () => void } | undefined;
    let cancelled = false;
    loadFigure()
      .then((figure) => {
        const hl = (window as HairlineWindow).HL;
        if (cancelled || !hl) return;
        hl.inject(document);
        stage.replaceChildren();
        const svg = hl.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, stage);
        handle = figure.mount({ stage, svg, read: { set textContent(v: string) { setLabel(v); }, get textContent() { return ''; } } }, figure.range[1]);
      })
      .catch(() => undefined); // the server-rendered rest pose stays
    return () => {
      cancelled = true;
      handle?.destroy();
    };
  }, []);

  return (
    <figure className={className}>
      <div
        ref={stageRef}
        data-hairline="booking"
        role="img"
        aria-label="A booking board: three courts, each with a row of hour slots. Point at a slot to lift it."
        dangerouslySetInnerHTML={{ __html: BOOKING_REST_SVG }}
      />
      <figcaption aria-live="polite">{label === 'rest' ? 'Point at a slot' : label}</figcaption>
    </figure>
  );
}
