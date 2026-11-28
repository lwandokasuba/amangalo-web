import { fitText } from '@/lib/poster/fit';
import { PHOTO_SCRIM, type ChampionPoster, type ListPoster, type ListRow, type PosterTeam } from '@/lib/poster/model';
import { rgba } from '../color';
import type { Frame } from '../frame';
import { abs, Badge, Footer, flex, GOLD, INK, MUTED, Name } from '../parts';
import { Floodlit } from './floodlight';
import { PAPER, PAPER_INK } from './terrace';

interface Theme { paper: boolean; text: string; muted: string; card: string; border: string; pill: string; pillText: string }
const theme = (paper: boolean, photo: boolean): Theme => (paper
  ? { paper, text: PAPER_INK, muted: '#52525b', card: '#ffffff', border: '#d6d3c9', pill: PAPER_INK, pillText: PAPER }
  : { paper, text: '#f4f4f5', muted: MUTED, card: photo ? 'rgba(19,19,21,0.9)' : '#131315', border: '#34343a', pill: INK, pillText: '#ffffff' });

function Backdrop({ f, t, photo, glow }: { f: Frame; t: Theme; photo: boolean; glow: string }) {
  if (t.paper) return <div style={abs({ left: 0, top: 0, width: f.w, height: f.h, background: PAPER })} />;
  return photo
    ? <><div style={abs({ left: 0, top: 0, width: f.w, height: f.h, background: `rgba(11,11,12,${PHOTO_SCRIM.list})` })} /><Floodlit f={f} photo glowA={glow} /></>
    : <Floodlit f={f} photo={false} glowA={glow} />;
}

