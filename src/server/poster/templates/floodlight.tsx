import { fitText } from '@/lib/poster/fit';
import { PHOTO_SCRIM, type MatchPoster, type PosterTeam } from '@/lib/poster/model';
import { rgba } from '../color';
import type { Frame } from '../frame';
import { abs, Badge, Chip, Footer, flex, Grid, INK, MUTED, Name } from '../parts';

/** Dark backdrop for every Floodlight-family poster: team-colour glows over a faint grid. */
export function Floodlit({ f, photo, glowA, glowB }: { f: Frame; photo: boolean; glowA: string; glowB?: string }) {
  const s = (n: number) => n * f.u;
  const big = Math.max(f.w, f.h) * 0.95;
  return (
    <>
      <div style={abs({ left: 0, top: 0, width: f.w, height: f.h, background: photo ? `rgba(11,11,12,${PHOTO_SCRIM.floodlight})` : INK })} />
      <Grid w={f.w} h={f.h} pitch={s(90)} color={photo ? 'rgba(255,255,255,0.06)' : '#18181b'} />
      <div style={abs({ left: -big / 2, top: -big / 2, width: big * 1.1, height: big * 1.1, backgroundImage: `radial-gradient(circle, ${rgba(glowA, 0.42)} 0%, ${rgba(glowA, 0)} 62%)` })} />
      {glowB ? <div style={abs({ right: -big / 2, bottom: -big / 2, width: big * 1.1, height: big * 1.1, backgroundImage: `radial-gradient(circle, ${rgba(glowB, 0.42)} 0%, ${rgba(glowB, 0)} 62%)` })} /> : null}
    </>
  );
}

