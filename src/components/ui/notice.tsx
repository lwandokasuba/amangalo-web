import type { ReactNode } from 'react';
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

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-border-strong p-6">
      <p className="font-medium text-fg">{title}</p>
      {children ? <p className="text-sm text-fg-2">{children}</p> : null}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded bg-hover', className)} />;
}

export function SectionTitle({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 id={id} className="text-2xs font-medium uppercase text-fg-3">{children}</h2>
      {action}
    </div>
  );
}
