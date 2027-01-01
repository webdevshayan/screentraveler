# ADR-0001: First-party session auth instead of NextAuth (v0)

Status: accepted · Date: 2027-01-01

## Context
The spec names NextAuth. v0 needs email+password accounts on Turso with a
single session cookie and no OAuth providers.

## Decision
First-party auth: scrypt password hashing, HMAC session cookie derived from
`ENCRYPTION_KEY` (rotating the key invalidates all sessions), constant-time
comparisons, rate-limited login/signup.

## Consequences
- One-line justification: zero OAuth requirements + serverless edge + a
  single auditable auth path beats pulling an adapter stack for v0.
- NextAuth (v5 + Drizzle adapter) remains the v1 path if OAuth/SSO is needed;
  the session cookie shape is isolated in `lib/auth.ts` + `lib/crypto.ts`, so
  the swap is contained.
- Trade-off: no built-in CSRF token pair — mitigated by SameSite=Lax cookies +
  JSON-only POST bodies (no form-encoded state changes).
