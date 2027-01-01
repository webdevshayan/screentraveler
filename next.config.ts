import type { NextConfig } from "next";

// Security headers on every route (QA MED: live site served HSTS only).
// No route embeds the app in an iframe, so SAMEORIGIN is safe; CSP is an
// owner decision (a wrong one breaks production) and HSTS is Vercel's
// default here, so neither is set in this file.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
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
