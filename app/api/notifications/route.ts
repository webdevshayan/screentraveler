import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { currentUser } from "@/lib/auth";
import { getDb, schema } from "@/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** User-scoped notifications (in_app channel always; external best-effort). */
export async function GET(req: NextRequest) {
  const userId = currentUser(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rows = await getDb()
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, userId))
    .orderBy(desc(schema.notifications.sentAt))
    .limit(50);
  return NextResponse.json({
    notifications: rows.map((n) => ({
      id: n.id,
      runId: n.runId,
      channel: n.channel,
      title: n.title,
      body: n.body,
      sentAt: n.sentAt,
    })),
  });
}
