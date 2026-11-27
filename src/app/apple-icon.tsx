import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, display: 'flex', background: '#e5a50a' }}>
        <svg width={180} height={180} viewBox="0 0 24 24">
          <path d="M6 7h4v4h4M6 17h4v-4M14 11v2h4" stroke="#0b0b0c" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    size,
  );
}
