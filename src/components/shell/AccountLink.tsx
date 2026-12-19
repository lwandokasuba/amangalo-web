'use client';

import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { useSession } from '@/lib/client/hooks';

function useAccount() {
  const { user } = useSession();
  const signedIn = !!user && !user.isAnonymous;
  const label = signedIn ? (user.displayName || user.email || 'Profile') : user ? 'Guest · Save your work' : 'Sign in';
  return { signedIn, label, href: user ? '/profile' : '/login' };
}

function Avatar({ signedIn, label, size }: { signedIn: boolean; label: string; size: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-hover text-2xs font-semibold text-fg" style={{ width: size, height: size }}>
      {signedIn ? (label[0] ?? '?').toUpperCase() : <UserRound size={14} strokeWidth={1.75} />}
    </span>
  );
}

/** Desktop sidebar footer. */
export function AccountLink() {
  const a = useAccount();
  return (
    <Link href={a.href} className="flex h-10 items-center gap-2 rounded px-2 text-sm text-fg-2 hover:bg-hover hover:text-fg">
      <Avatar signedIn={a.signedIn} label={a.label} size={24} />
      <span className="truncate">{a.label}</span>
    </Link>
  );
}

/** Phone top bar: the account, as a 44px target. */
export function AccountButton() {
  const a = useAccount();
  return (
    <Link href={a.href} aria-label={a.label} className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full">
      <Avatar signedIn={a.signedIn} label={a.label} size={28} />
    </Link>
  );
}
