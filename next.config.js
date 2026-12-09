/** @type {import('next').NextConfig} */
const withBundleAnalyzer = process.env.ANALYZE
  ? require('@next/bundle-analyzer')({ enabled: true })
  : (c) => c;

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverComponentsExternalPackages: ['firebase-admin'],
    optimizePackageImports: ['lucide-react'],
  },
  async redirects() {
    return [
      { source: '/league', destination: '/competitions?format=round_robin', permanent: true },
      { source: '/league/:id', destination: '/competitions', permanent: true },
      { source: '/tournament', destination: '/competitions?format=single_elim', permanent: true },
      { source: '/tournament/:id', destination: '/competitions', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Versioned file names (kernel.v1.js): bump the version when a file changes.
        source: '/hairline/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

module.exports = withBundleAnalyzer(nextConfig);
