'use client';

import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { useSession } from '@/lib/client/hooks';

export function AccountLink() {
  const { user } = useSession();
  const signedIn = user && !user.isAnonymous;
  const label = signedIn ? (user.displayName || user.email || 'Profile') : user ? 'Guest · Save your work' : 'Sign in';
  return (
    <Link href={signedIn || user ? '/profile' : '/login'} className="flex h-9 items-center gap-2 rounded px-2 text-sm text-fg-2 hover:bg-hover hover:text-fg">
      <span aria-hidden className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-hover text-2xs font-medium text-fg">
        {signedIn ? (label[0] ?? '?').toUpperCase() : <UserRound size={14} strokeWidth={1.5} />}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}
