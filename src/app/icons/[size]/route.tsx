import { ImageResponse } from 'next/og';
import { LogoTile } from '@/components/brand/LogoTile';

export const dynamic = 'force-static';
export function generateStaticParams() {
  return [{ size: '180' }, { size: '192' }, { size: '512' }];
}

/** PNG app icons: the logo on the dark brand square (full-bleed, so one image serves "any" and "maskable"). */
export function GET(_req: Request, { params }: { params: { size: string } }) {
  const size = [180, 192, 512].includes(Number(params.size)) ? Number(params.size) : 192;
  return new ImageResponse(<LogoTile size={size} />, {
    width: size,
    height: size,
    headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