/** "Floodlight": brand-native dark, a giant headline and a card with a row per team. */
export function Floodlight({ m, f, photo }: { m: MatchPoster; f: Frame; photo: boolean }) {
  const s = (n: number) => n * f.u;
  const full = m.kind === 'fulltime';
  const wide = f.layout === 'wide';
  const tall = f.layout === 'tall';
  const g = wide
    ? { cardL: 560, cardT: 70, cardW: 580, row: 228, badge: 110, nameSizes: [44, 38, 32, 28], score: 120 }
    : tall
      ? { cardL: 70, cardT: 560, cardW: 940, row: 330, badge: 210, nameSizes: [76, 66, 58, 50, 44], score: 240 }
      : { cardL: 64, cardT: 320, cardW: 952, row: 250, badge: 160, nameSizes: [64, 56, 48, 42, 36], score: 180 };
  const nameW = g.cardW - g.badge - 100 - (full ? g.score + 30 : 0);
  const winner = full && !m.chip ? (m.home.dim ? m.away : m.away.dim ? m.home : null) : null;

  const row = (t: PosterTeam) => {
    const n = fitText(t.name, { maxWidth: nameW, maxLines: 2, sizes: g.nameSizes, face: 'inter', upper: false });
    return (
      <div style={flex({ height: s(g.row), alignItems: 'center', padding: `0 ${s(36)}px`, gap: s(26), position: 'relative' })}>
        <div style={abs({ left: 0, top: s(30), height: s(g.row - 60), width: s(8), background: winner?.id === t.id ? t.kit.bg : 'transparent', borderRadius: s(4) })} />
        <Badge team={t} size={s(g.badge)} />
        <Name lines={n.lines} size={s(n.fontSize)} color="#f4f4f5" family="Inter" weight={800} lineHeight={1.1} dim={t.dim} style={{ flex: 1 }} />
        {full ? <div style={flex({ width: s(g.score), justifyContent: 'flex-end', fontFamily: 'Anton', fontSize: s(g.score), color: '#ffffff', opacity: t.dim ? 0.55 : 1, lineHeight: 1 })}>{t.score}</div> : null}
      </div>
    );
  };

  const card = (
    <div style={flex({ flexDirection: 'column', width: s(g.cardW), background: photo ? 'rgba(19,19,21,0.9)' : '#131315', border: `${s(2)}px solid #34343a`, borderRadius: s(32), padding: `${s(14)}px 0` })}>
      {row(m.home)}
      <div style={flex({ height: s(2), background: '#26262b', margin: `0 ${s(36)}px`, position: 'relative', justifyContent: 'center' })}>
        {!full ? <div style={abs({ top: -s(30), width: s(60), height: s(60), borderRadius: 999, background: '#1a1a1d', border: `${s(2)}px solid #34343a`, alignItems: 'center', justifyContent: 'center', fontFamily: 'Anton', fontSize: s(30), color: MUTED })}>V</div> : null}
      </div>
      {row(m.away)}
    </div>
  );

  const facts = (full ? [['Date', m.date], ['Venue', m.venue], ['Round', m.round]] : [['Kick-off', m.time], ['Date', m.date], ['Venue', m.venue]])
    .filter(([, v]) => v) as [string, string][];
  const factBlock = (size: number) => (
    <div style={flex({ gap: s(48), flexWrap: 'wrap' })}>
      {facts.map(([k, v]) => (
        <div key={k} style={flex({ flexDirection: 'column', gap: s(6), maxWidth: s(wide ? 440 : 520) })}>
          <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(size * 0.6), letterSpacing: s(2), color: MUTED })}>{k.toUpperCase()}</div>
          <div style={flex({ fontFamily: 'Inter', fontWeight: 800, fontSize: s(size), color: '#f4f4f5' })}>{v}</div>
        </div>
      ))}
    </div>
  );

  const head = fitText(m.headline, { maxWidth: wide ? 440 : 960, maxLines: wide ? 2 : 1, sizes: wide ? [96, 84, 72] : tall ? [230, 200, 170, 140] : [150, 130, 110, 96] });
  const headline = (
    <Name lines={head.lines} size={s(head.fontSize)} color="#f4f4f5" align={wide ? 'left' : 'center'} lineHeight={1.02}
      style={{ textShadow: `${s(8)}px ${s(8)}px 0 ${m.home.kit.bg}` } as never} />
  );
  const sub = [m.competition, full ? null : m.round].filter(Boolean).join(' · ');

  return (
    <div style={flex({ width: f.w, height: f.h, position: 'relative' })}>
      <Floodlit f={f} photo={photo} glowA={m.home.kit.bg} glowB={m.away.kit.bg} />
      {wide ? (
        <>
          <div style={abs({ left: s(60), top: s(60), flexDirection: 'column', width: s(440), gap: s(18) })}>
            {headline}
            <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(24), color: MUTED })}>{sub}</div>
          </div>
          <div style={abs({ left: s(60), top: s(380), width: s(460) })}>{factBlock(26)}</div>
          <Footer text={m.footer} u={f.u * 0.8} style={{ position: 'absolute', left: s(60), bottom: s(36) }} />
          <div style={abs({ left: s(g.cardL), top: s(g.cardT) })}>{card}</div>
          {m.chip ? <div style={abs({ left: s(g.cardL), width: s(g.cardW), top: s(560), justifyContent: 'center' })}><Chip text={m.chip} u={f.u * 0.8} /></div> : null}
        </>
      ) : (
        <>
          <div style={abs({ left: 0, width: f.w, top: s(tall ? 160 : 50), justifyContent: 'center' })}>{headline}</div>
          <div style={abs({ left: s(60), width: f.w - 2 * s(60), top: s(tall ? 440 : 240), justifyContent: 'center', fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 36 : 28), color: MUTED })}>{sub}</div>
          <div style={abs({ left: s(g.cardL), top: s(g.cardT) })}>{card}</div>
          {m.chip ? <div style={abs({ left: 0, width: f.w, top: s(g.cardT + g.row * 2 + 60), justifyContent: 'center' })}><Chip text={m.chip} u={f.u} /></div> : null}
          <div style={abs({ left: s(g.cardL + 10), top: s(g.cardT + g.row * 2 + (m.chip ? 160 : 90)), width: s(g.cardW) })}>{factBlock(tall ? 44 : 34)}</div>
          <Footer text={m.footer} u={f.u} style={{ position: 'absolute', left: s(g.cardL + 10), top: s(tall ? 1826 : 1262) }} />
        </>
      )}
    </div>
  );
}
