/**
 * Text diff for watch results — pure. Line-level LCS diff, compact JSON:
 * { added: string[], removed: string[], changed: boolean }
 */

export interface TextDiff {
  added: string[];
  removed: string[];
  changed: boolean;
}

/** Normalize whitespace so cosmetic HTML changes do not create noise. */
function normalize(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0);
}

export function diffText(previous: string | null, current: string): TextDiff {
  // First check establishes the baseline — it is not a diff.
  if (previous === null) return { added: [], removed: [], changed: false };
  const a = normalize(previous);
  const b = normalize(current);
  // LCS table (bounded: cap inputs to 500 lines each to bound memory).
  const cap = (arr: string[]) => (arr.length > 500 ? arr.slice(0, 500) : arr);
  const [x, y] = [cap(a), cap(b)];
  const m = x.length;
  const n = y.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const added: string[] = [];
  const removed: string[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (x[i] === y[j]) {
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      removed.push(x[i++]);
    } else {
      added.push(y[j++]);
    }
  }
  while (i < m) removed.push(x[i++]);
  while (j < n) added.push(y[j++]);
  return { added, removed, changed: added.length > 0 || removed.length > 0 };
}
