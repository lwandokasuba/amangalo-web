import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';
import { PhoneHeader, Sidebar, SidebarFooter, TabBar } from './Nav';

/**
 * The signed-in app frame. Server-rendered; the menus inside are small client
 * islands that only show the spaces (Playing, Organising, Venue) a person has.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div data-shell className="lg:flex">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface lg:flex">
          <div className="flex h-12 items-center px-4">
            <Link href="/" className="rounded" aria-label="Amangalo home">
              <Wordmark />
            </Link>
          </div>
          <Sidebar />
          <SidebarFooter />
        </aside>

        <div className="min-w-0 flex-1">
          <PhoneHeader />
          <main id="main" className="mx-auto w-full max-w-[960px] px-4 pb-28 pt-4 lg:px-8 lg:pb-16 lg:pt-6">
            {children}
          </main>
        </div>
      </div>
      <TabBar />
    </>
  );
}
