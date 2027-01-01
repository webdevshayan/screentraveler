/**
 * Watchlist service — every function is scoped by userId, which is where
 * IDOR protection lives (tested in tests/idor.test.ts). Route handlers never
 * query by id alone.
 */

import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, schema } from "@/db";
import { encryptSecret } from "./crypto";
import { CAPS } from "./auth";
import { isValidCssSelector, validateWatchUrl } from "./ssrf";
import { parseCondition } from "./conditions";
import type { Db } from "@/db";

export type ServiceDb = Db;

export interface CreateWatchInput {
  url: string;
  selector: string;
  condition: string;
  cadenceMin?: number;
  render?: boolean;
  sessionCookies?: string; // plaintext, encrypted immediately, never stored raw
}

export type CreateWatchResult =
  | { ok: true; id: string }
  | { ok: false; error: string; status: 400 | 403 };

/** Count checks for a user in the trailing hour (usage cap enforcement). */
export async function checksInLastHour(db: ServiceDb, userId: string, now: number): Promise<number> {
  const runs = await db
    .select({ startedAt: schema.runs.startedAt })
    .from(schema.runs)
    .innerJoin(schema.watchlists, eq(schema.watchlists.id, schema.runs.watchlistId))
    .where(eq(schema.watchlists.userId, userId));
  return runs.filter((r) => now - r.startedAt < 3_600_000).length;
}

export async function createWatch(
  db: ServiceDb,
  userId: string,
  input: CreateWatchInput,
): Promise<CreateWatchResult> {
  const existing = await db.select().from(schema.watchlists).where(eq(schema.watchlists.userId, userId));
  if (existing.length >= CAPS.maxWatchlistsPerUser) {
    return { ok: false, error: `plan cap reached (${CAPS.maxWatchlistsPerUser} watches)`, status: 403 };
  }
  const urlCheck = await validateWatchUrl(input.url);
  if (!urlCheck.ok) return { ok: false, error: urlCheck.error, status: 400 };
  if (!isValidCssSelector(input.selector)) {
    return { ok: false, error: "selector must be a plain CSS selector", status: 400 };
  }
  const condition = parseCondition(input.condition ?? "changed");
  if (!condition) {
    return {
      ok: false,
      error: "condition must be contains:/not-contains:/equals:/price-below:/price-above:/regex:/changed",
      status: 400,
    };
  }
  const cadence = Math.max(input.cadenceMin ?? 360, CAPS.minCadenceMin);
  if (input.sessionCookies !== undefined && input.sessionCookies.length > 8000) {
    return { ok: false, error: "session cookie blob too large", status: 400 };
  }

  const id = randomUUID();
  const now = Date.now();
  await db.insert(schema.watchlists).values({
    id,
    userId,
    url: urlCheck.url,
    selector: input.selector,
    condition: input.condition ?? "changed",
    cadenceMin: cadence,
    render: input.render ? 1 : 0,
    sessionProfile: input.sessionCookies ? encryptSecret(input.sessionCookies) : null,
    lastCheckedAt: null,
    lastValue: null,
    status: "active",
    createdAt: now,
  });
  return { ok: true, id };
}

/** Read one watch — null unless it belongs to the user (IDOR-safe). */
export async function getWatch(db: ServiceDb, userId: string, watchId: string) {
  const rows = await db
    .select()
    .from(schema.watchlists)
    .where(and(eq(schema.watchlists.id, watchId), eq(schema.watchlists.userId, userId)));
  return rows[0] ?? null;
}

export async function listWatches(db: ServiceDb, userId: string) {
  return db.select().from(schema.watchlists).where(eq(schema.watchlists.userId, userId));
}

/** Update — returns false when the watch does not exist for this user. */
export async function updateWatch(
  db: ServiceDb,
  userId: string,
  watchId: string,
  patch: { status?: "active" | "paused"; cadenceMin?: number },
): Promise<boolean> {
  const watch = await getWatch(db, userId, watchId);
  if (!watch) return false;
  const updates: Record<string, unknown> = {};
  if (patch.status) updates.status = patch.status;
  if (patch.cadenceMin) updates.cadenceMin = Math.max(patch.cadenceMin, CAPS.minCadenceMin);
  if (Object.keys(updates).length === 0) return true;
  await db.update(schema.watchlists).set(updates).where(eq(schema.watchlists.id, watchId));
  return true;
}

export async function deleteWatch(db: ServiceDb, userId: string, watchId: string): Promise<boolean> {
  const watch = await getWatch(db, userId, watchId);
  if (!watch) return false;
  await db.delete(schema.watchlists).where(eq(schema.watchlists.id, watchId));
  await db.delete(schema.runs).where(eq(schema.runs.watchlistId, watchId));
  return true;
}

/** Cron selection: due watches (cadence elapsed), global, oldest first. */
export async function dueWatches(db: ServiceDb, now: number, limit = 20) {
  const all = await db.select().from(schema.watchlists).where(eq(schema.watchlists.status, "active"));
  return all
    .filter((w) => (w.lastCheckedAt ?? 0) <= now - w.cadenceMin * 60_000)
    .sort((a, b) => (a.lastCheckedAt ?? 0) - (b.lastCheckedAt ?? 0))
    .slice(0, limit);
}