/** Fixtures, results and the table: up to 8 rows on one image. */
export function ListCard({ m, f, paper, photo }: { m: ListPoster; f: Frame; paper: boolean; photo: boolean }) {
  const s = (n: number) => n * f.u;
  const t = theme(paper, photo);
  const tall = f.layout === 'tall';
  const W = 1080;
  const pad = tall ? 70 : 56;
  const rowH = tall ? 140 : 104;
  const gap = tall ? 16 : 10;
  const headTop = tall ? 130 : 50;
  const rowsTop = tall ? 480 : 330;
  const head = fitText(m.headline, { maxWidth: W - pad * 2, maxLines: 1, sizes: tall ? [190, 160, 130] : [140, 120, 100] });
  const table = Boolean(m.columns);
  // Fewer rows → bigger rows, so a 3-game round still fills a story.
  const slots = m.rows.length + (table ? 0.4 : 0) + (m.more ? 0.5 : 0);
  const avail = (tall ? 1760 : 1230) - rowsTop;
  const k = Math.min(tall ? 2 : 1.5, Math.max(1, avail / (slots * (rowH + gap))));
  // Centre a short list in the space left under the headline.
  const used = slots * (rowH + gap) * k;
  const shift = Math.max(0, (avail - used) / 2.5);
  const z = (n: number) => n * k;
  // Widths grow less than heights, so names keep their room.
  const zw = (n: number) => n * Math.min(k, 1.15);
  const colW = zw(tall ? 56 : 54);
  const lastColW = zw(tall ? 84 : 78);
  const cells = m.columns?.length ?? 0;
  const rankW = zw(tall ? 80 : 64);
  const tableBadge = zw(tall ? 64 : 52);
  const tableNameW = W - pad * 2 - 40 - rankW - tableBadge - 3 * 16 - (cells > 1 ? (cells - 1) * colW + lastColW : zw(220));
  const pillW = zw(tall ? 170 : 136);
  const sideW = (W - pad * 2 - 40 - pillW - 20) / 2;
  const sideBadge = zw(tall ? 72 : 56);

  const teamSide = (team: PosterTeam, align: 'left' | 'right') => {
    const n = fitText(team.name, { maxWidth: sideW - sideBadge - 20, maxLines: 2, sizes: [...new Set([...(tall ? [40, 36, 32, 28, 24, 22] : [32, 28, 24, 21, 18]).map(z), ...(tall ? [30, 26, 22] : [24, 21, 18])])].sort((a, b) => b - a), face: 'inter', upper: false });
    return (
      <div style={flex({ width: s(sideW), alignItems: 'center', gap: s(16), flexDirection: align === 'left' ? 'row-reverse' : 'row', justifyContent: 'flex-start' })}>
        <Badge team={team} size={s(sideBadge)} />
        <Name lines={n.lines} size={s(n.fontSize)} color={t.text} family="Inter" weight={800} lineHeight={1.1} align={align === 'left' ? 'right' : 'left'} dim={team.dim} />
      </div>
    );
  };

  const matchRow = (r: ListRow) => (
    <div style={flex({ alignItems: 'center', justifyContent: 'space-between', width: '100%' })}>
      {teamSide(r.home!, 'left')}
      <div style={flex({ width: s(pillW), height: s(z(tall ? 84 : 64)), borderRadius: s(14), background: t.pill, color: t.pillText, alignItems: 'center', justifyContent: 'center', fontFamily: 'Anton', fontSize: s(z(tall ? 52 : 40)) })}>{r.centre}</div>
      {teamSide(r.away!, 'right')}
    </div>
  );

  const tableRow = (r: ListRow) => {
    const n = fitText(r.team!.name, { maxWidth: tableNameW, maxLines: 1, sizes: [...new Set([...(tall ? [44, 40, 36, 32] : [34, 30, 26]).map(z), ...(tall ? [34, 30, 26, 22] : [28, 24, 21, 18])])].sort((a, b) => b - a), face: 'inter', upper: false });
    return (
      <div style={flex({ alignItems: 'center', width: '100%', gap: s(16) })}>
        <div style={flex({ width: s(rankW), justifyContent: 'center', fontFamily: 'Anton', fontSize: s(z(tall ? 56 : 44)), color: r.highlight ? GOLD : t.text })}>{r.rank}</div>
        <Badge team={r.team!} size={s(tableBadge)} />
        <Name lines={n.lines} size={s(n.fontSize)} color={t.text} family="Inter" weight={800} lineHeight={1.1} style={{ flex: 1 }} />
        <div style={flex({ alignItems: 'center' })}>
        {r.cells!.map((c, i) => {
          const last = i === r.cells!.length - 1;
          return (
            <div key={i} style={flex({ width: s(last ? (cells > 1 ? lastColW : zw(220)) : colW), justifyContent: last ? 'flex-end' : 'center', fontFamily: last ? 'Anton' : 'Inter', fontWeight: last ? 400 : 700, fontSize: s(z(last ? (tall ? 50 : 40) : tall ? 32 : 26)), color: last ? t.text : t.muted })}>{c}</div>
          );
        })}
        </div>
      </div>
    );
  };

  const glow = m.rows[0]?.team?.kit.bg ?? m.rows[0]?.home?.kit.bg ?? GOLD;
  return (
    <div style={flex({ width: f.w, height: f.h, position: 'relative' })}>
      <Backdrop f={f} t={t} photo={photo} glow={glow} />
      <div style={abs({ left: s(pad), width: f.w - 2 * s(pad), top: s(headTop), flexDirection: 'column', gap: s(14) })}>
        <div style={flex({ fontFamily: 'Inter', fontWeight: 800, fontSize: s(tall ? 32 : 26), letterSpacing: s(3), color: t.muted })}>{m.competition.toUpperCase()}</div>
        <Name lines={head.lines} size={s(head.fontSize)} color={t.text} lineHeight={1} />
        <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 34 : 28), color: t.paper ? t.muted : GOLD })}>{m.subtitle}</div>
      </div>
      <div style={abs({ left: s(pad), width: f.w - 2 * s(pad), top: s(rowsTop + shift), flexDirection: 'column', gap: s(z(gap)) })}>
        {table ? (
          <div style={flex({ alignItems: 'center', gap: s(16), padding: `0 ${s(20)}px`, height: s(tall ? 40 : 32) })}>
            <div style={flex({ width: s(rankW + tableBadge + 16) })} />
            <div style={flex({ flex: 1 })} />
            <div style={flex({ alignItems: 'center' })}>
            {m.columns!.map((c, i) => (
              <div key={c} style={flex({ width: s(i === cells - 1 ? (cells > 1 ? lastColW : zw(220)) : colW), justifyContent: i === cells - 1 ? 'flex-end' : 'center', fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 24 : 20), letterSpacing: s(1), color: t.muted })}>{c}</div>
            ))}
            </div>
          </div>
        ) : null}
        {m.rows.map((r, i) => (
          <div key={i} style={flex({ height: s(z(rowH)), alignItems: 'center', padding: `0 ${s(20)}px`, background: r.highlight ? (t.paper ? '#fff7db' : rgba(GOLD, 0.12)) : t.card, border: `${s(2)}px solid ${r.highlight ? rgba(GOLD, 0.6) : t.border}`, borderRadius: s(20) })}>
            {table ? tableRow(r) : matchRow(r)}
          </div>
        ))}
        {m.more ? <div style={flex({ justifyContent: 'center', fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 30 : 24), color: t.muted, marginTop: s(8) })}>+{m.more} more at {m.footer}</div> : null}
      </div>
      <Footer text={m.footer} u={f.u} color={t.muted} style={{ position: 'absolute', left: s(pad), top: s(tall ? 1826 : 1268) }} />
    </div>
  );
}

