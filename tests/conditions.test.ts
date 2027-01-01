import { describe, expect, it } from "vitest";
import { evaluateCondition, parseCondition } from "@/lib/conditions";

describe("condition parser", () => {
  it("parses every documented op", () => {
    expect(parseCondition("contains:In stock")).toEqual({ op: "contains", arg: "In stock" });
    expect(parseCondition("not-contains:SOLD OUT")).toEqual({ op: "not-contains", arg: "SOLD OUT" });
    expect(parseCondition("equals:$49.99")).toEqual({ op: "equals", arg: "$49.99" });
    expect(parseCondition("price-below:49.99")).toEqual({ op: "price-below", arg: 49.99 });
    expect(parseCondition("price-above:100")).toEqual({ op: "price-above", arg: 100 });
    expect(parseCondition("regex:^IN STOCK$")).toEqual({ op: "regex", arg: /^IN STOCK$/ });
    expect(parseCondition("changed")).toEqual({ op: "changed" });
    expect(parseCondition("")).toEqual({ op: "changed" });
  });

  it("rejects unknown or malformed conditions", () => {
    expect(parseCondition("eval:process.exit(1)")).toBeNull();
    expect(parseCondition("contains:")).toBeNull();
    expect(parseCondition("price-below:abc")).toBeNull();
    expect(parseCondition("price-below:")).toBeNull();
    expect(parseCondition("regex:[unclosed")).toBeNull();
    expect(parseCondition("bogus:x")).toBeNull();
  });
});

describe("condition evaluation", () => {
  it("contains / not-contains are case-insensitive", () => {
    expect(evaluateCondition(parseCondition("contains:in stock")!, "IN STOCK", null)).toBe(true);
    expect(evaluateCondition(parseCondition("not-contains:sold out")!, "IN STOCK", null)).toBe(true);
    expect(evaluateCondition(parseCondition("contains:sold")!, "IN STOCK", null)).toBe(false);
  });

  it("price conditions read the first number (comma-tolerant)", () => {
    expect(evaluateCondition(parseCondition("price-below:50")!, "Price: $1,299.00", null)).toBe(false);
    expect(evaluateCondition(parseCondition("price-below:50")!, "Now $49.50", null)).toBe(true);
    expect(evaluateCondition(parseCondition("price-above:100")!, "1,299.00", null)).toBe(true);
    expect(evaluateCondition(parseCondition("price-below:50")!, "no number here", null)).toBe(false);
  });

  it("changed only fires when a previous value exists", () => {
    expect(evaluateCondition({ op: "changed" }, "new", null)).toBe(false);
    expect(evaluateCondition({ op: "changed" }, "new", "old")).toBe(true);
    expect(evaluateCondition({ op: "changed" }, "same", "same")).toBe(false);
  });

  it("regex evaluates", () => {
    expect(evaluateCondition(parseCondition("regex:^IN STOCK$")!, "IN STOCK", null)).toBe(true);
    expect(evaluateCondition(parseCondition("regex:^IN STOCK$")!, "OUT OF STOCK", null)).toBe(false);
  });
});
