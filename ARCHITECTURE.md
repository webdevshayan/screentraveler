# Architecture — ScreenTraveler

```
 user ──▶ dashboard (/dashboard) ──▶ /api/watchlists …      service layer
                                            (userId-scoped — IDOR wall)
 Vercel Cron (5 min) ──▶ /api/cron/check ─┐
 manual "run now" ──▶ /api/checks/run ────┤
                                          ▼
                                    runWatch(engine)
                            ┌─────────────┴──────────────┐
                       fetchFetcher                 playwrightFetcher
                       (fetch+cheerio)              (@sparticuz/chromium)
                            └─────────────┬──────────────┘
                       runCheck: captcha detect → extract → diff → condition
                                          ▼
                       runs + watchlists.last_value + notifications
```

- **Service layer owns authorization.** Route handlers resolve the session
  user and pass it down; every query joins on `userId`. This is the IDOR wall
  and it is tested directly.
- **The engine is storage-agnostic.** `runWatch(EngineDb, …)` with an injected
  page fetcher — the same code runs against Turso in production and an
  in-memory fake in tests. Full check cycles are integration-tested.
- **Graceful degradation.** Captcha → report+pause. Unreachable page →
  structured error run. Chromium load failure → error run, never a 500.
- **Caps are enforced in the engine**, not the UI: 12 checks/user/hour,
  10 watches/user, cadence ≥ 60 min. Manual runs may bypass the hourly cap
  with `force` (explicit user action) but never the watch-count cap.

## ADRs

See [docs/adr/](docs/adr/): 0001 (auth without NextAuth), 0002 (Turso for
screenshots vs Vercel Blob), 0003 (fetch-first checking with optional
real-browser renders).
