import Link from 'next/link';
import { cn } from '@/lib/cn';

/** Link-based segmented control: works without JavaScript. */
export function SegmentedLinks({ items, label }: {
  items: { href: string; label: string; active: boolean }[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="inline-flex rounded border border-border-strong p-0.5">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? 'page' : undefined}
          className={cn(
            'inline-flex h-10 items-center rounded-sm px-3 text-sm text-fg-2 transition-colors hover:text-fg lg:h-7',
            item.active && 'bg-hover font-medium text-fg',
          )}
          scroll={false}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Link-based tab strip with a gold underline. Server-rendered; no JS needed. */
export function TabLinks({ items, label }: {
  items: { href: string; label: string; active: boolean; count?: number }[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="scrollbar-none -mx-4 flex overflow-x-auto border-b border-border px-4 lg:mx-0 lg:px-0">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          scroll={false}
          aria-current={item.active ? 'page' : undefined}
          className={cn(
            'relative inline-flex h-12 shrink-0 items-center gap-1.5 px-3 text-base text-fg-2 transition-colors hover:text-fg lg:h-10 lg:text-sm',
            item.active && 'font-medium text-fg after:absolute after:inset-x-3 after:bottom-[-1px] after:h-0.5 after:bg-accent',
          )}
        >
          {item.label}
          {item.count ? <span className="rounded-full bg-hover px-1.5 text-2xs text-fg-2">{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
