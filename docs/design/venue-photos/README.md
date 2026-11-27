# Venue photos and slot picker: design comparison

Venue owners can upload up to 6 photos (Manage → Photos). Photos are resized and compressed on the phone before upload:

| Rendition | Width | Typical size | Used for |
|---|---|---|---|
| `lg` | 1600 px | 150–420 KB | desktop cards and the gallery strip |
| `md` | 800 px | 50–90 KB | phone hero |
| `th` | 160 px square | about 5 KB | list rows and the desk |
| placeholder | 24 px | about 1 KB, inline in the page | blurred backdrop |

Each photo also stores its average colour. Image responses are immutable and cached by the service worker.

## Hero variants compared

`compare-heroes.jpg` shows four variants in light and dark themes on phones. `hero-*-desktop.jpg` shows each on desktop. All were rendered with the same four photos (Unsplash, free licence; used for demos only).

| Variant | What it is | Verdict |
|---|---|---|
| A · Blurred backdrop + card | Placeholder blurred behind the header, sharp rounded photo card | Best on desktop; the whole photo is visible |
| B · Ambient wash only | Colour wash, no sharp photo | Cheapest, but the photo is barely perceptible. Rejected; kept as Lite-mode behaviour |
| C · Dissolving cover | Full-bleed sharp photo fading into the page, title overlapping | Most striking on phones. A wide desktop band crops to sky |
| D · Gallery strip + backdrop | A's backdrop with a scroll-snap strip of photos | Best on desktop when there are several photos |

**Shipped (`auto`, the default):**
- **Phones:** C, swipeable when there are several photos, with a 1/4 counter.
- **Desktop:** A with one photo, D with several. The backdrop is feathered at the sides so no edges show on wide screens.
- **Previewing other variants:** `?hero=A|B|C|D` still renders a specific one, for comparison.

**Guarantees**
- **Contrast:** text only sits where the photo's effective opacity is at most 0.40 under `--text`, 0.18 under `--text-2` and 0.10 under `--text-3`. `tests/unit/hero-contrast.test.ts` composites worst-case black and white photos at those limits in both themes and asserts 4.5:1 or better.
- **Lite mode:** sharp photos are not shown, and the placeholder becomes a flat colour gradient.

## Slot picker

`picker-*.jpg` shows the new time-by-court matrix. It replaces the 2-column grid of one court at a time.

- **Day strip:** each day shows a free count ("40 free", "Full", "Closed"), and the month is marked where it changes.
- **Grid:** courts are columns (name, sport, surface, floodlight icon) and times are rows. Rows are grouped into Morning, Afternoon and Evening, each with a free count. Past rows fold into "Earlier today · N passed".
- **Cells:** every state has text, not just colour: price, gold **PEAK** tag, Booked (merged runs), Held (hatched, clock icon), Closed.
- **Selecting:** tap to pick an hour, tap below to extend, tap inside to shrink. A sticky selection bar shows court, time, total price, deposit, a − / + duration stepper and the Request or Book button.
- **When a day is full:** "Next free: Sat 28 Nov from 06:00" with a button to jump there. If a live update takes the selected slot, the selection clears with "That slot was just taken."
- **Logic:** pure helpers in `src/lib/venues/picker.ts`, with unit tests in `tests/unit/picker.test.ts`.

Regenerate the images with `docs/design/venue-photos/compare.cjs` (see the header comment in that file).
