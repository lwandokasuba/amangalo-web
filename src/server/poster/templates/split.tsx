import { fitText } from '@/lib/poster/fit';
import { PHOTO_SCRIM, type MatchPoster } from '@/lib/poster/model';
import type { Frame } from '../frame';
import { abs, Badge, Chip, Footer, flex, INK, Lines, Name } from '../parts';

/** "Split": the two team colours meet on a diagonal; VS or the score sits on the seam. */
export function Split({ m, f, photo }: { m: MatchPoster; f: Frame; photo: boolean }) {
  const s = (n: number) => n * f.u;
  const W = f.w / f.u;
  const H = f.h / f.u;
  const full = m.kind === 'fulltime';
  const textOn = (fg: string) => (photo ? '#ffffff' : fg);
  const wide = f.layout === 'wide';
  const tall = f.layout === 'tall';

  // Seam end points (base units): left y and right y, or for previews top x and bottom x.
  const L = tall ? H * 0.56 : H * 0.58;
  const R = tall ? H * 0.44 : H * 0.42;
  // Drawn a little past the edges: Satori can leave a hairline gap at fractional scales.
  const X = f.w + 12;
  const Y = f.h + 12;
  const homePoly = wide ? `0,0 ${s(660)},0 ${s(540)},${Y} 0,${Y}` : `0,0 ${X},0 ${X},${s(R)} 0,${s(L)}`;
  const awayPoly = wide ? `${s(660)},0 ${X},0 ${X},${Y} ${s(540)},${Y}` : `0,${s(L)} ${X},${s(R)} ${X},${Y} 0,${Y}`;
  const seam = wide ? [s(660), 0, s(540), Y] : [0, s(L), X, s(R)];
  const band = s(30);

  const background = (
    <svg width={X} height={Y} style={{ position: 'absolute', left: 0, top: 0 }}>
      {photo ? (
        <g>
          <rect width={X} height={Y} fill={`rgba(0,0,0,${PHOTO_SCRIM.split})`} />
          {wide ? (
            <g>
              <polygon points={`${s(660) - band},0 ${s(660)},0 ${s(540)},${Y} ${s(540) - band},${Y}`} fill={m.home.kit.bg} />
              <polygon points={`${s(660)},0 ${s(660) + band},0 ${s(540) + band},${Y} ${s(540)},${Y}`} fill={m.away.kit.bg} />
            </g>
          ) : (
            <g>
              <polygon points={`0,${s(L) - band} ${X},${s(R) - band} ${X},${s(R)} 0,${s(L)}`} fill={m.home.kit.bg} />
              <polygon points={`0,${s(L)} ${X},${s(R)} ${X},${s(R) + band} 0,${s(L) + band}`} fill={m.away.kit.bg} />
            </g>
          )}
        </g>
      ) : (
        <g>
          <polygon points={homePoly} fill={m.home.kit.bg} />
          <polygon points={awayPoly} fill={m.away.kit.bg} />
        </g>
      )}
      <line x1={seam[0]} y1={seam[1]} x2={seam[2]} y2={seam[3]} stroke={INK} strokeWidth={s(14)} />
    </svg>
  );

  const centre = full ? (
    <div style={flex({ background: INK, borderRadius: s(28), alignItems: 'center', justifyContent: 'center', padding: `0 ${s(20)}px`, border: `${s(4)}px solid #26262b` })}>
      {[m.home, null, m.away].map((t, i) => (t ? (
        <div key={i} style={flex({ width: s(wide ? 130 : tall ? 250 : 200), justifyContent: 'center', fontFamily: 'Anton', fontSize: s(wide ? 120 : tall ? 240 : 190), color: '#ffffff', opacity: t.dim ? 0.55 : 1, lineHeight: 1.15 })}>{t.score}</div>
      ) : (
        <div key={i} style={flex({ width: s(wide ? 50 : 80), justifyContent: 'center', fontFamily: 'Anton', fontSize: s(wide ? 80 : tall ? 150 : 120), color: '#71717a' })}>–</div>
      )))}
    </div>
  ) : (
    <div style={flex({ width: s(wide ? 150 : tall ? 230 : 180), height: s(wide ? 150 : tall ? 230 : 180), borderRadius: 999, background: INK, border: `${s(6)}px solid #f4f4f5`, alignItems: 'center', justifyContent: 'center', fontFamily: 'Anton', fontSize: s(wide ? 70 : tall ? 110 : 88), color: '#ffffff', paddingTop: s(4) })}>VS</div>
  );

  const info = [m.date, full ? null : m.time, m.venue].filter(Boolean) as string[];

  if (wide) {
    const hn = fitText(m.home.name, { maxWidth: 330, maxLines: 2, sizes: [64, 56, 48, 40, 34] });
    const an = fitText(m.away.name, { maxWidth: 330, maxLines: 2, sizes: [64, 56, 48, 40, 34] });
    return (
      <div style={flex({ width: f.w, height: f.h, position: 'relative' })}>
        {background}
        {!photo ? <Lines w={f.w} h={f.h} /> : null}
        <div style={abs({ left: s(70), top: s(110) })}><Badge team={m.home} size={s(150)} /></div>
        <Name lines={hn.lines} size={s(hn.fontSize)} color={textOn(m.home.kit.fg)} dim={m.home.dim} style={{ position: 'absolute', left: s(60), top: s(285) }} />
        <div style={abs({ right: s(70), top: s(110) })}><Badge team={m.away} size={s(150)} /></div>
        <Name lines={an.lines} size={s(an.fontSize)} color={textOn(m.away.kit.fg)} dim={m.away.dim} align="right" style={{ position: 'absolute', right: s(60), top: s(285) }} />
        <div style={abs({ left: 0, width: f.w, top: s(36), justifyContent: 'center' })}>
          <div style={flex({ background: INK, color: '#ffffff', fontFamily: 'Anton', fontSize: s(40), letterSpacing: s(3), padding: `${s(6)}px ${s(26)}px`, borderRadius: 999 })}>{m.headline}</div>
        </div>
        <div style={abs({ left: 0, width: f.w, top: full ? s(235) : s(240), justifyContent: 'center' })}>{centre}</div>
        {m.chip ? <div style={abs({ left: 0, width: f.w, top: s(420), justifyContent: 'center' })}><Chip text={m.chip} u={f.u * 0.8} /></div> : null}
        <div style={abs({ left: 0, width: f.w, bottom: s(36), justifyContent: 'center' })}>
          <div style={flex({ background: INK, color: '#f4f4f5', fontFamily: 'Inter', fontWeight: 700, fontSize: s(22), padding: `${s(10)}px ${s(24)}px`, borderRadius: 999, maxWidth: s(1000) })}>
            {[m.competition, ...info].join(' · ')}
          </div>
        </div>
      </div>
    );
  }

  const g = tall
    ? { pad: 80, comp: 64, head: 96, headSize: 128, badge: 250, homeBadgeTop: 300, homeNameTop: 580, nameW: 920, sizes: [124, 108, 96, 84, 72], centreY: 960, chipTop: 1130, awayNameTop: 1200, awayBadgeTop: 1440, infoTop: 1690, infoH: 104, footTop: 1826, sideName: false }
    : { pad: 64, comp: 44, head: 72, headSize: 96, badge: 190, homeBadgeTop: 210, homeNameTop: 222, nameW: 736, sizes: [100, 88, 76, 64, 56], centreY: 675, chipTop: 808, awayNameTop: 892, awayBadgeTop: 880, infoTop: 1130, infoH: 88, footTop: 1262, sideName: true };
  const hn = fitText(m.home.name, { maxWidth: g.nameW, maxLines: 2, sizes: g.sizes });
  const an = fitText(m.away.name, { maxWidth: g.nameW, maxLines: 2, sizes: g.sizes });
  const centreH = full ? (tall ? 300 : 240) : tall ? 230 : 180;
  const homeText = textOn(m.home.kit.fg);

  return (
    <div style={flex({ width: f.w, height: f.h, position: 'relative' })}>
      {background}
      {!photo ? <Lines w={f.w} h={f.h} /> : null}
      <div style={abs({ left: s(g.pad), top: s(g.comp), fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 30 : 26), letterSpacing: s(3), color: homeText, opacity: 0.85 })}>{m.competition.toUpperCase()}</div>
      <div style={abs({ left: s(g.pad - 4), top: s(g.head), fontFamily: 'Anton', fontSize: s(g.headSize), color: homeText, lineHeight: 1.1 })}>{m.headline}</div>
      {m.round && m.headline !== m.round.toUpperCase() ? (
        <div style={abs({ right: s(g.pad), top: s(g.head + (tall ? 36 : 22)), border: `${s(3)}px solid ${homeText}`, color: homeText, borderRadius: 999, padding: `${s(8)}px ${s(22)}px`, fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 28 : 24) })}>{m.round}</div>
      ) : null}

      <div style={abs({ left: s(g.pad), top: s(g.homeBadgeTop) })}><Badge team={m.home} size={s(g.badge)} /></div>
      <Name lines={hn.lines} size={s(hn.fontSize)} color={homeText} dim={m.home.dim} style={{ position: 'absolute', left: s(g.sideName ? g.pad + g.badge + 26 : g.pad), top: s(g.homeNameTop) }} />

      <div style={abs({ left: 0, width: f.w, top: s(g.centreY - centreH / 2), justifyContent: 'center' })}>{centre}</div>
      {m.chip ? <div style={abs({ left: 0, width: f.w, top: s(g.chipTop), justifyContent: 'center' })}><Chip text={m.chip} u={f.u} /></div> : null}

      <Name lines={an.lines} size={s(an.fontSize)} color={textOn(m.away.kit.fg)} dim={m.away.dim} align="right" style={{ position: 'absolute', right: s(g.sideName ? g.pad + g.badge + 26 : g.pad), top: s(g.awayNameTop) }} />
      <div style={abs({ right: s(g.pad), top: s(g.awayBadgeTop) })}><Badge team={m.away} size={s(g.badge)} /></div>

      {info.length ? (
        <div style={abs({ left: 0, width: f.w, top: s(g.infoTop), height: s(g.infoH), background: 'rgba(11,11,12,0.92)', alignItems: 'center' })}>
          {info.map((t, i) => (
            <div key={t} style={flex({ flex: i === info.length - 1 && info.length > 1 ? 1.6 : 1, height: '100%', alignItems: 'center', justifyContent: 'center', borderLeft: i ? `${s(2)}px solid #34343a` : 'none', fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 34 : 28), color: '#f4f4f5', padding: `0 ${s(18)}px`, overflow: 'hidden', whiteSpace: 'nowrap' })}>{t}</div>
          ))}
        </div>
      ) : null}
      <Footer text={m.footer} u={f.u} color={photo ? '#d4d4d8' : textOn(m.away.kit.fg)} style={{ position: 'absolute', left: s(g.pad), top: s(g.footTop) }} />
    </div>
  );
}
