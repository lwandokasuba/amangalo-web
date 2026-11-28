import { fitText } from '@/lib/poster/fit';
import type { MatchPoster, PosterTeam } from '@/lib/poster/model';
import { contrastRatio } from '@/lib/poster/palette';
import type { Frame } from '../frame';
import { abs, Badge, Chip, Footer, flex, Name } from '../parts';

export const PAPER = '#f2efe6';
export const PAPER_INK = '#141414';
const SOFT_INK = '#52525b';

/** "Terrace": gig-poster paper, a colour band per team and giant ink type with a rubber stamp. */
export function Terrace({ m, f }: { m: MatchPoster; f: Frame }) {
  const s = (n: number) => n * f.u;
  const full = m.kind === 'fulltime';
  const wide = f.layout === 'wide';
  const tall = f.layout === 'tall';
  const winner = full && !m.chip ? (m.home.dim ? m.away : m.away.dim ? m.home : null) : null;
  const stampColour = winner && contrastRatio(winner.kit.bg, PAPER) >= 3 ? winner.kit.bg : PAPER_INK;

  const rule = (style: React.CSSProperties) => (
    <div style={abs({ flexDirection: wide ? 'row' : 'column', gap: s(6), ...style })}>
      <div style={flex(wide ? { width: s(4), height: '100%', background: PAPER_INK } : { height: s(4), width: '100%', background: PAPER_INK })} />
      <div style={flex(wide ? { width: s(4), height: '100%', background: PAPER_INK } : { height: s(4), width: '100%', background: PAPER_INK })} />
    </div>
  );

  const score = (
    <div style={flex({ alignItems: 'center', fontFamily: 'Anton', fontSize: s(wide ? 200 : tall ? 400 : 290), color: PAPER_INK, lineHeight: 1.05 })}>
      <span style={{ opacity: m.home.dim ? 0.45 : 1 }}>{m.home.score}</span>
      <span style={{ color: '#a1a1aa', margin: `0 ${s(wide ? 14 : 30)}px` }}>–</span>
      <span style={{ opacity: m.away.dim ? 0.45 : 1 }}>{m.away.score}</span>
    </div>
  );
  const vs = <div style={flex({ fontFamily: 'Anton', fontSize: s(wide ? 210 : tall ? 420 : 300), color: PAPER_INK, lineHeight: 1.05 })}>VS</div>;
  const stampText = full ? 'FULL TIME' : [m.date, m.time].filter(Boolean).join(' · ');
  const stamp = full ? (
    <div style={flex({ transform: 'rotate(-6deg)', border: `${s(wide ? 4 : 7)}px solid ${stampColour}`, color: stampColour, fontFamily: 'Anton', fontSize: s(wide ? 46 : tall ? 92 : 72), padding: `${s(2)}px ${s(wide ? 18 : 30)}px`, borderRadius: s(10), letterSpacing: s(3) })}>{stampText}</div>
  ) : (
    <div style={flex({ transform: 'rotate(-4deg)', background: PAPER_INK, color: PAPER, fontFamily: 'Inter', fontWeight: 800, fontSize: s(wide ? 24 : tall ? 46 : 38), padding: `${s(12)}px ${s(30)}px`, borderRadius: s(6), letterSpacing: s(2) })}>{stampText}</div>
  );

  const bandTeam = (t: PosterTeam, side: 'home' | 'away', g: { badge: number; nameW: number; sizes: number[] }) => {
    const n = fitText(t.name, { maxWidth: g.nameW, maxLines: wide ? 3 : 2, sizes: g.sizes });
    const name = <Name lines={n.lines} size={s(n.fontSize)} color={t.kit.fg} dim={t.dim} align={wide ? 'center' : side === 'home' ? 'left' : 'right'} />;
    return wide ? (
      <div style={flex({ flexDirection: 'column', alignItems: 'center', gap: s(18) })}><Badge team={t} size={s(g.badge)} />{name}</div>
    ) : (
      <div style={flex({ alignItems: 'center', gap: s(30), flexDirection: side === 'home' ? 'row' : 'row-reverse' })}><Badge team={t} size={s(g.badge)} />{name}</div>
    );
  };

  if (wide) {
    const g = { badge: 120, nameW: 290, sizes: [56, 48, 40, 34] };
    return (
      <div style={flex({ width: f.w, height: f.h, position: 'relative', background: PAPER })}>
        <div style={abs({ left: 0, top: 0, height: f.h, width: s(370), background: m.home.kit.bg, alignItems: 'center', justifyContent: 'center' })}>{bandTeam(m.home, 'home', g)}</div>
        <div style={abs({ right: 0, top: 0, height: f.h, width: s(370), background: m.away.kit.bg, alignItems: 'center', justifyContent: 'center' })}>{bandTeam(m.away, 'away', g)}</div>
        {rule({ left: s(370), top: 0, height: f.h })}
        {rule({ right: s(370), top: 0, height: f.h })}
        <div style={abs({ left: s(384), width: f.w - 2 * s(384), top: s(40), height: f.h - s(80), flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' })}>
          <div style={flex({ fontFamily: 'Inter', fontWeight: 800, fontSize: s(20), letterSpacing: s(2), color: PAPER_INK, textAlign: 'center' })}>{m.competition.toUpperCase()}</div>
          {full ? score : vs}
          {stamp}
          <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(20), color: SOFT_INK })}>{full ? [m.chip, m.venue].filter(Boolean).join(' · ') : m.venue ?? ''}</div>
        </div>
      </div>
    );
  }

  const g = tall
    ? { band: 440, bottomTop: 1360, bottomH: 440, badge: 220, nameW: 670, sizes: [120, 104, 92, 80, 68], pad: 80, mid: 470, footTop: 1830 }
    : { band: 300, bottomTop: 1000, bottomH: 270, badge: 160, nameW: 760, sizes: [100, 88, 76, 64, 56], pad: 64, mid: 320, footTop: 1290 };
  return (
    <div style={flex({ width: f.w, height: f.h, position: 'relative', background: PAPER })}>
      <div style={abs({ left: 0, width: f.w, top: 0, height: s(g.band), background: m.home.kit.bg, alignItems: 'center', padding: `0 ${s(g.pad)}px` })}>{bandTeam(m.home, 'home', g)}</div>
      {rule({ left: 0, width: f.w, top: s(g.band) })}
      <div style={abs({ left: 0, width: f.w, top: s(g.bottomTop), height: s(g.bottomH), background: m.away.kit.bg, alignItems: 'center', justifyContent: 'flex-end', padding: `0 ${s(g.pad)}px` })}>{bandTeam(m.away, 'away', g)}</div>
      {rule({ left: 0, width: f.w, top: s(g.bottomTop - 14) })}
      <div style={abs({ left: s(g.pad), width: f.w - 2 * s(g.pad), top: s(g.mid), height: s(g.bottomTop - 30 - g.mid), flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' })}>
        <div style={flex({ flexDirection: 'column', alignItems: 'center', gap: s(6) })}>
          <div style={flex({ fontFamily: 'Inter', fontWeight: 800, fontSize: s(tall ? 32 : 26), letterSpacing: s(3), color: PAPER_INK })}>{m.competition.toUpperCase()}</div>
          {m.round ? <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 28 : 22), color: SOFT_INK })}>{m.headline !== 'MATCHDAY' && m.headline !== 'FULL TIME' ? m.headline : m.round}</div> : null}
        </div>
        {full ? score : vs}
        <div style={flex({ flexDirection: 'column', alignItems: 'center', gap: s(tall ? 26 : 16) })}>
          {stamp}
          {m.chip ? <Chip text={m.chip} u={f.u} bg={PAPER_INK} fg={PAPER} /> : null}
          {m.venue ? <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 30 : 24), color: SOFT_INK })}>{full ? [m.date, m.venue].filter(Boolean).join(' · ') : m.venue}</div> : null}
        </div>
      </div>
      <Footer text={m.footer} u={f.u} color={SOFT_INK} style={{ position: 'absolute', left: s(g.pad), top: s(g.footTop) }} />
    </div>
  );
}
