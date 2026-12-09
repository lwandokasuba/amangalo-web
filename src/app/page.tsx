import type { Metadata } from 'next';
import { Saira_Condensed } from 'next/font/google';
import Link from 'next/link';
import { SignedIn, SignedOut } from '@/components/auth/SignedIn';
import { Wordmark } from '@/components/brand/Wordmark';
import { HairlineBooking } from '@/components/landing/HairlineBooking';
import { listPublicCompetitions } from '@/server/repo';
import '@/components/landing/hairline-kernel.css';
import '@/components/landing/landing.css';

export const revalidate = 60;

export const metadata: Metadata = {
  title: { absolute: 'Amangalo · Leagues, live scores and court bookings in Zambia' },
  description: 'Run your league from your phone: fixtures, tables, live scores and court bookings for Zambian sport. Free, and nothing to install.',
};

const saira = Saira_Condensed({ subsets: ['latin'], weight: '800', display: 'swap', preload: false, variable: '--font-saira' });

/** A sample table, so a visitor sees what their league will look like. Fictional teams; labelled as a sample. */
const SAMPLE_TABLE = [
  { team: 'Kalingalinga Stars', played: 6, gd: 9, points: 16 },
  { team: 'Chawama United', played: 6, gd: 5, points: 13 },
  { team: 'Matero Rangers', played: 6, gd: 2, points: 10 },
  { team: 'Kabwata Eagles', played: 6, gd: -3, points: 7 },
  { team: 'Mtendere FC', played: 6, gd: -13, points: 2 },
];
const FOLLOWED = 'Matero Rangers';

const MOMENTS = [
  { title: 'Live scores', body: 'The organiser taps plus or minus, and everyone with the link sees the score change.' },
  { title: 'Results both sides sign off', body: 'One captain reports the score and the other confirms it. After 24 hours it stands.' },
  { title: 'Shared on WhatsApp', body: 'Share a link, a six-letter code or a QR, or paste the table in as text.' },
  { title: 'Light on data', body: 'Pages load without an app download, and Lite mode follows your phone’s data saver.' },
];

const QUESTIONS = [
  { q: 'What does it cost?', a: 'Nothing, for players, organisers or venues. Amangalo takes no commission on deposits.' },
  { q: 'Do players need an account?', a: 'No. Players join with a code or a link. Organisers can start as a guest and add Google or an email later.' },
  { q: 'Will it work on my phone?', a: 'It runs in the browser on any smartphone, and you can add it to your home screen.' },
  { q: 'Where do deposits go?', a: 'Straight to the venue, by MTN, Airtel or Zamtel. A venue without a mobile-money account marks bookings paid by hand.' },
];

async function onNow() {
  try {
    return (await listPublicCompetitions({ status: 'live', limit: 5 })).items;
  } catch (err) {
    console.error('landing list failed', err);
    return [];
  }
}

