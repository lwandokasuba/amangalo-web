import type { Metadata } from 'next';
import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';

export const metadata: Metadata = { robots: { index: false } };

// Sign-in and sign-up sit outside the app shell, like the landing page: logo only, no sidebar.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex h-14 items-center px-4 lg:px-8">
        <Link href="/" className="rounded" aria-label="Amangalo home">
          <Wordmark />
        </Link>
      </header>
      <main id="main" className="px-4 pb-16 pt-4 lg:pt-10">
        {children}
      </main>
    </>
  );
}
