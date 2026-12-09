import { LOGO_SRC } from './logoSvg';

/**
 * The logo on the dark brand square, for ImageResponse (app icons). Full-bleed: iOS and Android round or
 * mask the corners themselves. At 0.62 of the width the mark sits inside the maskable safe zone (80% circle).
 */
export function LogoTile({ size }: { size: number }) {
  const w = Math.round(size * 0.62);
  return (
    <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0b0b0c' }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- ImageResponse renders plain <img> */}
      <img src={LOGO_SRC} width={w} height={Math.round((w * 100) / 339)} />
    </div>
  );
}
