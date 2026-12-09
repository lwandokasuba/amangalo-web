import {
  CircleDot, Crown, Dices, Gamepad2, Hand, School, Trophy, Volleyball, ListOrdered, Network, GitFork, Table2,
} from 'lucide-react';
import type { Format } from '@/lib/models';
import type { Template } from '@/lib/templates';

const S = { size: 16, strokeWidth: 1.5 } as const;

export function FormatIcon({ format, size = 16 }: { format: Format; size?: number }) {
  const p = { ...S, size, 'aria-hidden': true } as const;
  switch (format) {
    case 'round_robin': return <Table2 {...p} />;
    case 'single_elim': return <Network {...p} className="rotate-90" />;
    case 'double_elim': return <GitFork {...p} className="rotate-90" />;
    default: return <ListOrdered {...p} />;
  }
}

export function TemplateIcon({ icon }: { icon: Template['icon'] }) {
  const p = { ...S, 'aria-hidden': true } as const;
  switch (icon) {
    case 'football': return <Volleyball {...p} />;
    case 'school': return <School {...p} />;
    case 'trophy': return <Trophy {...p} />;
    case 'circle': return <CircleDot {...p} />;
    case 'gamepad': return <Gamepad2 {...p} />;
    case 'crown': return <Crown {...p} />;
    case 'hand': return <Hand {...p} />;
    default: return <Dices {...p} />;
  }
}

export function Logo({ className }: { className?: string }) {
  // Amangalo mark: a gold bracket glyph. Original artwork, inline SVG (no image request).
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" className={className} aria-hidden>
      <rect width="24" height="24" rx="6" fill="var(--accent)" />
      <path d="M6 7h4v4h4M6 17h4v-4M14 11v2h4" stroke="var(--accent-fg)" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
