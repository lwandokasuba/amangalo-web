'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Compass, Home, LayoutList, MapPin, UserRound } from 'lucide-react';
import { cn } from '@/lib/cn';
import { getFollows, type LocalFollow } from '@/lib/client/storage';

const ITEMS = [
  { href: '/', label: 'Home', icon: Home, key: 'h' },
  { href: '/competitions', label: 'Browse', icon: Compass, key: 'b' },
  { href: '/venues', label: 'Venues', icon: MapPin, key: 'v' },
  { href: '/dashboard', label: 'Yours', icon: LayoutList, key: 'y' },
];

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  if (href === '/competitions') return pathname === '/competitions';
  if (href === '/venues') return pathname.startsWith('/venues') || pathname.startsWith('/v/') || pathname.startsWith('/b/');
  return pathname.startsWith(href);
}

export function PrimaryNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="px-2">
      {ITEMS.map(({ href, label, icon: Icon, key }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href) ? 'page' : undefined}
          className={cn(
            'group flex h-8 items-center gap-2 rounded px-2 text-sm text-fg-2 transition-colors hover:bg-hover hover:text-fg',
            isActive(pathname, href) && 'bg-hover font-medium text-fg',
          )}
        >
          <Icon size={16} strokeWidth={1.5} aria-hidden className="text-fg-3 group-hover:text-fg-2" />
          {label}
          <kbd className="ml-auto hidden font-sans text-2xs text-fg-3 group-hover:inline">G {key.toUpperCase()}</kbd>
        </Link>
      ))}
    </nav>
  );
}

export function useLocalFollows() {
  const [follows, setFollows] = useState<LocalFollow[]>([]);
  useEffect(() => {
    const load = () => setFollows(getFollows());
    load();
    window.addEventListener('ama:follows', load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener('ama:follows', load);
      window.removeEventListener('storage', load);
    };
  }, []);
  return follows;
}

export function FollowingNav() {
  const follows = useLocalFollows();
  const pathname = usePathname();
  if (!follows.length) return null;
  return (
    <nav aria-label="Following" className="mt-4 min-h-0 flex-1 overflow-y-auto px-2">
      <p className="px-2 pb-1 text-2xs font-medium uppercase text-fg-3">Following</p>
      {follows.slice(0, 12).map((f) => {
        const href = `/competitions/${f.slug}`;
        const active = pathname.startsWith(href);
        return (
          <Link
            key={f.id}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn('flex h-8 items-center gap-2 rounded px-2 text-sm text-fg-2 hover:bg-hover hover:text-fg', active && 'bg-hover text-fg')}
          >
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-fg-3" />
            <span className="truncate">{f.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function TabBar() {
  const pathname = usePathname();
  const items = [...ITEMS, { href: '/profile', label: 'Profile', icon: UserRound, key: 'p' }];
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === '/profile' ? pathname.startsWith('/profile') || pathname === '/login' || pathname === '/register' : isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn('flex h-14 flex-col items-center justify-center gap-0.5 text-2xs normal-case tracking-normal text-fg-3', active && 'text-fg')}
          >
            <Icon size={20} strokeWidth={1.5} aria-hidden className={active ? 'text-accent' : undefined} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
