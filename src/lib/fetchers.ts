/**
 * Page fetchers behind one interface.
 *   fetchFetcher  — fetch + cheerio (default)
 *   playwrightFetcher — real Chromium via @sparticuz/chromium (render=1),
 *     loaded LAZILY: a module-load failure must degrade to an error run, not
 *     a 500 (lesson from the workspace DeepSeek incident).
 *
 * Optional encrypted session profiles (cookies) are attached by both.
 * Playwright runs are sandboxed: no filesystem writes, fixed UA, no JS eval
 * of user data — the user input is only a CSS selector used with page.$().
 */

import * as cheerio from "cheerio";
import type { FetchPageResult } from "./checker";
import { validateWatchUrl } from "./ssrf";

export interface PageFetchInput {
  url: string;
  /** Decrypted cookie string "name=value; name2=value2" (optional). */
  cookieHeader?: string;
  /** Max response body bytes (1 MB default). */
  maxBytes?: number;
}

export type PageFetcher = (input: PageFetchInput) => Promise<FetchPageResult>;

export const fetchFetcher: PageFetcher = async ({ url, cookieHeader, maxBytes = 1_000_000 }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    // Re-validate every redirect hop: each hop resolves DNS fresh, so a host
    // that passed validation at create time can still bounce to a private or
    // loopback address later.
    let hopUrl = url;
    let res: Response | null = null;
    for (let hop = 0; hop < 6; hop++) {
      const verdict = await validateWatchUrl(hopUrl);
      if (!verdict.ok) {
        return { ok: false, status: 400, errorCode: "blocked_url", errorMessage: verdict.error };
      }
      res = await fetch(hopUrl, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; ScreenTraveler/0.1; +https://screentraveler.vercel.app)",
          accept: "text/html,application/xhtml+xml",
          ...(cookieHeader ? { cookie: cookieHeader } : {}),
        },
      });
      if (res.status >= 301 && res.status <= 308) {
        const location = res.headers.get("location");
        if (!location) break;
        hopUrl = new URL(location, hopUrl).toString();
        continue;
      }
      break;
    }
    if (!res) {
      return { ok: false, status: 502, errorCode: "network_error", errorMessage: "no response after redirects" };
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      return { ok: false, status: res.status, errorCode: "too_large", errorMessage: "response body exceeds limit" };
    }
    return { ok: res.ok, status: res.status, html: new TextDecoder("utf-8", { fatal: false }).decode(buf) };
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: aborted ? 504 : 502,
      errorCode: aborted ? "timeout" : "network_error",
      errorMessage: String(err).slice(0, 160),
    };
  } finally {
    clearTimeout(timer);
  }
};

export const playwrightFetcher: PageFetcher = async ({ url, cookieHeader }) => {
  const [{ default: chromium }, { chromium: playwright }] = await Promise.all([
    import("@sparticuz/chromium"),
    import("playwright-core"),
  ]);
  let browser: Awaited<ReturnType<typeof playwright.launch>> | null = null;
  try {
    const executablePath = await chromium.executablePath();
    browser = await playwright.launch({
      args: chromium.args,
      executablePath,
      headless: true,
      timeout: 30_000,
    });
    const context = await browser.newContext({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 800 },
      ...(cookieHeader ? { extraHTTPHeaders: { cookie: cookieHeader } } : {}),
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
    const html = await page.content();
    // JPEG screenshot, capped quality/size; stored as a data URI by the caller.
    const shot = await page.screenshot({ type: "jpeg", quality: 55, fullPage: false });
    return {
      ok: true,
      status: 200,
      html,
      screenshotBase64: shot.length <= 400_000 ? shot.toString("base64") : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      errorCode: "browser_error",
      errorMessage: String(err).slice(0, 160),
    };
  } finally {
    await browser?.close().catch(() => {});
  }
};

export function getFetcher(render: boolean): PageFetcher {
  return render ? playwrightFetcher : fetchFetcher;
}

/** Extract text with cheerio (shared by both fetchers). */
export function extractText(html: string, selector: string): string | null {
  try {
    const $ = cheerio.load(html);
    const el = $(selector).first();
    return el.length ? el.text().replace(/\s+/g, " ").trim() : null;
  } catch {
    return null;
  }
}
