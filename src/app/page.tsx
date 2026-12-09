import Link from 'next/link';
import { Plus } from 'lucide-react';
import { CompetitionRows } from '@/components/CompetitionRows';
import { HomePersonal } from '@/components/home/HomePersonal';
import { JoinCodeForm } from '@/components/home/JoinCodeForm';
import { ButtonLink } from '@/components/ui/button';
import { FormatIcon } from '@/components/ui/icons';
import { SectionTitle } from '@/components/ui/notice';
import { FORMAT_DESCRIPTION, FORMAT_LABEL, FORMATS, type StandingRow } from '@/lib/models';
import { listPublicCompetitions, type CompetitionSummary } from '@/server/repo';

export const revalidate = 60;

const DEMO: Pick<StandingRow, 'rank' | 'name' | 'played' | 'gd' | 'points'>[] = [
  { rank: 1, name: 'Kalingalinga Stars', played: 6, gd: 9, points: 16 },
  { rank: 2, name: 'Chawama United', played: 6, gd: 5, points: 13 },
  { rank: 3, name: 'Matero Rangers', played: 6, gd: 2, points: 10 },
  { rank: 4, name: 'Kabwata Eagles', played: 6, gd: -3, points: 7 },
  { rank: 5, name: 'Mtendere FC', played: 6, gd: -13, points: 2 },
];

async function safeList(status: 'live' | 'active') {
  try {
    return (await listPublicCompetitions({ status, limit: 6 })).items;
  } catch (err) {
    console.error('home list failed', err);
    return [] as CompetitionSummary[];
  }
}

export default async function HomePage() {
  const [live, running] = await Promise.all([safeList('live'), safeList('active')]);
  const recent = [...live, ...running.filter((c) => !live.some((l) => l.id === c.id))].slice(0, 6);

  return (
    <>
      <HomePersonal />

      <section className="hero-wash -mx-4 px-4 pb-8 pt-4 lg:-mx-8 lg:px-8 lg:pt-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-center">
          <div className="space-y-5">
            <p className="text-2xs font-medium uppercase tracking-wide text-accent-text">Amangalo · Leagues and court bookings</p>
            <h1 className="text-2xl font-semibold">Run your league from your phone.</h1>
            <p className="max-w-md text-md text-fg-2">
              Tables, brackets and scores your whole WhatsApp group can follow. Free, no app to install, light on data.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <ButtonLink href="/competitions/new" size="lg">
                <Plus size={18} strokeWidth={1.5} aria-hidden /> Create a competition
              </ButtonLink>
            </div>
            <JoinCodeForm />
            <p className="text-xs text-fg-3">No sign-up needed to start. Takes under a minute.</p>
          </div>

          <figure aria-label="Example league table" className="overflow-hidden rounded-md border border-border-strong bg-bg">
            <figcaption className="flex h-9 items-center justify-between border-b border-border bg-surface px-3 text-xs">
              <span className="font-medium text-fg">Sunday 5-a-side</span>
              <span className="inline-flex items-center gap-1.5 text-live"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-live" aria-hidden />Live</span>
            </figcaption>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-2xs uppercase text-fg-3">
                  <th scope="col" className="h-7 w-8 px-3 text-left font-medium">#</th>
                  <th scope="col" className="px-2 text-left font-medium">Team</th>
                  <th scope="col" className="px-2 text-right font-medium">P</th>
                  <th scope="col" className="px-2 text-right font-medium">GD</th>
                  <th scope="col" className="px-3 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody>
                {DEMO.map((r) => (
                  <tr key={r.name} className={r.rank === 3 ? 'border-b border-border bg-accent-soft last:border-0' : 'border-b border-border last:border-0'}>
                    <td className="h-9 px-3 text-fg-3" style={r.rank === 3 ? { boxShadow: 'inset 2px 0 var(--accent)' } : undefined}>{r.rank}</td>
                    <th scope="row" className="truncate px-2 text-left font-medium">{r.name}{r.rank === 3 ? <span className="font-normal text-fg-3"> (you)</span> : null}</th>
                    <td className="px-2 text-right text-fg-2">{r.played}</td>
                    <td className="px-2 text-right text-fg-2">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td className="px-3 text-right font-semibold">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-border px-3 py-2 text-xs text-fg-2">You’re 3 pts behind 2nd.</p>
          </figure>
        </div>
      </section>

      <section className="mt-8">
        <SectionTitle>Four ways to compete</SectionTitle>
        <ul className="-mx-4 grid border-y border-border sm:grid-cols-2 lg:mx-0 lg:rounded-md lg:border">
          {FORMATS.map((f) => (
            <li key={f} className="border-b border-border last:border-0 sm:odd:border-r sm:[&:nth-last-child(-n+2)]:border-b-0">
              <Link href={`/competitions/new?format=${f}`} className="flex h-full items-start gap-3 px-4 py-3 hover:bg-hover">
                <span className="mt-0.5 text-fg-3"><FormatIcon format={f} /></span>
                <span>
                  <span className="block font-medium">{FORMAT_LABEL[f]}</span>
                  <span className="block text-sm text-fg-2">{FORMAT_DESCRIPTION[f]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {recent.length ? (
        <section className="mt-8">
          <SectionTitle action={<Link href="/competitions" className="text-xs text-fg-2 hover:text-fg">Browse all</Link>}>
            {live.length ? 'Live and running' : 'Running now'}
          </SectionTitle>
          <CompetitionRows items={recent} />
        </section>
      ) : null}
    </>
  );
}
