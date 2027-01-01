import { describe, expect, it } from "vitest";
import { isValidCssSelector, validateWatchUrl } from "@/lib/ssrf";

describe("SSRF blocklist on watched URLs", () => {
  const blocked = [
    "http://127.0.0.1/x",
    "http://10.1.2.3/",
    "http://172.16.0.1/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://0.0.0.0/",
    "http://100.64.1.1/",
    "http://198.18.0.1/",
    "http://[::1]/",
    "http://[fc00::1]/",
    "http://[fe80::1]/",
    "http://[::ffff:127.0.0.1]/",
    "ftp://example.com/",
    "http://user:pass@example.com/",
    "not a url",
  ];
  for (const url of blocked) {
    it(`rejects ${url}`, async () => {
      const r = await validateWatchUrl(url);
      expect(r.ok).toBe(false);
    });
  }

  it("accepts public http(s) URLs", async () => {
    for (const url of ["https://example.com/p", "http://example.com/"]) {
      const r = await validateWatchUrl(url);
      expect(r.ok).toBe(true);
    }
  });
});

describe("CSS selector validation (no JS eval ever)", () => {
  it("accepts standard selectors", () => {
    for (const s of [".price", "#main .cost span", "div[data-testid='price']", "h1", "td:nth-child(2)"]) {
      expect(isValidCssSelector(s)).toBe(true);
    }
  });
  it("rejects injection vectors and non-selectors", () => {
    for (const s of ["", "<script>", "javascript:alert(1)", ".x onclick=evil", "{bad}", "a{}", "   "]) {
      expect(isValidCssSelector(s)).toBe(false);
    }
  });
});
