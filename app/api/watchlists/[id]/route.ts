import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { deleteWatch, getWatch, updateWatch } from "@/lib/watchlist-service";
import { getDb, schema } from "@/db";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** IDOR-safe: every path re-scopes by the session user. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const watch = await getWatch(getDb(), userId, id);
  if (!watch) return NextResponse.json({ error: "not found" }, { status: 404 });
  const runs = await getDb()
    .select()
    .from(schema.runs)
    .where(eq(schema.runs.watchlistId, id))
    .orderBy(desc(schema.runs.startedAt))
    .limit(20);
  return NextResponse.json({
    watch: { id: watch.id, url: watch.url, selector: watch.selector, condition: watch.condition, status: watch.status, lastValue: watch.lastValue },
    runs: runs.map((r) => ({
      id: r.id,
      startedAt: r.startedAt,
      status: r.status,
      newValue: r.newValue,
      diffJson: r.diffJson,
      screenshotUrl: r.screenshotUrl,
      errorCode: r.errorCode,
    })),
  });
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  let body: { status?: "active" | "paused"; cadenceMin?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const ok = await updateWatch(getDb(), userId, id, body);
  if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const ok = await deleteWatch(getDb(), userId, id);
  if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
