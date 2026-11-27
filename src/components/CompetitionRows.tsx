import Link from 'next/link';
import { ChevronRight, Users } from 'lucide-react';
import { FormatIcon } from '@/components/ui/icons';
import { CompetitionStatusPill } from '@/components/ui/status';
import { FORMAT_LABEL } from '@/lib/models';
import type { CompetitionSummary } from '@/server/repo';

/** Dense list rows with hairline separators (Linear-style issue list). */
export function CompetitionRows({ items }: { items: CompetitionSummary[] }) {
  return (
    <ul className="-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            href={`/competitions/${c.slug}`}
            data-row
            className="flex min-h-12 items-center gap-3 border-b border-border px-4 outline-none hover:bg-hover focus-visible:bg-hover lg:min-h-10 lg:px-3"
          >
            <span className="text-fg-3"><FormatIcon format={c.format} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block truncate text-xs text-fg-3 lg:hidden">{FORMAT_LABEL[c.format]} · {c.participantCount} players{c.championName ? ` · 🏆 ${c.championName}` : ''}</span>
            </span>
            <span className="hidden text-xs text-fg-3 lg:inline">{FORMAT_LABEL[c.format]}</span>
            <span className="hidden items-center gap-1 text-xs text-fg-3 tnum lg:inline-flex"><Users size={12} strokeWidth={1.5} aria-hidden />{c.participantCount}</span>
            <CompetitionStatusPill status={c.status} live={c.liveCount} />
            <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3 lg:hidden" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
