import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "picsum.photos" }, { protocol: "https", hostname: "fastly.picsum.photos" }],
  },
  serverExternalPackages: ["pg"],
  env: {
    // Always define it so it's inlined as a constant. If unset, Next leaves a runtime
    // process.env read (false, but the Reset demo button markup still ships in the bundle).
    NEXT_PUBLIC_ENABLE_DEV: process.env.NEXT_PUBLIC_ENABLE_DEV === "true" ? "true" : "false",
    // Unique per build. The SW is registered as /sw.js?v=<this>, so every deploy installs
    // a fresh worker with its own cache, and activate deletes the previous build's cache.
    NEXT_PUBLIC_SW_VERSION:
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? Date.now().toString(36),
  },
};

export default nextConfig;
