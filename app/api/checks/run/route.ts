import { NextRequest, NextResponse } from "next/server";
import { currentUser, rateLimit } from "@/lib/auth";
import { makeEngineDb } from "@/lib/engine-db";
import { getWatch } from "@/lib/watchlist-service";
import { getDb } from "@/db";
import { runWatch } from "@/lib/run-watch";
import { notifySender } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Playwright render checks can run up to ~35s.
export const maxDuration = 60;

/** Manual run trigger — user-owned watch only, per-user caps enforced. */
export async function POST(req: NextRequest) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!rateLimit(`check-run:${userId}`, 12, 3_600_000)) {
    return NextResponse.json({ error: "usage cap exceeded (checks/hour)" }, { status: 429 });
  }
  let body: { watchlistId?: string; force?: boolean };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const watchId = body.watchlistId ?? "";
  const watch = await getWatch(getDb(), userId, watchId);
  if (!watch) return NextResponse.json({ error: "not found" }, { status: 404 });

  try {
    const result = await runWatch(makeEngineDb(), watchId, {
      notify: notifySender,
      force: body.force === true,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ error: String(err).slice(0, 160) }, { status: 400 });
  }
}
