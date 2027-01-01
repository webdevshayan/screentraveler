/**
 * runWatch — executes one check cycle end-to-end and persists run + notify.
 * Storage-agnostic via EngineDb (in-memory fake in tests).
 */

import { randomUUID } from "node:crypto";
import { parseCondition } from "./conditions";

import { runCheck } from "./checker";
import { getFetcher } from "./fetchers";
import { decryptSecret } from "./crypto";

export interface EngineWatch {
  id: string;
  userId: string;
  url: string;
  selector: string;
  condition: string;
  render: number;
  sessionProfile: string | null;
  lastCheckedAt: number | null;
  lastValue: string | null;
}

export interface EngineDb {
  getWatch(id: string): Promise<EngineWatch | null>;
  checksInLastHour(userId: string, now: number): Promise<number>;
  insertRun(run: {
    id: string;
    watchlistId: string;
    startedAt: number;
    finishedAt: number;
    status: string;
    diffJson: string | null;
    newValue: string | null;
    screenshotUrl: string | null;
    errorCode: string | null;
  }): Promise<void>;
  updateWatchAfterCheck(watchId: string, patch: { lastCheckedAt: number; lastValue: string | null; status?: string }): Promise<void>;
  insertNotification(n: { id: string; runId: string; userId: string; channel: string; title: string; body: string; sentAt: number; delivered: number }): Promise<void>;
  markWatchBlocked(watchId: string): Promise<void>;
}

export interface NotifySender {
  (channel: "telegram" | "email", userId: string, title: string, body: string): Promise<boolean>;
}

const DATA_URI_PREFIX = "data:image/jpeg;base64,";

export async function runWatch(
  db: EngineDb,
  watchId: string,
  opts: {
    notify?: NotifySender;
    now?: number;
    force?: boolean;
    /** Overrides the built-in fetchers (tests inject fake pages here). */
    pageFetcher?: (input: { url: string; cookieHeader?: string }) => Promise<{
      ok: boolean;
      status: number;
      html?: string;
      screenshotBase64?: string;
      errorCode?: string;
      errorMessage?: string;
    }>;
  } = {},
): Promise<{ runId: string; status: string }> {
  const watch = await db.getWatch(watchId);
  if (!watch) throw new Error("watch not found");
  const now = opts.now ?? Date.now();

  if (!opts.force) {
    const used = await db.checksInLastHour(watch.userId, now);
    if (used >= 12) throw new Error("usage cap exceeded (checks/hour)");
  }

  const startedAt = Date.now();
  const runId = randomUUID();
  let cookieHeader: string | undefined;
  if (watch.sessionProfile) {
    try {
      cookieHeader = decryptSecret(watch.sessionProfile);
    } catch (err) {
      await db.insertRun({
        id: runId, watchlistId: watch.id, startedAt, finishedAt: Date.now(),
        status: "error", diffJson: null, newValue: null, screenshotUrl: null,
        errorCode: "session_decrypt_error",
      });
      return { runId, status: "error" };
    }
  }

  const page = await (opts.pageFetcher ?? getFetcher(watch.render === 1))({
    url: watch.url,
    cookieHeader,
  });

  const condition = parseCondition(watch.condition);
  const outcome = await runCheck({
    page,
    selector: watch.selector,
    condition: condition ?? { op: "changed" },
    previousValue: watch.lastValue,
  });

  const screenshotUrl = outcome.screenshotBase64 ? DATA_URI_PREFIX + outcome.screenshotBase64 : null;
  await db.insertRun({
    id: runId,
    watchlistId: watch.id,
    startedAt,
    finishedAt: Date.now(),
    status: outcome.status,
    diffJson: outcome.diff.changed ? JSON.stringify(outcome.diff).slice(0, 4000) : null,
    newValue: outcome.text || null,
    screenshotUrl,
    errorCode: outcome.errorCode ?? null,
  });
  await db.updateWatchAfterCheck(watch.id, {
    lastCheckedAt: now,
    lastValue: outcome.text || watch.lastValue,
    ...(outcome.status === "blocked_by_captcha" ? { status: undefined } : {}),
  });

  const shouldNotify = outcome.status === "condition_met" || outcome.status === "changed" || outcome.status === "blocked_by_captcha";
  if (shouldNotify) {
    const title =
      outcome.status === "blocked_by_captcha"
        ? `Blocked by captcha: ${watch.url}`
        : outcome.status === "condition_met"
          ? `Condition met: ${watch.url}`
          : `Change detected: ${watch.url}`;
    const body =
      outcome.status === "blocked_by_captcha"
        ? outcome.errorMessage ?? "page is captcha-protected"
        : outcome.status === "condition_met"
          ? `Selected text: "${outcome.text.slice(0, 300)}"`
          : `Added: ${outcome.diff.added.slice(0, 3).join(" | ").slice(0, 300)}\nRemoved: ${outcome.diff.removed.slice(0, 3).join(" | ").slice(0, 300)}`;
    await db.insertNotification({
      id: randomUUID(),
      runId,
      userId: watch.userId,
      channel: "in_app",
      title,
      body,
      sentAt: Date.now(),
      delivered: 0,
    });
    if (opts.notify) await opts.notify("telegram", watch.userId, title, body);
    if (outcome.status === "blocked_by_captcha") {
      await db.markWatchBlocked(watch.id);
    }
  }
  return { runId, status: outcome.status };
}
