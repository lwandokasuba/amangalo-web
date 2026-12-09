/**
 * Booking: a venue's booking board. Three courts lie side by side on a plinth,
 * two futsal (goal frames, penalty arcs) and one basketball (hoops on posts,
 * keys), each with a rail of six hour slots along it, 16:00 at the near-left
 * end to 21:00 at the far end. A booked slot stands raised with a peg on its
 * lid; a free one lies low. The slot under the pointer lifts and the rest of
 * its rail parts from it, staggered outwards. The slider is the lift.
 *
 * The pattern: discrete items. Tweens, a stagger by distance, and a hit test
 * on each slot's resting top, then on the court beside it, neither of which
 * moves.
 */
const {
  Cam, clamp, facing, fit, lerp, open, poly, prism, proj, rad, rings, rrect, seg, unproj,
  tdone, tset, tval, tween, disposer, flatDot, mk, place, pointer, put, register, solid,
} = HL;

const NC = 3, NS = 6, CW = 30, CL = 84, RG = 3, RW = 9, LANE = 51, CT = 1.6, PB = 4, M = 7;
const SL = 11, PITCH = 13, RY = 4, FREE = 3, BOOK = 8, PART = 4, STEP = 45, HOUR0 = 16, LIFTMAX = 24;
/** Per court, the hours already booked, as offsets from 16:00; and the free slot the eye starts on. */
const BOOKED = [[1, 4, 5], [0, 3], [2, 3]], MARK = [1, 2];
const XMAX = (NC - 1) * LANE + CW + RG + RW;

/** Points along an arc, in degrees. */
const arc = (cx, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, k) => {
  const a = rad(lerp(a0, a1, k / n));
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});

