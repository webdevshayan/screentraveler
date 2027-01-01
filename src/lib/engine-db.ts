import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { EngineDb, EngineWatch } from "./run-watch";

/** Drizzle/Turso-backed EngineDb for the check runner. */
export function makeEngineDb(): EngineDb {
  const db = getDb();
  return {
    async getWatch(id: string): Promise<EngineWatch | null> {
      const rows = await db.select().from(schema.watchlists).where(eq(schema.watchlists.id, id));
      const w = rows[0];
      return w
        ? {
            id: w.id,
            userId: w.userId,
            url: w.url,
            selector: w.selector,
            condition: w.condition,
            render: w.render,
            sessionProfile: w.sessionProfile,
            lastCheckedAt: w.lastCheckedAt,
            lastValue: w.lastValue,
          }
        : null;
    },
    async checksInLastHour(userId: string, now: number): Promise<number> {
      const runs = await db
        .select({ startedAt: schema.runs.startedAt })
        .from(schema.runs)
        .innerJoin(schema.watchlists, eq(schema.watchlists.id, schema.runs.watchlistId))
        .where(eq(schema.watchlists.userId, userId));
      return runs.filter((r) => now - r.startedAt < 3_600_000).length;
    },
    async insertRun(run) {
      await db.insert(schema.runs).values(run);
    },
    async updateWatchAfterCheck(watchId, patch) {
      const updates: Record<string, unknown> = {
        lastCheckedAt: patch.lastCheckedAt,
        lastValue: patch.lastValue,
      };
      if (patch.status) updates.status = patch.status;
      await db.update(schema.watchlists).set(updates).where(eq(schema.watchlists.id, watchId));
    },
    async insertNotification(n) {
      await db.insert(schema.notifications).values(n);
    },
    async markWatchBlocked(watchId) {
      // Spec: report captcha to the user and pause the watch (no bypassing).
      await db.update(schema.watchlists).set({ status: "blocked_by_captcha" }).where(eq(schema.watchlists.id, watchId));
    },
  };
}

export function newId(): string {
  return randomUUID();
}

export { and, eq, getDb, schema };
