import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { FormatIcon } from '@/components/ui/icons';
import { SectionTitle } from '@/components/ui/notice';
import { CompetitionStatusPill } from '@/components/ui/status';
import type { DashboardItem } from '@/server/service';

export const ROW = 'flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 hover:bg-hover lg:min-h-11 lg:px-3';
export const LIST = '-mx-4 border-y border-border lg:mx-0 lg:rounded-md lg:border';

const ROLE_LABEL: Record<DashboardItem['role'], string> = { owner: 'Owner', admin: 'Co-organiser', player: 'Playing' };

/** A titled list of competitions; organisers land on the manage page when something needs checking. */
export function CompetitionList({ title, items }: { title: string; items: DashboardItem[] }) {
  if (!items.length) return null;
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <ul className={LIST}>
        {items.map((c) => (
          <li key={c.id}>
            <Link href={c.role !== 'player' && c.attentionCount ? `/competitions/${c.slug}/manage` : `/competitions/${c.slug}`} data-row className={ROW}>
              <span className="text-fg-3"><FormatIcon format={c.format} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-fg-3">{ROLE_LABEL[c.role]} · {c.participantCount} players</span>
              </span>
              {c.attentionCount ? <span className="rounded-full bg-warning/15 px-2 text-2xs font-semibold text-warning">{c.attentionCount} to check</span> : null}
              <CompetitionStatusPill status={c.status} live={c.liveCount} />
              <ChevronRight size={16} strokeWidth={1.5} className="text-fg-3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
