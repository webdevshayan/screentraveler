import { describe, expect, it } from "vitest";
import { extractSelectorText, looksLikeCaptcha, runCheck } from "@/lib/checker";
import { fetchFetcher } from "@/lib/fetchers";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";

const HTML = `<html><body><div class="price">$49.99</div><div class="stock">In stock</div></body></html>`;

describe("checker", () => {
  it("extracts selector text", () => {
    expect(extractSelectorText(HTML, ".price")).toBe("$49.99");
    expect(extractSelectorText(HTML, ".missing")).toBeNull();
    expect(extractSelectorText(HTML, "bad{")).toBeNull();
  });

  it("detects captcha interstitials (report, never bypass)", () => {
    expect(looksLikeCaptcha("<html>cf_chl_opt please verify you are human</html>")).toBe(true);
    expect(looksLikeCaptcha("<html><div class='g-recaptcha'></div></html>")).toBe(true);
    expect(looksLikeCaptcha(HTML)).toBe(false);
    const out = runCheck({
      selector: ".price",
      condition: { op: "changed" },
      previousValue: "$49.99",
      page: { ok: true, status: 200, html: "<html>g-recaptcha verify</html>" },
    });
    return out.then((r) => {
      expect(r.status).toBe("blocked_by_captcha");
      expect(r.errorMessage).toMatch(/captcha/);
    });
  });

  it("full cycle: first check stores value, second detects change and stays met", async () => {
    // price-below is evaluated immediately: $49.99 < 50 → condition_met on the
    // very first check (the user asked to know when it drops below 50).
    const first = await runCheck({ selector: ".price", condition: { op: "price-below", arg: 50 }, previousValue: null, html: HTML });
    expect(first.status).toBe("condition_met");
    expect(first.text).toBe("$49.99");

    const second = await runCheck({
      selector: ".price",
      condition: { op: "price-below", arg: 50 },
      previousValue: "$49.99",
      html: `<html><body><div class="price">$39.99</div></body></html>`,
    });
    expect(second.status).toBe("condition_met");
    expect(second.diff.changed).toBe(true);
    expect(second.conditionMet).toBe(true);
    // A plain "changed" condition firing IS the condition met.
    const changed = await runCheck({
      selector: ".price",
      condition: { op: "changed" },
      previousValue: "$49.99",
      html: `<html><body><div class="price">$39.99</div></body></html>`,
    });
    expect(changed.status).toBe("condition_met");
    expect(changed.conditionMet).toBe(true);
    // No change → plain ok, no diff.
    const same = await runCheck({
      selector: ".price",
      condition: { op: "changed" },
      previousValue: "$39.99",
      html: `<html><body><div class="price">$39.99</div></body></html>`,
    });
    expect(same.status).toBe("ok");
    expect(same.diff.changed).toBe(false);
  });

  it("handles fetch failure and selector-not-found as error runs", async () => {
    const err = await runCheck({ selector: ".price", condition: { op: "changed" }, previousValue: "x", page: { ok: false, status: 502, errorCode: "network_error" } });
    expect(err.status).toBe("error");
    const miss = await runCheck({ selector: ".missing", condition: { op: "changed" }, previousValue: null, html: HTML });
    expect(miss.status).toBe("error");
    expect(miss.errorCode).toBe("selector_not_found");
  });
});

describe("crypto + session", () => {
  it("session profile blob round-trips and never stores plaintext", () => {
    const blob = encryptSecret("session=abc123; other=xyz");
    expect(blob.startsWith("v1:")).toBe(true);
    expect(blob).not.toContain("session=abc123");
    expect(decryptSecret(blob)).toBe("session=abc123; other=xyz");
  });
});

describe("fetchFetcher", () => {
  it("returns structured errors without throwing", async () => {
    const r = await fetchFetcher({ url: "http://127.0.0.1:9/nothing" });
    expect(r.ok).toBe(false);
    expect(r.errorCode).toBeDefined();
  });
});
