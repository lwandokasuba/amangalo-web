'use client';

import type { ReactNode } from 'react';
import { useSignedIn } from '@/lib/client/hooks';

/** Server-rendered children shown only to members signed in with an account. */
export function SignedIn({ children }: { children: ReactNode }) {
  return useSignedIn() ? <>{children}</> : null;
}

/** Server-rendered children shown to visitors and guests. */
export function SignedOut({ children }: { children: ReactNode }) {
  return useSignedIn() ? null : <>{children}</>;
}
