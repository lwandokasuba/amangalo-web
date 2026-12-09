import type { MetadataRoute } from 'next';
import { iconUrl } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Amangalo',
    short_name: 'Amangalo',
    description: 'Leagues and court bookings: tables, brackets and scores your whole group can follow, and free slots at venues near you.',
    start_url: '/dashboard?source=pwa',
    display: 'standalone',
    background_color: '#0b0b0c',
    theme_color: '#0b0b0c',
    icons: [
      { src: iconUrl(192), sizes: '192x192', type: 'image/png' },
      { src: iconUrl(512), sizes: '512x512', type: 'image/png' },
      { src: iconUrl(512), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
