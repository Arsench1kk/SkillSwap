import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false,
  logging: {
    incomingRequests: false,
  },
  async redirects() {
    const canonical = process.env.NEXT_PUBLIC_APP_URL;
    if (process.env.SKILLSWAP_HOSTED_COURSE !== "true" || !canonical) return [];
    const origin = new URL(canonical);
    if (origin.protocol !== "https:") return [];
    return [
      {
        source: "/:path*",
        destination: `${origin.origin}/:path*`,
        has: [{ type: "header", key: "x-forwarded-proto", value: "http" }],
        permanent: true,
      },
    ];
  },
  async headers() {
    return ["/reset-password", "/verify-email", "/api/auth/verify-email"].map(
      (source) => ({
        source,
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      }),
    );
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
    rules: {
      "app/globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
