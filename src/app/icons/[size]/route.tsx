import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';
export function generateStaticParams() {
  return [{ size: '180' }, { size: '192' }, { size: '512' }];
}

/** PNG app icons rendered from the same mark as icon.svg. */
export function GET(_req: Request, { params }: { params: { size: string } }) {
  const size = [180, 192, 512].includes(Number(params.size)) ? Number(params.size) : 192;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: 'flex', background: '#e5a50a' }}>
        <svg width={size} height={size} viewBox="0 0 24 24">
          <path d="M6 7h4v4h4M6 17h4v-4M14 11v2h4" stroke="#0b0b0c" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': `public, max-age=31536000, immutable` } },
  );
}
