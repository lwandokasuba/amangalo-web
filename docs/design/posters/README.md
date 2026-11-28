# Match posters

Clubs post a "Team A vs Team B" graphic before a game and a "Full time" graphic after it. Amangalo makes these from the fixtures and scores it already has, so nobody types anything. The design came from a Fable 5.2 design pass that drew on club matchday graphics (Man Utd, Liverpool, Man City), template vendors (Box Out Sports) and grassroots tools (Clubbie, SFL, Show Your Score).

![Comparison](compare-posters.jpg)

## Kinds
| Poster | When | Where people find it |
|---|---|---|
| Matchday | Both teams known, scheduled or live | Match sheet → **Matchday poster**; the match link's preview |
| Full time | Result confirmed (not while reported or disputed) | Match sheet → **Full-time poster**; offered right after an organiser saves or a player confirms; the link preview |
| Fixtures / Results | A round has games to play / results | Share → Posters |
| Table | League with games played, or a leaderboard | Share → Posters |
| Champions | Competition finished | Share → Posters |

A drawn game shows a **DRAW** chip. A level knockout tie with a winner shows **"X GO THROUGH"**. The losing side is shown at 55% opacity and is never greyed out, because the losing team shares these posters too. Byes and void matches get no poster.

## Styles
- **Split** (default): the two team colours meet on a diagonal, with VS or the scoreboard plate on the seam.
- **Floodlight**: matches the app's dark design, with team-colour glows, a giant headline and a card with one row per team.
- **Terrace**: gig-poster paper with a colour band per team, giant ink type and a rubber stamp. It has no photo backdrop.

Sizes are **Status 9:16** (1080×1920) and **Post 4:5** (1080×1350), rendered at 0.75 scale unless `hd=1`, plus a **1200×630 link preview**.

## Team identity without logos
- Each team gets one of **12 curated colours**, hashed from the participant id, so renaming a team keeps its colour. Every colour meets 4.5:1 text contrast.
- When the two teams' colours look alike (same family, or ΔE < 25), the away team switches colour.
- Organisers can pick a team's colour in Manage → tap the team → **Poster colour**.
- The badge is a monogram ("Kabwe Warriors FC" becomes KW) in one of four generic shapes, so it never resembles a real crest.
- Logo upload is planned for later.

## Photo backdrops
In the poster sheet, **Background** offers three choices:
- **Team colours**
- **a venue photo**, when the match or competition has a venue with photos
- **your own photo**

The server renders the poster with a transparent background and a dark scrim (at least 0.55). The phone draws the photo underneath with a cover crop that can be nudged up or down, then exports a JPEG of about 120 KB. A custom photo never leaves the phone.

## How it works
- **Routes:**
  - `GET /competitions/[slug]/matches/[matchId]/poster?style=split|floodlight|terrace&size=story|feed|og&photo=1&hd=1&v=…`
  - `GET /competitions/[slug]/poster/fixtures|results|table|champion?round=main-3`
- **Pipeline:**
  1. `src/lib/poster/model.ts` (pure, unit-tested) builds the poster model.
  2. `src/server/poster/templates/*` draw it with `next/og`.
  3. Fonts are Anton and Inter (OFL, in `src/server/poster/fonts`), included in the build via `outputFileTracingIncludes`.
- **Caching:** `v` is a hash of the poster model. A URL with the current `v` is cached for a year as immutable, and any other URL gets a short cache. Correcting a score changes `v`, so stale posters are never served. Unknown styles or sizes return 400.
- **Renderer limits:** this version of Satori ignores `clip-path`, `inset` and `left`+`right` stretching, and can't draw `repeating-linear-gradient` or React fragments inside SVG. That's why the shapes and textures are SVG, and every box has an explicit width.
- **Sharing:** the image is fetched in advance, then passed to `navigator.share({ files })`, which offers WhatsApp Status, Instagram and Facebook. Where the browser can't share files, it falls back to **Download**. **Send link** shares the match URL, and its preview shows the poster.
- **Lite mode:** nothing loads until **Show preview** is tapped.

![Poster sheet with a photo](sheet-photo.png) ![Prompt after a result](after-result.png)
