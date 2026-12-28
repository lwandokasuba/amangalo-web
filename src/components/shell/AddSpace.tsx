'use client';

import Link from 'next/link';
import { Plus } from 'lucide-react';
import { addableSpaces, type Space } from '@/lib/spaces';

/** "Run a league" / "List your venue" for the spaces a person doesn't have yet. */
export function AddSpaceLinks({ spaces, onPick, className }: { spaces: Space[]; onPick?: () => void; className?: string }) {
  const add = addableSpaces(spaces);
  if (!add.length) return null;
  return (
    <ul aria-label="Add a space" className={className}>
      {add.map((a) => (
        <li key={a.space}>
          <Link href={a.href} onClick={onPick} className="flex min-h-11 items-center gap-3 rounded px-3 text-sm text-fg-2 hover:bg-hover hover:text-fg">
            <Plus size={16} aria-hidden /> {a.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
