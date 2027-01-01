import { NextRequest, NextResponse } from "next/server";
import { makeEngineDb, newId, getDb, schema } from "@/lib/engine-db";
import { dueWatches } from "@/lib/watchlist-service";
import { runWatch } from "@/lib/run-watch";
import { notifySender } from "@/lib/notify";
import { constantTimeEqual } from "@/lib/crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Vercel Cron entry (vercel.json: every 5 minutes). Guarded by CRON_SECRET
 * (Authorization: Bearer <secret>). Per-user caps are enforced inside runWatch;
 * per-cadence due selection happens here.
 */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!constantTimeEqual(given, secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = makeEngineDb();
  const due = await dueWatches(getDb(), Date.now(), 20);
  const results: { watchId: string; status: string }[] = [];
  for (const w of due) {
    try {
      const r = await runWatch(db, w.id, { notify: notifySender });
      results.push({ watchId: w.id, status: r.status });
    } catch (err) {
      // Usage cap or unexpected error: record and continue with other watches.
      await getDb().insert(schema.runs).values({
        id: newId(),
        watchlistId: w.id,
        startedAt: Date.now(),
        finishedAt: Date.now(),
        status: "error",
        diffJson: null,
        newValue: null,
        screenshotUrl: null,
        errorCode: String(err).slice(0, 80),
      });
      results.push({ watchId: w.id, status: "error" });
    }
  }
  return NextResponse.json({ ok: true, due: due.length, results });
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
