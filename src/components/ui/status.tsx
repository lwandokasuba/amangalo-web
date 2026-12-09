import type { ReactNode } from 'react';
import type { CompetitionStatus, MatchStatus } from '@/lib/models';
import { cn } from '@/lib/cn';

type Tone = 'neutral' | 'accent' | 'live' | 'success' | 'warning' | 'info';

const toneText: Record<Tone, string> = {
  neutral: 'text-fg-2',
  accent: 'text-accent-text',
  live: 'text-live',
  success: 'text-success',
  warning: 'text-warning',
  info: 'text-info',
};
const toneDot: Record<Tone, string> = {
  neutral: 'bg-fg-3',
  accent: 'bg-accent',
  live: 'bg-live animate-pulse-dot',
  success: 'bg-success',
  warning: 'bg-warning',
  info: 'bg-info',
};

export function Dot({ tone = 'neutral', className, hollow }: { tone?: Tone; className?: string; hollow?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block h-2 w-2 shrink-0 rounded-full',
        hollow ? 'border border-fg-3 bg-transparent' : toneDot[tone],
        className,
      )}
    />
  );
}

export function Pill({ tone = 'neutral', dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-5 items-center gap-1.5 rounded-full border border-border-strong px-2 text-xs font-medium', toneText[tone], className)}>
      {dot ? <Dot tone={tone} /> : null}
      {children}
    </span>
  );
}

export function CompetitionStatusPill({ status, live }: { status: CompetitionStatus; live?: number }) {
  if (status === 'active' && live) return <Pill tone="live" dot>Live</Pill>;
  if (status === 'active') return <Pill tone="success" dot>Running</Pill>;
  if (status === 'completed') return <Pill tone="accent" dot>Finished</Pill>;
  return <Pill dot>Draft</Pill>;
}

/** Match "workflow state" dot, always paired with a text label for screen readers. */
export function MatchStatusDot({ status }: { status: MatchStatus }) {
  const label: Record<MatchStatus, string> = {
    pending: 'Waiting for players',
    scheduled: 'Scheduled',
    live: 'Live',
    reported: 'Reported, awaiting confirmation',
    disputed: 'Disputed',
    confirmed: 'Final',
    bye: 'Bye',
    void: 'Not played',
  };
  let dot: ReactNode;
  switch (status) {
    case 'live': dot = <Dot tone="live" />; break;
    case 'reported': dot = <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full border border-accent" style={{ background: 'linear-gradient(90deg, var(--accent) 50%, transparent 50%)' }} />; break;
    case 'disputed': dot = <Dot tone="warning" />; break;
    case 'confirmed': dot = <Dot tone="success" />; break;
    default: dot = <Dot hollow />;
  }
  return (
    <span className="inline-flex items-center" title={label[status]}>
      {dot}
      <span className="sr-only">{label[status]}</span>
    </span>
  );
}
