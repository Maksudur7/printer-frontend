import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

// Server-side proxy target for the browser's same-origin '/api/*' calls
// (src/lib/env.ts). Local dev needs no env at all: backend on :5000.
// Deployed: set API_URL (server env, not NEXT_PUBLIC_) to the backend
// origin, e.g. https://printer-backend-en1k.onrender.com
const apiProxyTarget = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:5000'
).replace(/\/+$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'printer-backend-en1k.onrender.com' },
    ],
  },
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  rewrites: async () => [
    { source: '/api/:path*', destination: `${apiProxyTarget}/:path*` },
  ],
};

export default nextConfig;
