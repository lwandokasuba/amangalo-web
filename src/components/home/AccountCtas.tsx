'use client';

import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { useSession } from '@/lib/client/hooks';

/** Sign-up calls to action for visitors; signed-in members get a way into their own competitions instead. */
export function AccountCtas({ variant }: { variant: 'hero' | 'band' | 'footer' }) {
  const { user } = useSession();
  const signedIn = !!user && !user.isAnonymous;

  if (variant === 'footer') {
    return signedIn ? null : <Link href="/login" className="hover:text-fg">Sign in</Link>;
  }
  if (signedIn) {
    return variant === 'hero'
      ? <ButtonLink href="/competitions/new" size="lg">Create a competition</ButtonLink>
      : <ButtonLink href="/dashboard" size="lg">Go to your competitions</ButtonLink>;
  }
  return (
    <>
      <ButtonLink href="/register" size="lg">Create a free account</ButtonLink>
      {variant === 'band' ? <ButtonLink href="/login" size="lg" variant="ghost">Sign in</ButtonLink> : null}
    </>
  );
}
