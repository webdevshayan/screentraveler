# ADR-0002: Screenshots stored in Turso (data URIs) instead of Vercel Blob

Status: accepted · Date: 2027-01-01

## Context
Run screenshots must persist. Vercel Blob requires a Blob read/write token
that is not provisioned for this deployment.

## Decision
Store screenshots as base64 JPEG data URIs in `runs.screenshot_url`, size-
capped at capture time (quality 55, ≤ ~300 KB) and capped again at write.

## Consequences
- One-line justification: the persistence primitive already in the stack
  (Turso) keeps the deployment single-dependency; no new credential class.
- Trade-off: larger DB rows and no CDN caching — acceptable for v0 volumes;
  swap to Vercel Blob when a token is provisioned (`runs.screenshot_url`
  semantics stay "a URL", so the change is contained).
