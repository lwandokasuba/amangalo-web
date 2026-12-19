'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { Sheet } from '@/components/ui/sheet';
import { cn } from '@/lib/cn';
import { SPACE_LABEL, spaceHome, type Space, type SpaceVenue } from '@/lib/spaces';
import { AddSpaceLinks } from './AddSpace';

const row = 'flex min-h-12 items-center gap-3 rounded px-3 text-md hover:bg-hover';

/** Phone space switch: the spaces this person has, then the ones they can add. Loaded on first tap. */
export default function SpaceSheet({ open, onOpenChange, spaces, venues, current }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaces: Space[];
  venues: SpaceVenue[];
  current: Space;
}) {
  const close = () => onOpenChange(false);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Switch space">
      <ul className="-mx-1 space-y-0.5">
        {spaces.map((s) => (
          <li key={s}>
            <Link href={spaceHome(s, venues)} onClick={close} aria-current={s === current ? 'page' : undefined} className={cn(row, s === current && 'font-semibold')}>
              <span className="flex-1">{SPACE_LABEL[s]}</span>
              {s === 'venue' && venues.length > 1 ? <span className="text-sm text-fg-3">{venues.length} venues</span> : null}
              {s === current ? <Check size={18} aria-hidden className="text-accent-text" /> : null}
            </Link>
          </li>
        ))}
      </ul>
      <AddSpaceLinks spaces={spaces} onPick={close} className="mt-3 border-t border-border pt-3" />
    </Sheet>
  );
}
