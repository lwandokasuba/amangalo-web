import type { Metadata } from 'next';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, CalendarCheck, MessageCircle, Radio, Signal, Smartphone, Trophy, Wallet } from 'lucide-react';
import { SignedIn, SignedOut } from '@/components/auth/SignedIn';
import { Wordmark } from '@/components/brand/Wordmark';
import { CompetitionRows } from '@/components/CompetitionRows';
import { HomePersonal } from '@/components/home/HomePersonal';
import { JoinCodeForm } from '@/components/home/JoinCodeForm';
import { CtaDecor, HeroBackdrop, HeroBalls, VenueBackdrop } from '@/components/home/LandingDecor';
import { LeagueTableMock, LiveScoreMock, SlotGridMock } from '@/components/home/LandingMocks';
import { Parallax } from '@/components/home/Parallax';
import { ButtonLink } from '@/components/ui/button';
import { FormatIcon } from '@/components/ui/icons';
import { SectionTitle } from '@/components/ui/notice';
import { FORMAT_DESCRIPTION, FORMAT_LABEL, FORMATS } from '@/lib/models';
import { listPublicCompetitions, type CompetitionSummary } from '@/server/repo';

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: 'Amangalo · Leagues, live scores and court bookings in Zambia' },
  description: 'Run leagues and tournaments from your phone, follow live scores, and book futsal and basketball courts near you. Free, no app to install, light on data.',
};

const PILLARS: { icon: LucideIcon; title: string; body: string; href: string; cta: string }[] = [
  {
    icon: Trophy,
    title: 'Leagues and tournaments',
    body: 'League, knockout, double elimination or leaderboard. Paste the team names and the fixtures, table and bracket build themselves.',
    href: '/competitions/new',
    cta: 'Start a competition',
  },
  {
    icon: Radio,
    title: 'Live scores',
    body: 'Organisers tap + and −, and everyone with the link sees the score change as it happens. Players report results and opponents confirm them.',
    href: '/competitions',
    cta: 'See what’s on',
  },
  {
    icon: CalendarCheck,
    title: 'Court booking',
    body: 'See free slots and prices at courts near you, request a booking with just your name and phone, and pay the deposit by mobile money.',
    href: '/venues',
    cta: 'Find a court',
  },
];

const LOCAL: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Signal, title: 'Light on data', body: 'Pages load fast on 3G, and Lite mode switches on with your phone’s data saver.' },
  { icon: Smartphone, title: 'Works on any phone', body: 'Nothing to install. Open the link, or add Amangalo to your home screen.' },
  { icon: Wallet, title: 'Mobile money', body: 'Deposits by MTN, Airtel or Zamtel go straight to the venue. No commission.' },
  { icon: MessageCircle, title: 'Made for WhatsApp', body: 'Share a link, a 6-letter join code or a QR, or copy the table as text.' },
];

