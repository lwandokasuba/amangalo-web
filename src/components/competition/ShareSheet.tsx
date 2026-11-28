'use client';

import dynamic from 'next/dynamic';
import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export interface ShareInfo {
  name: string;
  slug: string;
  joinCode: string;
  format: string;
  /** Pre-rendered plain-text table for groups where link previews don't load. */
  textTable: string;
  canJoin: boolean;
  /** Posters available now (fixtures, results, table, champion). */
  posters: { kind: 'fixtures' | 'results' | 'table' | 'champion'; version: string; alt: string }[];
  venueId: string | null;
}

// The sheet (Radix Dialog, QR code) loads on first open, not with the page.
const SharePanel = dynamic(() => import('./SharePanel'), { ssr: false });

export function ShareButton({ info, open: openProp, onOpenChange }: { info: ShareInfo; open?: boolean; onOpenChange?: (v: boolean) => void }) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = onOpenChange ?? setOpenState;
  const [loaded, setLoaded] = useState(open);
  if (open && !loaded) setLoaded(true);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} onPointerEnter={() => setLoaded(true)} data-shortcut="s">
        <Share2 size={16} strokeWidth={1.5} aria-hidden /> Share
      </Button>
      {loaded ? <SharePanel info={info} open={open} setOpen={setOpen} /> : null}
    </>
  );
}
