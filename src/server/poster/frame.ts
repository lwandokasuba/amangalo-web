import type { PosterSize } from '@/lib/poster/model';

export type Layout = 'tall' | 'portrait' | 'wide';
/** Output size and the unit every dimension is multiplied by (designs are drawn at 1080 wide, or 1200 for previews). */
export interface Frame { w: number; h: number; u: number; layout: Layout }

const BASE: Record<PosterSize, { w: number; h: number; layout: Layout }> = {
  story: { w: 1080, h: 1920, layout: 'tall' },
  feed: { w: 1080, h: 1350, layout: 'portrait' },
  og: { w: 1200, h: 630, layout: 'wide' },
};

/** Phones get 0.75 scale by default: WhatsApp downsizes anyway, and it halves render time and bytes. */
export function frameFor(size: PosterSize, hd = false): Frame {
  const b = BASE[size];
  const u = size === 'og' || hd ? 1 : 0.75;
  return { w: Math.round(b.w * u), h: Math.round(b.h * u), u, layout: b.layout };
}
