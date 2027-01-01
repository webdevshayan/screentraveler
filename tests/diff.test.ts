import { describe, expect, it } from "vitest";
import { diffText } from "@/lib/diff";

describe("diffText", () => {
  it("first check (no previous) is not a change", () => {
    expect(diffText(null, "$49.99")).toEqual({ added: [], removed: [], changed: false });
  });

  it("detects line-level additions and removals", () => {
    const d = diffText("Price: $49.99\nIn stock", "Price: $39.99\nIn stock\nFree shipping");
    expect(d.changed).toBe(true);
    expect(d.removed).toEqual(["Price: $49.99"]);
    expect(d.added).toEqual(["Price: $39.99", "Free shipping"]);
  });

  it("whitespace normalization avoids noise", () => {
    expect(diffText("In   stock", "In stock")).toEqual({ added: [], removed: [], changed: false });
    expect(diffText("a\n\nb", "a\nb").changed).toBe(false);
  });

  it("handles full replacement", () => {
    const d = diffText("old text", "new text");
    expect(d).toEqual({ added: ["new text"], removed: ["old text"], changed: true });
  });
});
