import type { NextConfig } from "next";

// Vercel-optimized Next.js config
// Remove output: "standalone" (that's for self-hosted Docker, not Vercel)
const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
