# Amangalo

Leagues, knockouts and leaderboards your whole WhatsApp group can follow. Built for Zambia first (low-end Android, metered data) and usable anywhere.

- **Four formats:** league (round-robin), knockout (single elimination with byes and optional third place), double elimination (with grand-final reset), and score leaderboards (best or total, highest or lowest wins).
- **No account wall:** create a competition, paste names and enter scores as a guest (Firebase anonymous auth). Add Google or email later to keep everything.
- **Share-first:** short links (`/c/CODE`), a 6-character join code, QR, WhatsApp share, "copy table as text" and per-competition link-preview images.
- **Players report results:** the opponent confirms or disputes; results are accepted automatically after 24 h; organizers settle disputes. Every result shows who entered it.
- **Live scoring:** organizers tap +/− and spectators see the score change instantly (Realtime Database).
- **Light on data:** server-rendered pages, no Firebase SDK on first load, an offline-capable PWA, and Lite mode (auto-on with the phone's data saver).
- **Linear-style UI:** neutral layers, hairline borders, ⌘K command menu and keyboard shortcuts on desktop. Light and dark themes.

## Venues: court booking

For futsal and basketball courts, sports centres, pool halls and gaming lounges that rent space by the hour.

- **Operators** list a venue in under a minute at `/venues/new` with courts, a price per hour and opening hours. Everything else is managed under `/venues/[slug]/manage`:
  - peak and weekend price rules, per court or for all courts
  - closed dates and 30- or 60-minute slots
  - request or instant booking, hold time, advance window and free-cancellation cutoff
  - deposits, as a percentage or a fixed amount
  - a staff team with owner, manager and staff roles, invited by link
  - a printable QR poster linking to `/v/CODE`
- **The desk** (`/venues/[slug]/desk`) is the day timeline per court:
  - a request queue with holds that count down
  - three-tap walk-in and phone bookings
  - mark paid (cash, MTN or Airtel reference) or send a MoMo payment request
  - check-in, no-show, **move** (any day, court, time or length; the price follows the new slot, payments stay) and **swap** two bookings in one step
  - **regular bookings** (the Regulars button): a team's weekly night or a company's staff games, on one or more weekdays for up to 26 weeks. Each regular booking has its sessions, total, paid and owed. Staff can record one payment for the block (it pays sessions oldest first), change the time, court or day from any session on (clashes stay put and are listed), extend, or end it
  - **Block time**, which lists affected bookings, cancels them and gives one WhatsApp button per customer
  - a running total of booked slots, money expected and money collected
- **Players** open the venue page and see a live availability grid with prices. They request a slot with only a name and phone (no account), then get a booking link at `/b/…` with live status, deposit payment, `.ics` export, team sharing and self-cancellation before the cutoff. Before the same cutoff they can **change the time** to any free slot of the same length, or **swap with another team**: enter the other team's booking ref, and the other team accepts from its own link. Both slots trade in one transaction and each team keeps what it paid.
- **Competitions at venues:** in a competition's Manage → Venue tab, choose days, a time window, courts, match length and rest. Preview, then schedule. Fixtures are placed into free court slots without double-booking a court or a team, and knockout rounds come after their feeder matches. They then show on the venue desk and block those slots publicly.
- **Leagues in teams' own slots:** link a team's regular booking to a league team (Regulars → League team), then tick **Play in teams' regular slots first** when scheduling. Each match goes into the home team's slot, then the away team's, then another league team's slot, and two back-to-back slots on one court join up for a longer match. The match moves when its booking moves. If the booking is cancelled, or one of two joined slots changes, the match goes back to unscheduled and the other team keeps its slot.
- **No double bookings:** each venue-day has one lock document (`venues/{id}/days/{YYYYMMDD}`). Every booking change runs in a Firestore transaction that re-checks overlaps. Request IDs make retries idempotent, and creating a booking is never queued offline.
- **Privacy:** customer names and phones live in `bookings`, which no client can read under the security rules. The public grid returns only slot state and price. A daily cron removes phone numbers 12 months after the booking.

### Deposits by mobile money

Each venue connects **its own** [pawaPay](https://docs.pawapay.io) merchant account (MTN `MTN_MOMO_ZMB`, Airtel `AIRTEL_OAPI_ZMB`, Zamtel `ZAMTEL_ZMB`). Deposits settle directly to the venue; Amangalo never holds funds and takes no commission.

- Credentials are encrypted at rest (AES-256-GCM) with `PAYMENT_CREDENTIALS_KEY` and stored in the server-only `venueSecrets` collection.
- **Flow:** the player taps Pay. The server calls `POST /v2/deposits`, and the phone receives a PIN prompt. The page polls the server, which checks `GET /v2/deposits/{id}`. pawaPay's callback goes to `/api/payments/webhook/pawapay?v={venueId}`. The outcome is always re-read from pawaPay's API, so a forged callback cannot confirm a booking.
- Without a connected account, players see the venue's own MoMo number and reference code, and staff mark the booking paid.
- **Lenco** was evaluated, but its public API reference documents no mobile-money collection endpoint, so it is not integrated.
- For development and e2e, `PAYMENTS_FAKE=1` enables a "Test payments" provider with signed webhooks.

**Before going live with deposits:**
- Each venue completes pawaPay's KYC itself.
- Confirm with counsel that collection into the merchant's own account needs no payment-system licence for Amangalo.
- Register Amangalo as a data controller with Zambia's Data Protection Commissioner (Data Protection Act 2021).

Schedule `GET /api/cron/venues` (header `Authorization: Bearer $CRON_SECRET`) every 15 minutes. It expires unpaid holds, completes past bookings, reconciles pending payments and deletes old phone numbers.

## Match posters

- **Matchday and full-time graphics, made automatically** from fixtures and scores, in three original styles: Split, Floodlight and Terrace.
- **Sizes:** WhatsApp Status 9:16 and post 4:5.
- **More posters:** fixtures and results round-ups, the league table, and a Champions poster.
- **Team colours:**
  - every team gets a colour and a monogram badge; there's no logo upload yet
  - organisers can change the colour
  - when two teams' colours clash, the away team switches
- **Backdrop:** team colours, a venue photo, or the user's own photo. The photo is combined on the phone and never uploaded.
- **Sharing:** the phone's share sheet (WhatsApp Status, Instagram, Facebook), with Download as the fallback.
- **Link previews:** match links show the poster.
- **After a result:** the sheet offers "Share full-time graphic" once an organiser saves a result or a player confirms one.
- **Design notes:** `docs/design/posters/`.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 14 App Router, TypeScript, React Server Components |
| UI | Tailwind CSS (tokens in `src/app/globals.css`), Radix primitives, `cmdk`, `lucide-react` |
| Auth | Firebase Auth: anonymous, Google, email/password |
| Data | Cloud Firestore (source of truth), Firebase Realtime Database (live scores, presence, refresh signal) |
| Server | Route handlers in `src/app/api/**` using the Firebase Admin SDK; all Firestore writes are server-side and transactional |
| Tests | Vitest (format engine, contrast), `@firebase/rules-unit-testing`, Playwright end-to-end (`e2e/run.cjs`) |

### Layout

```
src/
  app/                 pages, API routes, OG images, manifest
  components/          ui/ (primitives), shell/, competition/, manage/, create/, auth/, home/
  lib/formats/         pure format engine: round robin, brackets, leaderboard, name parsing
  lib/client/          browser-only: lazy Firebase, session, API client, offline outbox
  server/              Admin SDK, auth, repo (cached reads), service (mutations)
firestore.rules, database.rules.json, firestore.indexes.json
public/sw.js           service worker (offline shell + last 10 competitions)
```

## Local development

Requirements: Node 20+, Java 11+ (for the Firebase emulators).

```bash
npm install
cp .env.example .env.local      # then uncomment the emulator lines
npm run emulators                # auth, firestore, database on 127.0.0.1
npm run dev                      # http://localhost:3000
```

With `NEXT_PUBLIC_USE_EMULATORS=1` the browser talks to the emulators, and the `*_EMULATOR_HOST` variables point the Admin SDK at them. No real Firebase project or credentials are needed locally.

### Scripts

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests: format engine, name parsing, WCAG contrast of the theme tokens |
| `npm run test:rules` | Security-rules tests (starts the emulators itself) |
| `npm run e2e` | Playwright flows against a running `next start` with emulators (and `PAYMENTS_FAKE=1`). Competitions: create, share, live scores, knockout to champion, leaderboard, join/report/confirm/dispute, account linking, Lite mode, themes, offline, OG image. Venues: create venue, deposit and payments setup, walk-in, concurrent double-booking (one 201, one 409), player request, accept, MoMo deposit, signed/forged webhook, hold expiry via cron, power-cut block, fixture auto-scheduling. Posters (`e2e/posters.cjs`): every style and size, cache versions, link previews, the poster sheet with a custom photo, the post-result prompt, team colours, Lite mode. Flexible bookings (`e2e/flexible.cjs`): 26-week company bookings, block payments, moving a whole series, player reschedule, staff and team-to-team swaps, league matches in teams' slots. Screenshots go to `e2e/screenshots/` |
| `npm run lint` / `npm run typecheck` | ESLint (`next/core-web-vitals`) and `tsc` |
| `npm run analyze` | Production build with the bundle analyzer |

## Configuration

See `.env.example`.

| Variable | Where | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_DATABASE_URL`, `_APP_ID` | client + server | Firebase web config |
| `FIREBASE_SERVICE_ACCOUNT` | server | Service-account JSON on one line. Not needed on App Hosting (uses default credentials) |
| `CRON_SECRET` | server | Bearer token for `/api/cron/auto-accept` |
| `NEXT_PUBLIC_SITE_URL` | optional | Absolute origin for metadata |

## Deploying (Firebase App Hosting)

1. In the Firebase console for `amangalo-app`:
   - Enable **Authentication** providers: Anonymous, Google, Email/Password. Add your domain to the authorised domains.
   - Create the **Realtime Database** (default instance) and **Firestore** (native mode).
2. Deploy rules and indexes: `npx firebase-tools deploy --only firestore,database`. This also runs automatically on merge via `.github/workflows/firebase-rules-merge.yml`.
3. Create an App Hosting backend connected to this repository. `apphosting.yaml` configures it; add the `firebase-api-key` and `cron-secret` secrets with `firebase apphosting:secrets:set`.
4. Create a daily Cloud Scheduler job:
   `GET https://<your-domain>/api/cron/auto-accept` with header `Authorization: Bearer <CRON_SECRET>`.
   It accepts reported results whose 24 h confirmation window has passed. Pages also do this lazily when viewed.

`.github/workflows/ci.yml` runs lint, typecheck, unit tests, rules tests and a production build on every pull request.

## How data flows

- Public pages read Firestore with the Admin SDK and are cached per competition (`unstable_cache` tags). Every write calls `revalidateTag` and bumps `/live/{id}/version` in the Realtime Database.
- While a competition is running (and the tab is visible and Lite mode is off), the page holds one RTDB listener. A version change triggers a lightweight server refresh, and live match scores stream directly.
- Firestore rules allow public reads of competitions and matches and **deny all client writes**. Participants (which hold claim-token hashes), join codes, invites and rate limits are server-only. RTDB rules let only organizers (mirrored at `/competitionAdmins`) update a live score the server opened.

## Not in this version

Planned next: web push, player profiles, seasons, Bemba and Nyanja translations, photo evidence for disputes, groups-to-knockout and Swiss formats, TV mode. Mobile-money entry fees wait on legal advice (Zambian Pools Act and payment-system rules). For now the app only displays the fee, and organizers tick payments off by hand.
