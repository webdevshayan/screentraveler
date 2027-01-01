import type { NextConfig } from "next";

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
};

export default nextConfig;
