import { ImageResponse } from 'next/og';
import { LOGO_SRC } from '@/components/brand/LogoTile';
import { FORMAT_LABEL } from '@/lib/models';
import { upcoming } from '@/lib/formats';
import { loadCompetitionPage } from '@/server/pages';

export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Competition standings on Amangalo';
export const revalidate = 300;

/** WhatsApp/Facebook link preview: top of the table, upcoming ties, or the champion. */
export default async function OgImage({ params }: { params: { slug: string } }) {
  const data = await loadCompetitionPage(params.slug);
  const c = data.competition;
  const names = new Map(data.participants.map((p) => [p.id, p.name]));

  let rows: { left: string; right: string; strong?: boolean }[] = [];
  if (c.format === 'round_robin') {
    rows = c.standings.slice(0, 5).map((r) => ({ left: `${r.rank}  ${r.name}`, right: `${Number.isInteger(r.points) ? r.points : r.points.toFixed(1)} pts`, strong: r.rank === 1 }));
  } else if (c.format === 'leaderboard') {
    rows = c.leaderboard.filter((r) => r.rank != null).slice(0, 5).map((r) => ({ left: `${r.rank}  ${r.name}`, right: String(r.value), strong: r.rank === 1 }));
  } else {
    rows = upcoming(data.matches).slice(0, 5).map((m) => ({ left: `${names.get(m.homeId ?? '') ?? 'TBD'} v ${names.get(m.awayId ?? '') ?? 'TBD'}`, right: m.label }));
  }

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0b0b0c', color: '#f4f4f5', padding: 64, fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: '#a1a1aa', fontSize: 28 }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- ImageResponse renders plain <img> */}
          <img src={LOGO_SRC} width={136} height={40} />
          <span>{`${FORMAT_LABEL[c.format]} · ${c.participantCount} players`}</span>
        </div>
        <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, marginTop: 28, lineHeight: 1.1, letterSpacing: -1.5 }}>{c.name.slice(0, 48)}</div>
        {c.summary?.championName ? (
          <div style={{ display: 'flex', marginTop: 40, padding: '28px 32px', border: '2px solid #e5a50a', borderRadius: 16, fontSize: 44, alignItems: 'center', gap: 20 }}>
            <span style={{ color: '#e5a50a' }}>Champion</span>
            <span style={{ fontWeight: 700 }}>{c.summary.championName}</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 36, border: '1px solid #34343a', borderRadius: 12 }}>
            {(rows.length ? rows : [{ left: 'Fixtures coming soon', right: '' }]).map((r, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 24px', fontSize: 32, borderTop: i ? '1px solid #26262b' : 'none', color: r.strong ? '#e5a50a' : '#f4f4f5' }}>
                <span>{r.left.slice(0, 40)}</span>
                <span style={{ color: r.strong ? '#e5a50a' : '#a1a1aa' }}>{r.right}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', marginTop: 'auto', fontSize: 26, color: '#8a8a93' }}>{`Live table and results · code ${c.joinCode}`}</div>
      </div>
    ),
    size,
  );
}