/** What stands on or is painted on court c, back to front, as [d, class]: lines on its floor, then its far and near ends. */
function court(P, front, c) {
  const hoops = c === 2, x0 = c * LANE, cx = x0 + CW / 2, cy = CL / 2, b = 1.4;
  const floor = (pts) => pts.map((p) => P(p[0], p[1], CT));
  const out = [
    [seg(P(x0 + b, cy, CT), P(x0 + CW - b, cy, CT)), "nf"],
    [poly(floor(arc(cx, cy, hoops ? 4.6 : 5.6, 0, 360, 20))), "nf"],
  ];
  for (const dir of [1, -1]) {
    const yb = dir > 0 ? b : CL - b, end = (pts) => floor(pts.map((p) => [cx + p[0], yb + dir * p[1]]));
    if (hoops) {
      // the key with its free-throw circle, and the three-point line
      out.push([open(end([[-4.5, 0], [-4.5, 11], ...arc(0, 11, 4.5, 180, 0), [4.5, 0]])), "nf lo"]);
      out.push([open(end([[-12, 0], ...arc(0, 4, 12, 180, 0, 14), [12, 0]])), "nf lo"]);
    } else out.push([open(end([...arc(-3, 0, 7, 180, 90), ...arc(3, 0, 7, 90, 0)])), "nf lo"]);
  }
  // the far end's furniture is painted before the near end's
  for (const dir of [1, -1]) {
    const at = (d) => (dir > 0 ? d : CL - d);
    const wall = (y, pts) => pts.map((p) => P(cx + p[0], y, CT + p[1]));
    if (!hoops) {
      // a goal: a frame with rounded shoulders, and the lower bar its net hangs back to
      const bar = [open(wall(at(0.4), [[-5, 0], [-5, 2.6], [5, 2.6], [5, 0]])), "nf lo"];
      const frame = [open(wall(at(2.6), [[-6, 0], ...arc(-4.4, 4.2, 1.6, 180, 90, 4), ...arc(4.4, 4.2, 1.6, 90, 0, 4), [6, 0]])), "nf sil"];
      out.push(...(dir > 0 ? [bar, frame] : [frame, bar]));
      continue;
    }
    // a hoop: a post, a backboard on it, and the rim in front of the board
    const [pr, pi] = rings(cx - 0.9, at(1.6) - 0.9, cx + 0.9, at(1.6) + 0.9, 0.9, 0.3);
    const post = prism(P, front, pr, pi, CT, 15);
    const board = [poly(rrect(-5.5, 11.5, 5.5, 18.5, 1.4, 4).map((q) => P(cx + q.u, at(3), CT + q.v))), "sil"];
    const rim = [poly(arc(cx, at(5.6), 2.3, 0, 360, 14).map((p) => P(p[0], p[1], CT + 13))), "nf"];
    const parts = [[post.sil, "sil"], board, rim];
    out.push(...(dir > 0 ? parts : parts.reverse()));
  }
  return out;
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let lift = value;

  // The camera is fitted to the board with its corner slots at the highest lift, so nothing leaves the frame.
  const C = Cam(45, 0.5, 1.8), top = BOOK + LIFTMAX;
  fit(C, [[-M, -M, -PB], [XMAX + M, CL + M, -PB], [XMAX + M, -M, -PB], [-M, CL + M, -PB],
    [CW + RG, RY - PART, top], [XMAX, RY - PART, top], [CW + RG, CL - RY + PART, top]], 200, 168);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg), slots = [];
  const [br, bi] = rings(-M, -M, XMAX + M, CL + M, 9, 2);
  put(solid(g), prism(P, front, br, bi, -PB, 0));
  // Court by court from the far-left, each plate, then what is on it, then its rail from the far end: back to front.
  for (let c = 0; c < NC; c++) {
    const x0 = c * LANE, [cr, ci] = rings(x0, 0, x0 + CW, CL, 3, 1.4);
    put(solid(g), prism(P, front, cr, ci, 0, CT));
    for (const [d, cls] of court(P, front, c)) mk("path", { d, class: cls }, g);
    for (let j = 0; j < NS; j++) {
      const h = NS - 1 - j, booked = BOOKED[c].includes(h), rest = booked ? BOOK : FREE, el = solid(g);
      const peg = booked ? flatDot(el.g, C, 1.3, "dot m") : null;
      slots.push({ c, j, h, x0: x0 + CW + RG, y0: RY + j * PITCH, rest, el, peg, z: tween(rest), d: tween(0), dz: NaN, dd: NaN });
    }
  }
  const mark = slots.findIndex((s) => s.c === MARK[0] && s.h === MARK[1]);

  /** A slot at height z, slid dy along its rail. One that has not moved keeps its paths. */
  function draw(s, z, dy) {
    if (z === s.dz && dy === s.dd) return;
    s.dz = z; s.dd = dy;
    const [ring, inner] = rings(s.x0, s.y0 + dy, s.x0 + RW, s.y0 + dy + SL, 2.6, 1);
    put(s.el, prism(P, front, ring, inner, 0, z));
    if (s.peg) place(s.peg, P(s.x0 + RW / 2, s.y0 + dy + SL / 2, z));
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (const s of slots) {
      draw(s, tval(s.z, now), tval(s.d, now));
      if (!tdone(s.z, now) || !tdone(s.d, now)) moving = true;
    }
    return moving;
  });
  bag.add(B.unregister);

  /**
   * The slot under a screen point, from rest poses only. First each slot's own resting top, at its own height,
   * taking the one that puts the point nearest its middle; then the court floor, which names the slot beside it.
   */
  function hit([sx, sy]) {
    let best = -1, near = 1;
    slots.forEach((s, i) => {
      const [x, y] = unproj(C, sx, sy, s.rest);
      const d = Math.max(Math.abs(x - s.x0 - RW / 2) / (RW / 2 + 1.5), Math.abs(y - s.y0 - SL / 2) / (PITCH / 2));
      if (d < near) { near = d; best = i; }
    });
    if (best >= 0) return best;
    const [x, y] = unproj(C, sx, sy, CT), c = Math.floor(x / LANE);
    if (c < 0 || c >= NC || x - c * LANE > CW + RG || y < 0 || y > CL) return -1;
    return c * NS + clamp(Math.floor((y - RY + 1) / PITCH), 0, NS - 1);
  }

  let act = -1;
  /** The bright stroke marks one place: the chosen slot, or at rest the free slot to start with. */
  function light() {
    const on = act < 0 ? mark : act;
    slots.forEach((s, i) => {
      s.el.sil.classList.toggle("hi", i === on);
      if (s.peg) s.peg.classList.toggle("m", i !== on);
    });
  }
  /** Picks slot a (-1 lets go). Its rail parts from it, each slot delayed by its distance; a rail let go closes the same way. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), to = slots[a], from = slots[act];
    act = a;
    for (const s of slots) {
      const here = to && s.c === to.c, k = here ? s.j - to.j : from && s.c === from.c ? s.j - from.j : 0;
      const delay = Math.abs(k) * STEP;
      tset(s.z, s === to ? s.rest + lift : s.rest, now, delay);
      tset(s.d, here ? clamp(k, -1, 1) * PART : 0, now, delay);
    }
    light();
    read.textContent = to ? `court ${to.c + 1} · ${HOUR0 + to.h}:00` : "rest";
    B.wake();
  }

  light();
  read.textContent = "rest";
  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      lift = clamp(v, 0, LIFTMAX);
      if (act >= 0) { tset(slots[act].z, slots[act].rest + lift, performance.now(), 0); B.wake(); }
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "booking",
  means: "Three courts, each with a rail of hour slots: the slot under the pointer lifts, and its rail parts around it.",
  rules: [1, 2, 4, 5],
  range: [8, 15, 24],
  tour: [[115, 169], [213, 185], [294, 201], null],
  mount,
});
