/**
 * Check engine: fetches a watched page, extracts the selector's text, detects
 * captcha interstitials, computes the diff, evaluates the condition.
 *
 * Two fetch modes behind one interface (see lib/fetchers.ts):
 *   - fetchFetcher: fetch + cheerio extraction (default, cheap)
 *   - playwrightFetcher: real browser via @sparticuz/chromium (render=1)
 *
 * Captcha pages are REPORTED, never bypassed (spec requirement).
 */

import * as cheerio from "cheerio";
import { evaluateCondition, type Condition } from "./conditions";
import { diffText } from "./diff";

export interface FetchPageResult {
  ok: boolean;
  status: number;
  html?: string;
  screenshotBase64?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface CheckOutcome {
  status: "ok" | "changed" | "condition_met" | "blocked_by_captcha" | "error";
  text: string;
  diff: { added: string[]; removed: string[]; changed: boolean };
  conditionMet: boolean;
  screenshotBase64?: string;
  errorCode?: string;
  errorMessage?: string;
}

const CAPTCHA_MARKERS = [
  "cf-challenge",
  "cf_chl_opt",
  "challenge-platform",
  "g-recaptcha",
  "grecaptcha",
  "hcaptcha",
  "px-captcha",
  "are you a robot",
  "verify you are human",
];

export function looksLikeCaptcha(html: string): boolean {
  const lower = html.toLowerCase();
  return CAPTCHA_MARKERS.some((m) => lower.includes(m));
}

/** Extract text for a validated CSS selector. */
export function extractSelectorText(html: string, selector: string): string | null {
  try {
    const $ = cheerio.load(html);
    const el = $(selector).first();
    if (el.length === 0) return null;
    return el.text().replace(/\s+/g, " ").trim();
  } catch {
    return null;
  }
}

/**
 * Run one check. Pure relative to the injected page fetcher and clock —
 * tests inject a fake fetcher.
 */
export async function runCheck(
  opts: {
    selector: string;
    condition: Condition;
    previousValue: string | null;
  } & ({ page: FetchPageResult } | { html: string; screenshotBase64?: string }),
): Promise<CheckOutcome> {
  const page = "page" in opts ? opts.page : { ok: true, status: 200, html: opts.html, screenshotBase64: opts.screenshotBase64 };
  if (!page.ok || page.html === undefined) {
    return {
      status: "error",
      text: "",
      diff: { added: [], removed: [], changed: false },
      conditionMet: false,
      errorCode: page.errorCode ?? `http_${page.status}`,
      errorMessage: page.errorMessage ?? "fetch failed",
    };
  }
  if (looksLikeCaptcha(page.html)) {
    return {
      status: "blocked_by_captcha",
      text: "",
      diff: { added: [], removed: [], changed: false },
      conditionMet: false,
      errorCode: "captcha",
      errorMessage: "page is protected by a captcha — reported, not bypassed",
    };
  }
  const text = extractSelectorText(page.html, opts.selector);
  if (text === null) {
    return {
      status: "error",
      text: "",
      diff: { added: [], removed: [], changed: false },
      conditionMet: false,
      errorCode: "selector_not_found",
      errorMessage: `selector did not match any element`,
    };
  }
  const diff = diffText(opts.previousValue, text);
  const conditionMet = evaluateCondition(opts.condition, text, opts.previousValue);
  let status: CheckOutcome["status"] = "ok";
  if (opts.previousValue !== null && diff.changed) status = "changed";
  if (conditionMet) status = "condition_met";
  return {
    status,
    text,
    diff,
    conditionMet,
    screenshotBase64: page.screenshotBase64,
  };
}
