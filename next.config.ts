import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: "https", hostname: "image.pollinations.ai" }, { protocol: "https", hostname: "loremflickr.com" }] },
};

export default nextConfig;
