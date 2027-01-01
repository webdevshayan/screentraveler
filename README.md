# ScreenTraveler

A real-browser agent for consumers: **price watches, form autofill, daily
check-ins**. You point it at a URL + CSS selector with a condition; scheduled
checks run on Vercel Cron, diffs fire in-app notifications (Telegram/email
when configured), and captcha interstitials are **reported, never bypassed**.
Session profiles (cookie blobs) are encrypted at rest and survive cold starts.

Next.js 16 App Router · TypeScript strict · Drizzle + Turso · Tailwind 4 ·
Playwright + Chromium (optional real-browser renders) · Vercel.

## How it works

1. **Add a watch**: URL + validated CSS selector + condition
   (`contains:`, `not-contains:`, `equals:`, `price-below:`, `price-above:`,
   `regex:`, `changed`) + cadence (minutes, ≥60).
2. **Checks**: Vercel Cron (`/api/cron/check`, every 5 min, `CRON_SECRET`
   guarded) picks due watches; per-user caps (12 checks/hour, 10 watches,
   ≥60 min cadence) are enforced in the engine.
3. **Modes**: `fetch` (default) fetches + extracts with cheerio;
   `render: true` runs real Chromium (`@sparticuz/chromium`), captures a
   JPEG screenshot (stored as a data URI on the run), and reuses the
   decrypted session profile cookies.
4. **Diff**: line-level LCS diff with whitespace normalization; first check
   is the baseline (not a diff). Conditions evaluate immediately —
   `price-below:50` fires on the very first check if already below 50.
5. **Notify**: `notifications` table (in-app) + Telegram/email best-effort
   when `TELEGRAM_BOT_TOKEN(+TELEGRAM_CHAT_ID)` / `RESEND_API_KEY(+NOTIFY_EMAIL_TO)`
   are set.
6. **Captcha**: marker detection (Cloudflare, reCAPTCHA, hCaptcha, PerimeterX,
   common text) → run status `blocked_by_captcha`, watch paused, user notified.
   No bypass logic exists anywhere in the codebase.

## Security model

- **SSRF blocklist** on watched URLs: DNS resolved eagerly; private/loopback/
  link-local/CGNAT/benchmark ranges blocked (10/8, 172.16/12, 192.168/16,
  169.254/16, 127/8, ::1, fc00::/7, fe80::/10, 0/8, 100.64/10, 192.0.0/24,
  198.18/15, TEST-NETs, ff00::/8) — public `2000::/3` explicitly allowed.
- **Selectors are CSS-only**: validated grammar, no JS eval of user input,
  no `innerHTML` sinks from user data.
- **Session profiles encrypted** with AES-256-GCM (`ENCRYPTION_KEY`), decrypted
  only inside the check engine, never logged or returned by any API.
- **Auth**: scrypt password hashing; HMAC session cookie (rotates with
  `ENCRYPTION_KEY`); same error for unknown email and wrong password; login
  and signup rate-limited per IP.
- **IDOR**: every watchlist read/update/delete is scoped by the session user
  at the service layer (tested: user B cannot touch user A's watches).
- **Usage caps** enforce cost bounds; cron and manual runs share the budget.
- Response bodies capped (1 MB); screenshots size-capped; diffs length-capped.

## API

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/auth/signup` / `login` / `DELETE` | — | Account + session |
| `GET/POST /api/watchlists` | session | List / create (validated) |
| `GET/PATCH/DELETE /api/watchlists/{id}` | session | Detail + runs / pause+cadence / delete (IDOR-safe) |
| `POST /api/checks/run` | session | Manual run (per-user hourly budget) |
| `GET/POST /api/cron/check` | `Bearer CRON_SECRET` | Scheduled due-watch processing |
| `GET /api/notifications` | session | In-app notifications |

## Environment

`DATABASE_URL` (Turso URL with embedded token) · `ENCRYPTION_KEY` (32-byte
base64) · `CRON_SECRET` · optional `TELEGRAM_BOT_TOKEN`+`TELEGRAM_CHAT_ID`,
`RESEND_API_KEY`+`NOTIFY_EMAIL_TO`.

## Tests

```bash
npm run typecheck && npm test          # unit (offline)
DATABASE_URL=libsql://… npm test       # + integration (real Turso): IDOR, caps, full cycles
```

42 tests: condition parser/eval, LCS diff, SSRF blocklist (15 URLs), selector
grammar, captcha detection, crypto/session round-trips, IDOR isolation, plan
caps, usage caps, full check cycles (baseline → change → captcha → decrypt).

## Deploy

Vercel project `screentraveler`; pushes to `main` auto-deploy (GitHub Actions
with a project-scoped token). `vercel.json` registers the 5-minute cron.

See [ARCHITECTURE.md](ARCHITECTURE.md) and [docs/adr/](docs/adr/).
