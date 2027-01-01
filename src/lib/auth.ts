import type { NextRequest } from "next/server";
import { constantTimeEqual, sessionToken } from "./crypto";

export const SESSION_COOKIE = "st_session";

/** Session cookie value: "<userId>:<hmac(userId)>" — userId is recoverable. */
export function makeSessionCookie(userId: string): string {
  return `${userId}:${sessionToken(userId)}`;
}

export function parseSessionCookie(value: string | undefined): string | null {
  if (!value) return null;
  const idx = value.lastIndexOf(":");
  if (idx <= 0) return null;
  const userId = value.slice(0, idx);
  const sig = value.slice(idx + 1);
  if (!constantTimeEqual(sig, sessionToken(userId))) return null;
  return /^[0-9a-f-]{36}$/.test(userId) ? userId : null;
}

export function currentUser(req: NextRequest): string | null {
  return parseSessionCookie(req.cookies.get(SESSION_COOKIE)?.value);
}

export function cookieSecure(req: NextRequest): boolean {
  return req.headers.get("x-forwarded-proto") === "https";
}

/** In-memory sliding window limiter (per instance; blunts abuse, documented). */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 10_000) buckets.clear();
  return true;
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? "unknown";
}

/** Plan caps (v0 single free plan, documented). */
export const CAPS = {
  maxWatchlistsPerUser: 10,
  minCadenceMin: 60,
  maxChecksPerUserPerHour: 12,
};
