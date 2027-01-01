# ADR-0003: Fetch-first checking with optional real-browser renders

Status: accepted · Date: 2027-01-01

## Context
The product is a "real-browser agent", but most watch targets are static
enough that a plain fetch + CSS extraction is correct, 10× cheaper, and well
inside function limits. Real Chromium on serverless costs memory and seconds.

## Decision
Every watch runs through one interface (`PageFetcher`). Default is fetch +
cheerio; `render: true` opts the watch into real Chromium with a screenshot.
Chromium and Playwright are `serverExternalPackages`, imported lazily inside
the fetcher (a module-load failure degrades to an error run, never a 500 —
lesson learned from the workspace DeepSeek file-tracing incident), with the
runtime files pinned via `outputFileTracingIncludes`.

## Consequences
- Users pay browser cost only where needed.
- Captcha-heavy sites will trip captcha detection — reported and paused, per
  product policy (no bypass, ever).
- Pixel diffing is a v1 follow-up on the same fetcher interface (screenshot
  bytes are already captured).