const STEPS = [
  { title: 'Create', body: 'Pick a format and paste your teams or players. It takes under a minute.' },
  { title: 'Share', body: 'Drop the link or join code in your WhatsApp group.' },
  { title: 'Play', body: 'Enter scores as you go. The table and bracket update for everyone.' },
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

      <section aria-labelledby="hero-title" className="-mx-4 lg:-mx-8">
        <Parallax className="hero-wash relative overflow-hidden px-4 pb-10 pt-4 lg:px-8 lg:pt-10">
          <HeroBackdrop />
          <div className="relative grid gap-8 lg:grid-cols-[1fr_360px] lg:items-center">
            <div className="space-y-5">
              <p className="text-2xs font-medium uppercase tracking-wide text-accent-text">Amangalo · Made in Zambia · Free to use</p>
              <h1 id="hero-title" className="text-2xl font-semibold">Leagues, live scores and court bookings in one place.</h1>
              <p className="max-w-md text-md text-fg-2">
                Run your league or tournament from your phone, follow scores as they happen, and book a futsal or basketball court near you. No app to install, light on data.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <SignedOut><ButtonLink href="/register" size="lg">Create a free account</ButtonLink></SignedOut>
                <SignedIn><ButtonLink href="/competitions/new" size="lg">Create a competition</ButtonLink></SignedIn>
                <ButtonLink href="/competitions" size="lg" variant="secondary">Browse competitions</ButtonLink>
                <ButtonLink href="/venues" size="lg" variant="secondary">Book a court</ButtonLink>
              </div>
              <JoinCodeForm />
              <p className="text-xs text-fg-3">
                Or <Link href="/competitions/new" className="text-fg-2 underline underline-offset-2 hover:text-fg">start a competition as a guest</Link>. No sign-up needed.
              </p>
            </div>
            <div className="relative">
              <HeroBalls />
              {/* The cards run slightly ahead of the scroll, the balls behind them lag: three depths in all. */}
              <div className="relative space-y-3">
                <div data-drift={-0.03}><LiveScoreMock /></div>
                <div data-drift={-0.01}><LeagueTableMock /></div>
              </div>
            </div>
          </div>
        </Parallax>
      </section>

      <section aria-labelledby="pillars-title" className="mt-4">
        <h2 id="pillars-title" className="sr-only">What you can do on Amangalo</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {PILLARS.map(({ icon: Icon, title, body, href, cta }) => (
            <li key={title} className="flex flex-col rounded-md border border-border bg-surface p-4">
              <Icon size={20} strokeWidth={1.5} className="text-accent-text" aria-hidden />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 flex-1 text-sm text-fg-2">{body}</p>
              <Link href={href} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-fg hover:text-accent-text">
                {cta} <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-title" className="mt-12">
        <SectionTitle id="steps-title">How it works</SectionTitle>
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3 border-t border-border pt-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-text">{i + 1}</span>
              <span>
                <span className="block font-medium">{s.title}</span>
                <span className="block text-sm text-fg-2">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="formats-title" className="mt-12">
        <SectionTitle id="formats-title">Four ways to compete</SectionTitle>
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

      <section aria-labelledby="venues-title" className="mt-12">
        <Parallax className="relative overflow-hidden rounded-md border border-border bg-surface p-4 lg:p-6">
          <VenueBackdrop />
          <div className="relative grid gap-6 lg:grid-cols-[1fr_340px] lg:items-center">
            <div className="space-y-3">
              <p className="text-2xs font-medium uppercase tracking-wide text-accent-text">For venue owners</p>
              <h2 id="venues-title" className="text-xl font-semibold">Run a futsal court, basketball court or sports centre?</h2>
              <p className="text-sm text-fg-2">
                List your venue in under a minute. Players see your free slots and prices live, and you take bookings, deposits, walk-ins and weekly regulars from one desk. No double bookings, and no commission.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <ButtonLink href="/venues/new">List your venue</ButtonLink>
                <ButtonLink href="/venues" variant="secondary">See venues</ButtonLink>
              </div>
            </div>
            <SlotGridMock />
          </div>
        </Parallax>
      </section>

      <section aria-labelledby="local-title" className="mt-12">
        <SectionTitle id="local-title">Built for Zambia</SectionTitle>
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {LOCAL.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <Icon size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-fg-3" aria-hidden />
              <span>
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-fg-2">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {recent.length ? (
        <section className="mt-12">
          <SectionTitle action={<Link href="/competitions" className="text-xs text-fg-2 hover:text-fg">Browse all</Link>}>
            {live.length ? 'Live and running' : 'Running now'}
          </SectionTitle>
          <CompetitionRows items={recent} />
        </section>
      ) : null}

      <section aria-labelledby="cta-title" className="mt-12">
        <Parallax className="hero-wash relative overflow-hidden rounded-md border border-border-strong px-4 py-8 text-center">
          <CtaDecor />
          <div className="relative">
            <h2 id="cta-title" className="text-xl font-semibold">Get your league on Amangalo</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-fg-2">Free for players, organisers and venues. Set up in a minute from your phone.</p>
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              <SignedOut>
                <ButtonLink href="/register" size="lg">Create a free account</ButtonLink>
                <ButtonLink href="/login" size="lg" variant="ghost">Sign in</ButtonLink>
              </SignedOut>
              <SignedIn><ButtonLink href="/dashboard" size="lg">Go to your competitions</ButtonLink></SignedIn>
            </div>
          </div>
        </Parallax>
      </section>

      <footer className="mt-12 flex flex-col gap-4 border-t border-border pt-6 text-sm text-fg-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Wordmark className="h-6 text-fg" />
          <p className="mt-1 text-xs text-fg-3">Leagues and court bookings · Made in Zambia</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-2">
          <Link href="/competitions" className="hover:text-fg">Competitions</Link>
          <Link href="/venues" className="hover:text-fg">Venues</Link>
          <Link href="/venues/new" className="hover:text-fg">List your venue</Link>
          <SignedOut><Link href="/login" className="hover:text-fg">Sign in</Link></SignedOut>
        </nav>
      </footer>
    </>
  );
}
