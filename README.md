# Amangalo

Leagues, knockouts and leaderboards your whole WhatsApp group can follow. Built for Zambia first (low-end Android, metered data) and usable anywhere.

- **Four formats:** league (round-robin), knockout (single elimination with byes and optional third place), double elimination (with grand-final reset), and score leaderboards (best or total, highest or lowest wins).
- **No account wall:** create a competition, paste names and enter scores as a guest (Firebase anonymous auth). Add Google or email later to keep everything.
- **Share-first:** short links (`/c/CODE`), a 6-character join code, QR, WhatsApp share, "copy table as text" and per-competition link-preview images.
- **Players report results:** the opponent confirms or disputes; results are accepted automatically after 24 h; organizers settle disputes. Every result shows who entered it.
- **Live scoring:** organizers tap +/− and spectators see the score change instantly (Realtime Database).
- **Light on data:** server-rendered pages, no Firebase SDK on first load, an offline-capable PWA, and Lite mode (auto-on with the phone's data saver).
- **Linear-style UI:** neutral layers, hairline borders, ⌘K command menu and keyboard shortcuts on desktop. Light and dark themes.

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
| `npm run e2e` | Playwright flows against a running `next start` with emulators: create, share, live scores, knockout to champion, leaderboard, join/report/confirm/dispute, account linking, Lite mode, themes, offline, OG image. Screenshots go to `e2e/screenshots/` |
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
