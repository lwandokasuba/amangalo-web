'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { compPosterUrl, matchPosterUrl, type CompPosterKind } from '@/lib/poster/model';
import type { PosterTarget } from './PosterSheet';

// The sheet (canvas compositing, share) loads on first open, not with the page.
const PosterSheet = dynamic(() => import('./PosterSheet').then((m) => m.PosterSheet), { ssr: false });

export const COMP_POSTER_LABEL: Record<CompPosterKind, string> = {
  fixtures: 'Fixtures', results: 'Results', table: 'Table', champion: 'Champions',
};

export function matchPosterTarget(p: {
  slug: string; matchId: string; kind: 'matchday' | 'fulltime'; version: string; alt: string; name: string; venueId: string | null; home: string; away: string; score?: string;
}): PosterTarget {
  const link = typeof window !== 'undefined' ? `${window.location.origin}/competitions/${p.slug}/matches/${p.matchId}` : '';
  return {
    title: p.kind === 'fulltime' ? 'Full-time poster' : 'Matchday poster',
    url: (q) => matchPosterUrl(p.slug, p.matchId, q),
    version: p.version,
    alt: p.alt,
    shareText: p.kind === 'fulltime' ? `FT: ${p.home} ${p.score ?? ''} ${p.away} · ${p.name} ${link}` : `Matchday: ${p.home} v ${p.away} · ${p.name} ${link}`,
    fileName: `${p.home}-v-${p.away}-${p.kind}`,
    venueId: p.venueId,
    analytics: p.kind,
  };
}

export function compPosterTarget(p: { slug: string; joinCode: string; name: string; kind: CompPosterKind; version: string; alt: string; venueId: string | null }): PosterTarget {
  const link = typeof window !== 'undefined' ? `${window.location.origin}/c/${p.joinCode}` : '';
  return {
    title: `${COMP_POSTER_LABEL[p.kind]} poster`,
    url: (q) => compPosterUrl(p.slug, p.kind, q),
    version: p.version,
    alt: p.alt,
    shareText: `${p.name}: ${COMP_POSTER_LABEL[p.kind].toLowerCase()} ${link}`,
    fileName: `${p.name}-${p.kind}`,
    venueId: p.venueId,
    analytics: p.kind,
  };
}

export function PosterButton({ target, label, variant = 'secondary', size, className, open: openProp, onOpenChange }: {
  target: PosterTarget; label: string; variant?: 'primary' | 'secondary' | 'ghost'; size?: 'sm' | 'md' | 'lg'; className?: string;
  open?: boolean; onOpenChange?: (o: boolean) => void;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = onOpenChange ?? setOpenState;
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        <ImageIcon size={16} strokeWidth={1.5} aria-hidden /> {label}
      </Button>
      {open ? <PosterSheet target={target} open={open} onOpenChange={setOpen} /> : null}
    </>
  );
}
