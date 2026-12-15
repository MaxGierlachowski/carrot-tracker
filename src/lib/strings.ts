/**
 * String comparison shared by matching, transfer detection, merchant
 * resolution and import de-duplication. One implementation, so "similar"
 * means the same thing everywhere.
 */

/** Edit distance: insertions, deletions and substitutions, each costing 1. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  // Two rolling rows instead of the full matrix.
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

/**
 * Similarity in [0, 1]: 1 minus the edit distance over the longer length.
 * Two empty strings count as `whenEmpty` (callers differ on whether "nothing"
 * resembles "nothing").
 */
export function similarity(a: string, b: string, whenEmpty = 1): number {
  if (a === b) return a.length ? 1 : whenEmpty;
  const longest = Math.max(a.length, b.length);
  if (!longest) return whenEmpty;
  return 1 - levenshtein(a, b) / longest;
}

/**
 * The comparable core of a booking text: lower case, accents folded, anything
 * but letters and digits turned into single spaces.
 */
export function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
