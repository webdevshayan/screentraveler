import { isIP, isIPv4, isIPv6 } from "node:net";

/**
 * SSRF blocklist for watched URLs (spec: no 10/8, 172.16/12, 192.168/16,
 * 169.254/16, 127/8, ::1, fc00::/7 — plus the usual infrastructure ranges).
 * DNS is resolved eagerly so the check sees the real address.
 */
const IPV4 = /^[0-9.]+$/;

function blockedV4(o: [number, number, number, number]): boolean {
  const [a, b, c] = o;
  return (
    a === 127 ||
    a === 10 ||
    a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function blockedV6(seg: number[]): boolean {
  const allZero = seg.every((s) => s === 0);
  if (allZero || (seg[0] === 0 && seg[1] === 0 && seg[2] === 0 && seg[3] === 0 && seg[4] === 0 && seg[5] === 0xffff)) {
    // :: and ::ffff:x.y.z.w mapped — check the embedded v4.
    const v4: [number, number, number, number] = [
      (seg[6] >> 8) & 0xff,
      seg[6] & 0xff,
      (seg[7] >> 8) & 0xff,
      seg[7] & 0xff,
    ];
    return allZero ? true : blockedV4(v4);
  }
  const local = (seg[0] & 0xfe00) === 0xfc00; // fc00::/7 unique local
  const link = (seg[0] & 0xffc0) === 0xfe80; // fe80::/10 link local
  const multicast = (seg[0] & 0xff00) === 0xff00; // ff00::/8
  // 2000::/3 is the normal public unicast internet — must NOT be blocked.
  return local || link || multicast;
}

function ipBlocked(ip: string): boolean {
  if (isIPv4(ip)) {
    const o = ip.split(".").map(Number) as [number, number, number, number];
    return blockedV4(o);
  }
  if (isIPv6(ip)) {
    // Expand via URL-parsed forms; parse with built-in by borrowing URL host.
    const seg = expandV6(ip);
    return seg ? blockedV6(seg) : true;
  }
  return true;
}

function expandV6(ip: string): number[] | null {
  const parts = ip.split("::");
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0) return null;
  const seg = [...head, ...new Array(fill).fill("0"), ...tail].map((s) => parseInt(s, 16));
  if (seg.length !== 8 || seg.some((n) => Number.isNaN(n))) return null;
  return seg;
}

export async function validateWatchUrl(raw: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: "invalid URL" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "only http/https are allowed" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "credentials in URL are not allowed" };
  }
  const host = parsed.hostname;
  if (!host) return { ok: false, error: "URL has no host" };

  const addrs = isIP(host) ? [host] : await resolve(host, parsed.port || (parsed.protocol === "https:" ? "443" : "80"));
  if (!addrs.length) return { ok: false, error: `cannot resolve host '${host}'` };
  for (const ip of addrs) {
    if (ipBlocked(ip)) return { ok: false, error: `host '${host}' resolves to a blocked address (${ip})` };
  }
  return { ok: true, url: parsed.toString() };
}

async function resolve(host: string, port: string): Promise<string[]> {
  try {
    const res = await (await import("node:dns/promises")).lookup(host, { all: true });
    return res.map((r) => r.address);
  } catch {
    return [];
  }
}

/** Validate a CSS selector: only standard selector syntax (no JS eval ever). */
export function isValidCssSelector(selector: string): boolean {
  if (!selector || selector.length > 500) return false;
  // Reject anything that smells like script-injection or JS vectors.
  if (/[<{]|javascript:|on\w+\s*=/i.test(selector)) return false;
  // Conservative CSS selector grammar: classes, ids, tags, attributes,
  // combinators, pseudo-classes with parens.
  return /^[A-Za-z0-9_\-\*\[\]\(\)\.\s>#~=:,"'\^\$\|\*\/]+$/.test(selector) && /\S/.test(selector);
}
