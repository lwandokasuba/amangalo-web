# Chart

Stack: Next.js 14 App Router, TypeScript, Tailwind, Radix Dialog/Tabs/Dropdown, lucide-react, Firebase (Firestore, RTDB, Auth)
Platforms: web (PWA), phone-first: low-end Android on metered data; desktop for organizers and venue desks
Visits: on

## Top tasks
1. Follow a competition from a shared link: table, fixtures, live scores (/c/CODE → /competitions/[slug])
2. Run a competition: create, enter results, manage players (/competitions/new, /competitions/[slug]/manage)
3. Book a court as a player, run the day as venue staff (/venues/[slug], /venues/[slug]/desk)

## Users and context
Zambian WhatsApp groups, five-a-side teams, pool and gaming lounges, court operators. Mostly one-handed on a cheap Android phone outdoors; desk staff on a laptop or tablet at the counter.

## Brand
- Color: gold #e5a50a (`--accent`, src/app/globals.css); text-safe #8a6100 in light
- Type: Inter for UI; Saira Condensed 800 for the wordmark and landing display only
- Keep: the "am" + 2×2 sport-symbol logo (src/components/brand), mono with the gold bottom-right symbol; dark and light themes; flat UI with hairline borders (Lwando, 2026-12-09)
- Style: none (own flat system)

## Design rules (Lwando, 2026-12-09)
- Flat: no shadows, blurs or gradient washes; hairline borders separate layers; focus is a solid gold ring.
- Forms with their own URL (List your venue, Create a competition, profile): a full page on tablets and desktop, a bottom sheet over the previous page on phones (`RouteForm`, `(app)/@modal`, switch at 768px where Sheet stops being a bottom sheet). A direct visit always gets the page.
- Small in-context forms (walk-in, block time, rename): `Sheet`, a bottom sheet on phones and a centred dialog on desktop.
- Every list has an empty state: what goes here, why it's empty, one next step (`EmptyState`, logo grid with an open dashed slot).
- Headings in sentence case; no tracked-capital eyebrows.
- From the venue pitch: booked slots solid, free dashed, awaiting deposit hatched; one gold panel for the one money action; green WhatsApp buttons.

## Accepted
- status-dot: the red live dot is functional, it marks matches being scored right now (Lwando's brief, 2026-12-09)
- decorative-pulse: same live indicator; must respect prefers-reduced-motion

## Off limits
- Landing page `/` (src/app/page.tsx, components/landing): redesigned in PR 2, own layout
- `/login`, `/register`: logo-only layout from PR 3, light touch only
- Public URLs (/c, /j, /v, /b, claim and invite links): shared on WhatsApp and printed on QR posters, must not change
