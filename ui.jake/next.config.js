// The backend when API_PROXY_TARGET isn't set. oss/export.sh swaps this line
// for the docker-compose service (http://api:8080) in the public build.
const DEFAULT_API = 'http://api:8080';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // `standalone` only for the Docker image (its Dockerfile asks for it).
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' } : null),
  reactStrictMode: true,

  // Same-origin API: proxy /api/* to the backend so the browser only ever talks
  // to the UI's own host — no CORS. ALWAYS emitted, with a default, so a build
  // without env vars still works (a missing rewrite = 404 on /me). Override
  // with API_PROXY_TARGET. Rewrites are fixed at build time.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET || DEFAULT_API;
    return [{ source: '/api/:path*', destination: `${target.replace(/\/$/, '')}/:path*` }];
  },

  // Piece sets and board pictures (public/pieces, public/boards) hardly ever
  // change: cache them for a week instead of revalidating them on every page
  // load (Vercel's default for public/).
  async headers() {
    const week = [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }];
    return [
      { source: '/pieces/:path*', headers: week },
      { source: '/boards/:path*', headers: week },
    ];
  },
};

module.exports = nextConfig;
