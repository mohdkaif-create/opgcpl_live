import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Android build is uploaded through a server action; the default cap is 1 MB.
  experimental: { serverActions: { bodySizeLimit: "150mb" } },
  // The floating dev badge is noise during client demos; it never ships in production anyway.
  devIndicators: false,
};

export default nextConfig;
