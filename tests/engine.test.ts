/**
 * Integration-level tests: IDOR isolation via the watchlist service (against
 * real Turso when DATABASE_URL is a libsql:// URL, skipped otherwise) and the
 * full runWatch cycle against an in-memory EngineDb.
 */
import { describe, expect, it, vi } from "vitest";
import { createWatch, deleteWatch, getWatch, listWatches, updateWatch } from "@/lib/watchlist-service";
import { runWatch, type EngineDb, type EngineWatch } from "@/lib/run-watch";
import { encryptSecret } from "@/lib/crypto";

process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";

const USER_A = "aaaaaaaa-0000-4000-8000-000000000001";
const USER_B = "bbbbbbbb-0000-4000-8000-000000000002";

function dbUrl(): string | null {
  const u = process.env.DATABASE_URL;
  return u && u.startsWith("libsql://") ? u : null;
}

describe.runIf(dbUrl())("watchlist service IDOR isolation (real Turso)", () => {
  it("user B cannot read, update or delete user A's watchlist", async () => {
    const { getDb, schema } = await import("@/db");
    const db = getDb();
    // Seed both users directly.
    for (const [id, email] of [[USER_A, "a@test.local"], [USER_B, "b@test.local"]] as const) {
      await db.insert(schema.users).values({ id, email, passwordHash: "s2:00:00", createdAt: Date.now() }).onConflictDoNothing();
    }
    const created = await createWatch(db, USER_A, {
      url: "https://example.com/product",
      selector: ".price",
      condition: "changed",
    });
    expect(created.ok).toBe(true);
    const watchId = (created as { ok: true; id: string }).id;

    // Owner reads it fine.
    expect(await getWatch(db, USER_A, watchId)).not.toBeNull();
    // Cross-user access is denied at the service layer.
    expect(await getWatch(db, USER_B, watchId)).toBeNull();
    expect(await updateWatch(db, USER_B, watchId, { status: "paused" })).toBe(false);
    expect(await deleteWatch(db, USER_B, watchId)).toBe(false);
    // Owner can still update + delete.
    expect(await updateWatch(db, USER_A, watchId, { status: "paused" })).toBe(true);
    expect(await deleteWatch(db, USER_A, watchId)).toBe(true);
  });

  it("enforces the plan cap on watch count", async () => {
    const { getDb } = await import("@/db");
    const db = getDb();
    // Self-cleaning: remove anything left for this test user by prior runs.
    for (const w of await listWatches(db, USER_A)) await deleteWatch(db, USER_A, w.id);
    const ids: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = await createWatch(db, USER_A, { url: `https://example.com/p${i}`, selector: "h1", condition: "changed" });
      if (r.ok) ids.push(r.id);
    }
    expect(ids).toHaveLength(10);
    const overflow = await createWatch(db, USER_A, { url: "https://example.com/p11", selector: "h1", condition: "changed" });
    expect(overflow.ok).toBe(false);
    for (const id of ids) await deleteWatch(db, USER_A, id);
  });
});

describe("runWatch end-to-end (in-memory EngineDb, injected pages)", () => {
  type Stored = EngineWatch & { status?: string };
  function makeFakeDb(watch: EngineWatch) {
    const runs: unknown[] = [];
    const notifications: unknown[] = [];
    let stored: Stored = { ...watch };
    const db: EngineDb = {
      async getWatch(id) {
        return id === stored.id ? { ...stored } : null;
      },
      async checksInLastHour() {
        return 0;
      },
      async insertRun(run) {
        runs.push(run);
      },
      async updateWatchAfterCheck(watchId, patch) {
        Object.assign(stored, patch);
      },
      async insertNotification(n) {
        notifications.push(n);
      },
      async markWatchBlocked(watchId) {
        stored.status = "blocked_by_captcha";
      },
    };
    return { db, runs, notifications, get stored() { return stored; } };
  }

  const baseWatch: EngineWatch = {
    id: "w1",
    userId: USER_A,
    url: "https://example.com/p",
    selector: ".price",
    condition: "price-below:50",
    render: 0,
    sessionProfile: null,
    lastCheckedAt: null,
    lastValue: null,
  };

  type PageFn = (input: { url: string; cookieHeader?: string }) => Promise<{ ok: boolean; status: number; html?: string; screenshotBase64?: string; errorCode?: string; errorMessage?: string }>;
  function page(html: string): PageFn {
    return vi.fn().mockResolvedValue({ ok: true, status: 200, html });
  }

  it("first run evaluates the condition immediately and notifies when met", async () => {
    const { db, runs, notifications } = makeFakeDb(baseWatch);
    const r = await runWatch(db, "w1", { pageFetcher: page(`<div class="price">$49.99</div>`) });
    expect(r.status).toBe("condition_met"); // $49.99 < 50 on the first check
    expect(runs).toHaveLength(1);
    expect(notifications).toHaveLength(1);
    expect((runs[0] as { newValue: string }).newValue).toBe("$49.99");
    // A first run above the threshold stores the baseline without notifying.
    const quiet = makeFakeDb(baseWatch);
    const r2 = await runWatch(quiet.db, "w1", { pageFetcher: page(`<div class="price">$89</div>`) });
    expect(r2.status).toBe("ok");
    expect(quiet.notifications).toHaveLength(0);
  });

  it("second run detects change + met condition and notifies in_app", async () => {
    const { db, runs, notifications } = makeFakeDb({ ...baseWatch, lastValue: "$49.99" });
    const r = await runWatch(db, "w1", { pageFetcher: page(`<div class="price">$39.99</div>`) });
    expect(r.status).toBe("condition_met");
    expect(runs).toHaveLength(1);
    expect(notifications).toHaveLength(1);
    expect((notifications[0] as { title: string }).title).toMatch(/Condition met/);
  });

  it("captcha pages pause the watch and notify (no bypass attempt)", async () => {
    const { db, notifications, stored } = makeFakeDb({ ...baseWatch, lastValue: "$10" });
    const r = await runWatch(db, "w1", { pageFetcher: page(`<html>cf-challenge verify you are human</html>`) });
    expect(r.status).toBe("blocked_by_captcha");
    expect(notifications).toHaveLength(1);
    expect(stored.status).toBe("blocked_by_captcha");
  });

  it("decrypts the encrypted session profile and passes it as a cookie", async () => {
    const { db } = makeFakeDb({ ...baseWatch, sessionProfile: encryptSecret("session=secret-cookie-value") });
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 200, html: `<div class="price">$1</div>` });
    await runWatch(db, "w1", { pageFetcher: fetcher as unknown as PageFn });
    expect(fetcher.mock.calls[0][0].cookieHeader).toBe("session=secret-cookie-value");
  });

  it("enforces the per-user checks/hour cap", async () => {
    const { db } = makeFakeDb(baseWatch);
    const capped: EngineDb = { ...db, checksInLastHour: async () => 12 };
    await expect(runWatch(capped, "w1", { pageFetcher: page("<div>x</div>") })).rejects.toThrow(/usage cap/);
  });

  it("usage cap is bypassed only with force (manual runs)", async () => {
    const { db } = makeFakeDb({ ...baseWatch, condition: "changed", lastValue: "$1" });
    const capped: EngineDb = { ...db, checksInLastHour: async () => 12 };
    const r = await runWatch(capped, "w1", { pageFetcher: page(`<div class="price">$1</div>`), force: true });
    expect(r.status).toBe("ok");
  });
});
