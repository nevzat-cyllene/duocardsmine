import type { NextConfig } from "next";

// Always unique per deploy — empty string previously broke PWA update detection.
const BUILD_ID =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
  `local-${Date.now()}`;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep soft navigations snappy (learn / practice / test feel instant on repeat taps).
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  env: {
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: BUILD_ID,
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "image.pollinations.ai" },
      { protocol: "https", hostname: "loremflickr.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "commons.wikimedia.org" },
    ],
  },
  async rewrites() {
    // public/pwa-sw.js removed — serve dynamic SW so bytes change every deploy.
    return [
      { source: "/pwa-sw.js", destination: "/api/pwa-sw" },
      { source: "/sw.js", destination: "/api/pwa-sw" },
    ];
  },
  async headers() {
    return [
      {
        source: "/pwa-sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/api/pwa-sw",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          { key: "Content-Type", value: "application/manifest+json" },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
