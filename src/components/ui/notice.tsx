import { useId, type ReactNode } from 'react';
import { LOGO_GLYPHS } from '@/components/brand/logoArt';
import { cn } from '@/lib/cn';

export function Notice({ tone = 'neutral', title, children, action, className }: {
  tone?: 'neutral' | 'error' | 'success' | 'accent';
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: 'border-border-strong',
    error: 'border-live/50',
    success: 'border-success/50',
    accent: 'border-accent/50 bg-accent-soft',
  };
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-md border p-3 text-sm', tones[tone], className)}>
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium text-fg">{title}</p> : null}
        {children ? <div className="text-fg-2">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/**
 * Empty, but never a dead end: what this place is for, why it is empty, and the one thing to do next.
 * The mark is the logo's 2×2 grid with its last slot still open, drawn dashed like a free court slot.
 */
export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-4 rounded-md border border-dashed border-border-strong p-5', className)}>
      <EmptyMark />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <p className="font-medium text-fg">{title}</p>
        {children ? <div className="text-sm text-fg-2">{children}</div> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}

function EmptyMark() {
  const id = useId().replace(/:/g, '');
  const glyphs = ['basketball', 'tennis', 'football'] as const;
  return (
    <svg viewBox="0 0 54 54" aria-hidden className="h-9 w-9 shrink-0 text-fg-3">
      {glyphs.map((g, i) => (
        <g key={g} transform={`translate(${i % 2 ? 41 : 13} ${i < 2 ? 13 : 41}) scale(0.9)`}>{LOGO_GLYPHS[g](`${id}${g}`)}</g>
      ))}
      <circle cx="41" cy="41" r="10" fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="3 3" />
    </svg>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded bg-hover', className)} />;
}

export function SectionTitle({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 id={id} className="text-sm font-semibold text-fg">{children}</h2>
      {action}
    </div>
  );
}
