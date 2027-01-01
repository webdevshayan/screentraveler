/**
 * Watch condition parser + evaluator — pure, no I/O.
 *
 * Grammar: `<op>:<argument>`
 *   contains:TEXT        — selected text contains TEXT (case-insensitive)
 *   not-contains:TEXT    — selected text does NOT contain TEXT
 *   equals:TEXT          — selected text equals TEXT (trimmed)
 *   price-below:N        — first number found in the selected text is < N
 *   price-above:N        — first number found in the selected text is > N
 *   regex:PATTERN        — selected text matches PATTERN (RE2-ish JS regex)
 *   changed              — text differs from the previous check (default)
 */

export type Condition =
  | { op: "contains"; arg: string }
  | { op: "not-contains"; arg: string }
  | { op: "equals"; arg: string }
  | { op: "price-below"; arg: number }
  | { op: "price-above"; arg: number }
  | { op: "regex"; arg: RegExp }
  | { op: "changed" };

const OPS = ["contains", "not-contains", "equals", "price-below", "price-above", "regex", "changed"] as const;

export function parseCondition(raw: string): Condition | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { op: "changed" };
  const idx = trimmed.indexOf(":");
  const op = (idx === -1 ? trimmed : trimmed.slice(0, idx)).toLowerCase();
  const arg = idx === -1 ? "" : trimmed.slice(idx + 1).trim();
  if (!OPS.includes(op as (typeof OPS)[number])) return null;
  switch (op) {
    case "contains":
    case "not-contains":
      if (!arg) return null;
      return { op, arg };
    case "equals":
      if (arg === "") return null;
      return { op, arg };
    case "price-below":
    case "price-above": {
      const cleaned = arg.replace(/[^0-9.]/g, "");
      const n = Number(cleaned);
      if (!cleaned || !Number.isFinite(n)) return null;
      return { op, arg: n };
    }
    case "regex":
      try {
        return { op: "regex", arg: new RegExp(arg) };
      } catch {
        return null;
      }
    case "changed":
      return { op: "changed" };
    default:
      return null;
  }
}

function firstNumber(text: string): number | null {
  const m = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/**
 * Evaluate a condition.
 * @param condition the parsed condition
 * @param text      newly fetched selected text
 * @param previous  previous selected text (null on first check)
 */
export function evaluateCondition(condition: Condition, text: string, previous: string | null): boolean {
  switch (condition.op) {
    case "contains":
      return text.toLowerCase().includes(condition.arg.toLowerCase());
    case "not-contains":
      return !text.toLowerCase().includes(condition.arg.toLowerCase());
    case "equals":
      return text.trim() === condition.arg;
    case "price-below": {
      const n = firstNumber(text);
      return n !== null && n < condition.arg;
    }
    case "price-above": {
      const n = firstNumber(text);
      return n !== null && n > condition.arg;
    }
    case "regex":
      return condition.arg.test(text);
    case "changed":
      return previous === null ? false : text !== previous;
    default:
      return false;
  }
}
