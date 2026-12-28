import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { CompetitionRows } from '@/components/CompetitionRows';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState, Notice } from '@/components/ui/notice';
import { SegmentedLinks } from '@/components/ui/segmented';
import { cn } from '@/lib/cn';
import { FORMAT_LABEL, FORMATS, type Format } from '@/lib/models';
import { listPublicCompetitions } from '@/server/repo';

export const metadata: Metadata = { title: 'Browse competitions' };

type Props = { searchParams: { q?: string; format?: string; status?: string; cursor?: string } };

export default async function BrowsePage({ searchParams }: Props) {
  const format = FORMATS.includes(searchParams.format as Format) ? (searchParams.format as Format) : undefined;
  const status = ['live', 'active', 'completed'].includes(searchParams.status ?? '') ? (searchParams.status as 'live' | 'active' | 'completed') : undefined;
  const q = searchParams.q?.trim().slice(0, 40) || undefined;
  const cursor = Number(searchParams.cursor) || undefined;

  let result: Awaited<ReturnType<typeof listPublicCompetitions>> = { items: [], nextCursor: null };
  let failed = false;
  try {
    result = await listPublicCompetitions({ q, format, status, cursor });
  } catch (err) {
    console.error(err);
    failed = true;
  }

  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { q, format, status, ...patch };
    Object.entries(next).forEach(([k, v]) => { if (v) p.set(k, v); });
    const s = p.toString();
    return `/competitions${s ? `?${s}` : ''}`;
  };

  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold tracking-tight">Competitions</h1>
      <form action="/competitions" className="relative">
        <Search size={16} strokeWidth={1.5} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
        <label htmlFor="q" className="sr-only">Search competitions</label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search by name"
          className="h-12 w-full rounded border border-border-control bg-transparent pl-9 pr-3 text-md placeholder:text-fg-3 focus:border-accent focus:outline-none focus:shadow-glow lg:h-10"
        />
        {format ? <input type="hidden" name="format" value={format} /> : null}
        {status ? <input type="hidden" name="status" value={status} /> : null}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Format" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {[{ key: undefined, label: 'All' }, ...FORMATS.map((f) => ({ key: f, label: FORMAT_LABEL[f] }))].map((f) => (
            <Link
              key={f.label}
              href={href({ format: f.key, cursor: undefined })}
              aria-current={format === f.key ? 'page' : undefined}
              className={cn('inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-sm lg:h-7 lg:text-xs', format === f.key ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong text-fg-2 hover:text-fg')}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <SegmentedLinks
          label="Status"
          items={[
            { href: href({ status: undefined }), label: 'All', active: !status },
            { href: href({ status: 'live' }), label: 'Live', active: status === 'live' },
            { href: href({ status: 'active' }), label: 'Running', active: status === 'active' },
            { href: href({ status: 'completed' }), label: 'Finished', active: status === 'completed' },
          ]}
        />
      </div>

      {failed ? <Notice tone="error" title="Couldn’t load competitions">Check your connection and try again.</Notice> : null}

      {result.items.length ? (
        <CompetitionRows items={result.items} />
      ) : !failed ? (
        <EmptyState title={q ? `Nothing matches “${q}”.` : 'No competitions match.'} action={<ButtonLink href="/competitions/new">Start the first one</ButtonLink>}>
          Public competitions show up here as soon as they’re created.
        </EmptyState>
      ) : null}

      {result.nextCursor ? (
        <div className="flex justify-center">
          <ButtonLink href={href({ cursor: String(result.nextCursor) })} variant="secondary">Older competitions</ButtonLink>
        </div>
      ) : null}
    </div>
  );
}
