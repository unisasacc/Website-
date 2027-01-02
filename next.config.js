import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false, // don't advertise the framework (X-Powered-By: Next.js)
  // This project is nested inside another Next app's folder; pin the root so
  // Next doesn't pick up the parent's lockfile and instrumentation.js.
  turbopack: { root: projectRoot },
  outputFileTracingRoot: projectRoot,
  images: {
    // Host allowlist for the image optimizer (no wildcard: a pasted link must not turn
    // the optimizer into an open proxy). Uploads live on Cloudinary / Google Drive;
    // pasted links that still work are Facebook / YouTube thumbnails, the university
    // and club sites, and the Unsplash fallbacks used on the home page. A photo link
    // from another host should be uploaded instead so it lands in image storage.
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: '*.googleusercontent.com' },
      { protocol: 'https', hostname: 'drive.google.com' },
      { protocol: 'https', hostname: 'docs.google.com' },
      { protocol: 'https', hostname: 'drive.usercontent.google.com' },
      { protocol: 'https', hostname: 'website-pearl-nu-41.vercel.app' },
      { protocol: 'https', hostname: 'sacc.southasiauni.ac.bd' },
      { protocol: 'https', hostname: 'southasiauni.ac.bd' },
      { protocol: 'https', hostname: 'www.southasiauni.ac.bd' },
      { protocol: 'https', hostname: '*.fbcdn.net' },
      { protocol: 'https', hostname: 'www.facebook.com' },
      { protocol: 'https', hostname: 'graph.facebook.com' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
      { protocol: 'https', hostname: 'img.youtube.com' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ],
    formats: ['image/avif', 'image/webp'],
    // Servers where the image library (sharp) can't run: `npm run build` leaves this marker → photos served as uploaded
    // `npm run build:cpanel` sets NEXT_IMAGE_UNOPTIMIZED=1 and puts the marker in its package
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === '1' || fs.existsSync(path.join(projectRoot, '.image-unoptimized')),
  },
  // Low-memory builds (old cPanel servers, `npm run build:low-memory`): scripts/build.js sets NEXT_LOW_RESOURCES=1
  ...(process.env.NEXT_LOW_RESOURCES === '1' && {
    experimental: {
      cpus: 1,
      workerThreads: false,
      webpackMemoryOptimizations: true,
      webpackBuildWorker: false, // compile in the main process — one Node process at a time counts against the account limit
      parallelServerCompiles: false,
      parallelServerBuildTraces: false,
      staticGenerationMaxConcurrency: 2,
    },
  }),
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // Scripts only from this site (Next.js, the theme script and JSON-LD are inline,
          // hence 'unsafe-inline' — a nonce-based policy is the follow-up; external script
          // injection and eval are still blocked). Images/media may be pasted https links;
          // frames only the embeds the site actually uses (YouTube, Drive, Vimeo, Facebook
          // video, Google Maps). No framing by other sites, no <base> / plugin injection.
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "media-src 'self' blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https:",
              "worker-src 'self' blob:",
              "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://drive.google.com https://docs.google.com https://player.vimeo.com https://www.facebook.com https://maps.google.com https://www.google.com",
              "frame-ancestors 'self'",
              "base-uri 'self'",
              "form-action 'self'",
              "object-src 'none'",
            ].join('; '),
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        // Photos and icons in public/: browsers keep them a day and reuse them for a week while checking for a
        // newer copy — repeat visits on slow connections don't download them again
        source: '/:all*(svg|jpg|jpeg|png|webp|gif|ico)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ];
  },
};

export default nextConfig;
