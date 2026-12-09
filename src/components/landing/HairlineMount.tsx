'use client';

import { useEffect, useState } from 'react';
import { isLite } from '@/lib/client/storage';

interface Figure { range: [number, number, number]; mount: (ctx: { stage: HTMLElement; svg: SVGSVGElement; read: { textContent: string } }, value: number) => { destroy: () => void } }
interface HL { mk: (tag: string, attrs: Record<string, string>, parent: Element) => SVGSVGElement }
type HairlineWindow = Window & { HL?: HL; hairline?: (figure: Figure) => void };

let figurePromise: Promise<Figure> | null = null;

function addScript(src: string, onError: () => void) {
  const s = document.createElement('script');
  s.src = src;
  s.async = false; // download in parallel, run in order: the kernel, then the figure
  s.onerror = onError;
  document.head.append(s);
}

/** Loads the kernel and the figure, which hands itself to window.hairline. Once per page. */
function loadFigure() {
  figurePromise ??= new Promise<Figure>((resolve, reject) => {
    (window as HairlineWindow).hairline = resolve;
    const fail = () => reject(new Error('Could not load the Hairline figure'));
    addScript('/hairline/kernel.v1.js', fail);
    addScript('/hairline/booking.v1.js', fail);
  });
  return figurePromise;
}

/**
 * Brings the server-rendered board to life once the page is idle and the board is on screen, never in Lite mode.
 * The kernel's stylesheet is already on the page (hairline-kernel.css), so it is not injected again.
 */
export function HairlineMount({ stageId }: { stageId: string }) {
  const [label, setLabel] = useState('rest');

  useEffect(() => {
    const stage = document.getElementById(stageId);
    if (!stage || isLite()) return;
    let handle: { destroy: () => void } | undefined;
    let cancelled = false;

    const start = () => {
      loadFigure()
        .then((figure) => {
          const hl = (window as HairlineWindow).HL;
          if (cancelled || !hl) return;
          stage.replaceChildren();
          const svg = hl.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, stage);
          handle = figure.mount({ stage, svg, read: { set textContent(v: string) { setLabel(v); }, get textContent() { return ''; } } }, figure.range[1]);
        })
        .catch(() => undefined); // the server-rendered rest pose stays
    };
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
      if (idle) idle(start);
      else setTimeout(start, 200);
    });
    io.observe(stage);

    return () => {
      cancelled = true;
      io.disconnect();
      handle?.destroy();
    };
  }, [stageId]);

  return <figcaption>{label === 'rest' ? 'Point at a slot' : label}</figcaption>;
}
