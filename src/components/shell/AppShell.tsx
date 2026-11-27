import Link from 'next/link';
import { Plus } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { Logo } from '@/components/ui/icons';
import { ClientChrome } from './ClientChrome';
import { FollowingNav, PrimaryNav, TabBar } from './Nav';
import { AccountLink } from './AccountLink';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-elevated focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="lg:flex">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface lg:flex">
          <div className="flex h-11 items-center gap-2 px-4">
            <Link href="/" className="flex items-center gap-2 rounded font-semibold">
              <Logo />
              <span>Amangalo</span>
            </Link>
          </div>
          <div className="px-3 pb-2">
            <ButtonLink href="/competitions/new" size="sm" className="w-full justify-start" data-shortcut="c">
              <Plus size={16} strokeWidth={1.5} aria-hidden /> Create
              <kbd className="ml-auto font-sans text-2xs opacity-70">C</kbd>
            </ButtonLink>
          </div>
          <PrimaryNav />
          <FollowingNav />
          <div className="mt-auto border-t border-border p-2">
            <AccountLink />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-border bg-bg/95 px-4 backdrop-blur lg:hidden">
            <Link href="/" className="flex items-center gap-2 font-semibold">
              <Logo />
              <span>Amangalo</span>
            </Link>
            <ButtonLink href="/competitions/new" size="sm" aria-label="Create a competition">
              <Plus size={16} strokeWidth={1.5} aria-hidden /> Create
            </ButtonLink>
          </header>
          <main id="main" className="mx-auto w-full max-w-[960px] px-4 pb-28 pt-4 lg:px-8 lg:pb-16 lg:pt-6">
            {children}
          </main>
        </div>
      </div>
      <TabBar />
      <ClientChrome />
    </>
  );
}
