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
    // Poster fonts are read from disk at render time; make sure the build ships them.
    outputFileTracingIncludes: {
      '/competitions/[slug]/matches/[matchId]/poster': ['./src/server/poster/fonts/**'],
      '/competitions/[slug]/poster/[kind]': ['./src/server/poster/fonts/**'],
    },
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
