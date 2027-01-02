import type { NextConfig } from "next";

// Security headers on every route (QA MED: live site served HSTS only).
// No route embeds the app in an iframe, so SAMEORIGIN is safe; HSTS is
// Vercel's default here so it is not duplicated. CSP added by the
// security-headers audit (2027-01): built from what the app actually loads —
// all scripts/CSS are same-origin /_next chunks; the App Router streams RSC
// flight data through INLINE <script> tags, so script-src needs
// 'unsafe-inline' (upgrade path: per-request nonces via middleware, then
// drop it). Screenshot fetching runs server-side (Playwright), so
// connect-src stays 'self'.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'" },
];

const nextConfig: NextConfig = {
  // Chromium + Playwright are loaded at runtime by the real-browser checker
  // (lazy imports in lib/playwright-fetcher.ts); keep them out of the bundle.
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  // Both packages locate runtime files by path (browsers.json, bin/*.br) that
  // the build-time file tracer cannot see (see KeyRotato/workspace history).
  outputFileTracingIncludes: {
    "/api/cron/check": [
      "node_modules/playwright-core/browsers.json",
      "node_modules/@sparticuz/chromium/bin/*.br",
    ],
    "/api/checks/run": [
      "node_modules/playwright-core/browsers.json",
      "node_modules/@sparticuz/chromium/bin/*.br",
    ],
  },
  async headers() {
    // `/:path*` matches "/" as well (path-to-regexp zero-or-more segments).
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