/** Champions: one team, gold. */
export function ChampionCard({ m, f, paper, photo }: { m: ChampionPoster; f: Frame; paper: boolean; photo: boolean }) {
  const s = (n: number) => n * f.u;
  const t = theme(paper, photo);
  const tall = f.layout === 'tall';
  const badge = tall ? 420 : 300;
  const name = fitText(m.team.name, { maxWidth: 920, maxLines: 2, sizes: tall ? [150, 128, 110, 96, 84] : [120, 104, 92, 80, 68] });
  return (
    <div style={flex({ width: f.w, height: f.h, position: 'relative' })}>
      <Backdrop f={f} t={t} photo={photo} glow={m.team.kit.bg} />
      <div style={abs({ left: 0, width: f.w, top: s(tall ? 150 : 60), height: f.h - s(tall ? 150 : 60) - s(tall ? 180 : 120), flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between' })}>
        <div style={flex({ fontFamily: 'Anton', fontSize: s(tall ? 190 : 150), color: t.paper ? PAPER_INK : GOLD, lineHeight: 1, textShadow: t.paper ? `${s(8)}px ${s(8)}px 0 ${GOLD}` : 'none' })}>{m.headline}</div>
        <div style={flex({ width: s(badge + 60), height: s(badge + 60), borderRadius: 999, border: `${s(10)}px solid ${GOLD}`, alignItems: 'center', justifyContent: 'center' })}>
          <Badge team={m.team} size={s(badge)} />
        </div>
        <Name lines={name.lines} size={s(name.fontSize)} color={t.text} align="center" />
        <div style={flex({ flexDirection: 'column', alignItems: 'center', gap: s(10) })}>
          <div style={flex({ fontFamily: 'Inter', fontWeight: 700, fontSize: s(tall ? 40 : 32), color: t.muted })}>{m.competition}</div>
          {m.line ? <div style={flex({ fontFamily: 'Inter', fontWeight: 800, fontSize: s(tall ? 44 : 34), color: t.text, letterSpacing: s(2) })}>{m.line}</div> : null}
        </div>
      </div>
      <div style={abs({ left: 0, width: f.w, top: s(tall ? 1826 : 1268), justifyContent: 'center' })}><Footer text={m.footer} u={f.u} color={t.muted} /></div>
    </div>
  );
}
