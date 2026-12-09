import { ImageResponse } from 'next/og';
import { LOGO_SRC } from '@/components/brand/LogoTile';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Amangalo: leagues, live scores and court bookings in Zambia';

/** The default link preview for every page that doesn't draw its own. */
export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#0b0b0c', color: '#f4f4f5', padding: '0 96px', fontFamily: 'sans-serif' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- ImageResponse renders plain <img> */}
        <img src={LOGO_SRC} width={508} height={150} />
        <div style={{ display: 'flex', fontSize: 60, fontWeight: 700, marginTop: 64, lineHeight: 1.1, letterSpacing: -1.5 }}>Leagues, live scores and court bookings</div>
        <div style={{ display: 'flex', fontSize: 34, marginTop: 24, color: '#a1a1aa' }}>Fixtures, tables and brackets your whole group can follow. Free, in Zambia.</div>
        <div style={{ display: 'flex', width: 120, height: 8, marginTop: 56, borderRadius: 4, background: '#e5a50a' }} />
      </div>
    ),
    size,
  );
}
