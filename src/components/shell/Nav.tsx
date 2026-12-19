'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChevronDown, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useLocalFollows } from '@/lib/client/follows';
import { isActive, navFor, SPACE_LABEL, type NavItem, type Space, type SpaceVenue } from '@/lib/spaces';
import { Wordmark } from '@/components/brand/Wordmark';
import { NAV_ICON } from './navIcons';
import { useShell } from './useShell';
import { AccountButton, AccountLink } from './AccountLink';
import { AddSpaceLinks } from './AddSpace';

const SpaceSheet = dynamic(() => import('./SpaceSheet'), { ssr: false });

const sideItem = 'group flex h-9 items-center gap-2.5 rounded px-2 text-sm text-fg-2 transition-colors hover:bg-hover hover:text-fg';

function SideLink({ item, pathname, badge }: { item: NavItem; pathname: string; badge?: number }) {
  const Icon = NAV_ICON[item.icon];
  const active = isActive(pathname, item);
  return (
    <Link href={item.href} aria-current={active ? 'page' : undefined} className={cn(sideItem, active && 'bg-hover font-medium text-fg')}>
      <Icon size={16} strokeWidth={1.75} aria-hidden className={active ? 'text-accent-text' : 'text-fg-3 group-hover:text-fg-2'} />
      <span className="truncate">{item.label}</span>
      {badge ? <span className="ml-auto rounded-full bg-warning/15 px-1.5 text-2xs font-semibold text-warning tnum">{badge}</span> : null}
    </Link>
  );
}

/** Switches venue and keeps the same tab (Today stays Today). */
function VenuePicker({ venues, venue, pathname }: { venues: SpaceVenue[]; venue: SpaceVenue; pathname: string }) {
  const router = useRouter();
  const tab = /^\/venues\/[^/]+\/([^/]+)/.exec(pathname)?.[1] ?? 'desk';
  return (
    <div className="mb-1 space-y-0.5">
      <label className="relative block">
        <span className="sr-only">Venue</span>
        <select
          value={venue.slug}
          onChange={(e) => router.push(`/venues/${e.target.value}/${tab}`)}
          className="h-9 w-full appearance-none truncate rounded border border-border-strong bg-transparent pl-2 pr-7 text-sm font-medium text-fg focus:border-accent focus:outline-none"
        >
          {venues.map((v) => <option key={v.id} value={v.slug}>{v.name}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-fg-3" />
      </label>
      <SideLink item={{ href: '/venues/all', label: 'All venues', icon: 'venues', exact: true }} pathname={pathname} />
    </div>
  );
}

function SpaceSection({ space, solo, venues, venue, pathname, toCheck }: { space: Space; solo: boolean; venues: SpaceVenue[]; venue: SpaceVenue | null; pathname: string; toCheck: number }) {
  const items = navFor(space, venue);
  return (
    <section aria-label={SPACE_LABEL[space]} className="space-y-0.5">
      {solo ? null : <h2 className="px-2 pb-1 pt-3 text-2xs font-semibold uppercase text-fg-3">{SPACE_LABEL[space]}</h2>}
      {space === 'venue' && venue && venues.length > 1 ? <VenuePicker venues={venues} venue={venue} pathname={pathname} /> : null}
      {space === 'venue' && venue && venues.length === 1 ? <p className="truncate px-2 pb-1 text-sm font-medium">{venue.name}</p> : null}
      {items.map((i) => <SideLink key={i.href} item={i} pathname={pathname} badge={space === 'organising' && i.icon === 'list' ? toCheck : undefined} />)}
      {space === 'playing' ? <FollowingLinks pathname={pathname} /> : null}
    </section>
  );
}

function FollowingLinks({ pathname }: { pathname: string }) {
  const follows = useLocalFollows();
  if (!follows.length) return null;
  return (
    <ul aria-label="Followed competitions" className="ml-4 border-l border-border pl-2">
      {follows.slice(0, 8).map((f) => {
        const href = `/competitions/${f.slug}`;
        const active = pathname.startsWith(href);
        return (
          <li key={f.id}>
            <Link href={href} aria-current={active ? 'page' : undefined} className={cn('flex h-8 items-center rounded px-2 text-xs text-fg-2 hover:bg-hover hover:text-fg', active && 'bg-hover text-fg')}>
              <span className="truncate">{f.name}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Desktop: one sidebar with a section for each space the person has (no headings when there is only one). */
export function Sidebar() {
  const { pathname, info, venue } = useShell();
  const solo = info.spaces.length === 1;
  return (
    <nav aria-label="Main" className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-4">
      {info.spaces.map((s) => <SpaceSection key={s} space={s} solo={solo} venues={info.venues} venue={venue} pathname={pathname} toCheck={info.toCheck} />)}
    </nav>
  );
}

/** Phone top bar: the space switch (only with two or more spaces) and the account button. */
export function PhoneHeader() {
  const { info, space } = useShell();
  const [open, setOpen] = useState(false);
  const multi = info.spaces.length > 1;
  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-border bg-bg px-4 lg:hidden">
      {multi ? (
        <button type="button" onClick={() => setOpen(true)} className="-ml-2 inline-flex h-11 items-center gap-1.5 rounded px-2 font-display text-md font-bold" aria-haspopup="dialog">
          <LayoutGrid size={16} strokeWidth={1.75} aria-hidden className="text-accent-text" />
          {SPACE_LABEL[space]}
          <ChevronDown size={14} aria-hidden className="text-fg-3" />
        </button>
      ) : (
        <Link href="/" aria-label="Amangalo home"><Wordmark /></Link>
      )}
      <AccountButton />
      {open ? <SpaceSheet open={open} onOpenChange={setOpen} spaces={info.spaces} venues={info.venues} current={space} /> : null}
    </header>
  );
}

/** Phone bottom tabs for the space in view. */
export function TabBar() {
  const { pathname, items } = useShell();
  if (!items.length) return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid border-t border-border bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const Icon = NAV_ICON[item.icon];
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn('flex h-14 flex-col items-center justify-center gap-0.5 text-2xs normal-case tracking-normal text-fg-3', active && 'font-semibold text-fg')}
          >
            <Icon size={20} strokeWidth={1.75} aria-hidden className={active ? 'text-accent-text' : undefined} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Desktop sidebar footer: "Add a space" for what the person doesn't have yet, then the account. */
export function SidebarFooter() {
  const { info } = useShell();
  return (
    <div className="mt-auto border-t border-border p-2">
      <AddSpaceLinks spaces={info.spaces} />
      <AccountLink />
    </div>
  );
}
