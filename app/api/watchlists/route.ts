import { NextRequest, NextResponse } from "next/server";
import { currentUser, rateLimit, clientIp } from "@/lib/auth";
import { createWatch, listWatches } from "@/lib/watchlist-service";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const watches = await listWatches(getDb(), userId);
  return NextResponse.json({
    watches: watches.map((w) => ({
      id: w.id,
      url: w.url,
      selector: w.selector,
      condition: w.condition,
      cadenceMin: w.cadenceMin,
      render: w.render === 1,
      status: w.status,
      lastValue: w.lastValue,
      lastCheckedAt: w.lastCheckedAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!rateLimit(`watch-create:${clientIp(req)}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate limited" }, { status: 429 });
  }
  let body: { url?: string; selector?: string; condition?: string; cadenceMin?: number; render?: boolean; sessionCookies?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (!body.url || !body.selector) {
    return NextResponse.json({ error: "url and selector are required" }, { status: 400 });
  }
  const result = await createWatch(getDb(), userId, {
    url: body.url,
    selector: body.selector,
    condition: body.condition ?? "changed",
    cadenceMin: body.cadenceMin,
    render: body.render === true,
    sessionCookies: body.sessionCookies,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
}