export default async function LandingPage() {
  const live = await onNow();

  return (
    <div className={`lp ${saira.variable}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-elevated focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="lp-nav">
        <nav aria-label="Main" className="container">
          <Link href="/" className="home" aria-label="Amangalo home"><Wordmark /></Link>
          <ul>
            <li><Link href="/competitions">Browse</Link></li>
            <li><Link href="/venues">Venues</Link></li>
            <SignedOut><li><Link href="/login">Sign in</Link></li></SignedOut>
            <SignedIn><li><Link href="/dashboard">Yours</Link></li></SignedIn>
          </ul>
          <SignedOut><Link href="/register" className="btn btn--primary btn--small">Start free</Link></SignedOut>
          <SignedIn><Link href="/competitions/new" className="btn btn--primary btn--small">Create</Link></SignedIn>
        </nav>
      </header>

      <main id="main">
        <section className="lp-hero" aria-labelledby="hero-title">
          <div className="container">
            <div className="copy">
              <h1 id="hero-title">Run your league from your phone</h1>
              <p className="lead">Fixtures, tables, live scores and court bookings for sport in Zambia.</p>
              <div className="actions">
                <SignedOut><Link href="/register" className="btn btn--primary">Create a free account</Link></SignedOut>
                <SignedIn><Link href="/competitions/new" className="btn btn--primary">Create a competition</Link></SignedIn>
                <form action="/j" method="get" className="lp-join">
                  <label htmlFor="join-code" className="sr-only">Join with a code</label>
                  <input id="join-code" name="code" required minLength={4} maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Have a code?" />
                  <button type="submit" className="btn btn--secondary">Join</button>
                </form>
                <small>Free. Nothing to install.</small>
              </div>
            </div>
            <HairlineBooking className="lp-board" />
          </div>
        </section>

        <section className="lp-section" aria-labelledby="sheet-title">
          <div className="container lp-split">
            <div className="copy">
              <h2 id="sheet-title">The table keeps itself</h2>
              <p className="lead">Paste your teams. Amangalo draws the fixtures, counts the points and settles each result once both sides confirm it.</p>
              <p>League, knockout, double elimination or leaderboard.</p>
              <Link href="/competitions/new" className="btn btn--secondary">Start a competition</Link>
            </div>
            <table className="lp-sheet">
              <caption>A sample league. Yours fills in as results come in.</caption>
              <thead>
                <tr><th scope="col" className="pos">Pos</th><th scope="col">Team</th><th scope="col">P</th><th scope="col">GD</th><th scope="col">Pts</th></tr>
              </thead>
              <tbody>
                {SAMPLE_TABLE.map((r, i) => (
                  <tr key={r.team} className={r.team === FOLLOWED ? 'you' : undefined}>
                    <td className="pos">{i + 1}</td>
                    <th scope="row">{r.team}</th>
                    <td>{r.played}</td>
                    <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td className="pts">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lp-section" aria-labelledby="matchday-title">
          <div className="container">
            <div className="lp-head"><h2 id="matchday-title">On match day</h2></div>
            <ul className="lp-rows">
              {MOMENTS.map((m) => (
                <li key={m.title}><h3>{m.title}</h3><p>{m.body}</p></li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-section" aria-labelledby="courts-title">
          <div className="container lp-split lp-split--wide">
            <figure className="lp-capture">
              <img src="/landing/free-slots.webp" width={720} height={1100} loading="lazy" decoding="async" alt="A venue’s booking page in Amangalo: tomorrow’s free slots for two futsal courts and a basketball court, priced K250 to K300." />
              <figcaption>A venue’s booking page, as players see it.</figcaption>
            </figure>
            <div className="copy">
              <h2 id="courts-title">Book a court near you</h2>
              <p className="lead">See free slots and prices live, then pay the deposit by MTN, Airtel or Zamtel.</p>
              <Link href="/venues" className="btn btn--secondary">Find a court</Link>
            </div>
          </div>
        </section>

        <section className="lp-section" aria-labelledby="venue-title">
          <div className="container">
            <div className="lp-head">
              <h2 id="venue-title">Run your venue from one desk</h2>
              <p className="lead">For futsal and basketball courts, sports centres and pool halls.</p>
            </div>
            <ol className="lp-stages">
              <li><h3>List your venue</h3><p>Courts, prices and opening hours, in under a minute.</p></li>
              <li><h3>Take requests</h3><p>Accept them before the hold runs out. Walk-ins take three taps.</p></li>
              <li><h3>Get paid</h3><p>Deposits land in your own mobile-money account, with no commission.</p></li>
            </ol>
            <Link href="/venues/new" className="btn btn--secondary">List your venue</Link>
          </div>
        </section>

        {live.length ? (
          <section className="lp-section" aria-labelledby="live-title">
            <div className="container">
              <div className="lp-head"><h2 id="live-title">Playing now</h2></div>
              <ul className="lp-index">
                {live.map((c) => (
                  <li key={c.id}>
                    <Link href={`/competitions/${c.slug}`}>
                      <span className="name">{c.name}</span>
                      <span className="meta num">{c.liveCount === 1 ? '1 match live' : `${c.liveCount} matches live`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section className="lp-section" aria-labelledby="faq-title">
          <div className="container lp-faq">
            <h2 id="faq-title">Before you start</h2>
            <dl>
              {QUESTIONS.map((x) => (
                <div key={x.q}><dt>{x.q}</dt><dd>{x.a}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section className="lp-section lp-close" aria-labelledby="close-title">
          <div className="container">
            <h2 id="close-title">Your league, on every phone</h2>
            <SignedOut><Link href="/register" className="btn btn--primary">Create a free account</Link></SignedOut>
            <SignedIn><Link href="/dashboard" className="btn btn--primary">Go to your competitions</Link></SignedIn>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="container">
          <div className="sign">
            <Wordmark />
            <p className="meta">Made in Zambia, for Sunday leagues and weeknight five-a-side.</p>
          </div>
          <ul aria-label="Footer">
            <li><Link href="/competitions">Competitions</Link></li>
            <li><Link href="/venues">Venues</Link></li>
            <li><Link href="/venues/new">List your venue</Link></li>
            <SignedOut><li><Link href="/login">Sign in</Link></li></SignedOut>
          </ul>
        </div>
      </footer>
    </div>
  );
}
