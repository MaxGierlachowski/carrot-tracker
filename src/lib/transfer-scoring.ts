/**
 * Pure scoring helpers for internal-transfer detection.
 *
 * Kept separate from the service that queries the database so the matching
 * rules stay unit-testable and free of any backend dependency.
 */

export function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i]![j] = dp[i - 1]![j - 1]!;
      } else {
        dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + 1)!;
      }
    }
  }

  return dp[m]![n]!;
}

export function normalizeDescription(description: string): string {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function descriptionSimilarity(desc1: string, desc2: string): number {
  const n1 = normalizeDescription(desc1);
  const n2 = normalizeDescription(desc2);

  if (n1 === n2) return 1.0;

  const maxLen = Math.max(n1.length, n2.length);
  if (maxLen === 0) return 1.0;

  const distance = levenshteinDistance(n1, n2);
  return 1 - distance / maxLen;
}

export function dateDifference(date1: string, date2: string): number {
  const d1 = new Date(date1 + "T00:00:00");
  const d2 = new Date(date2 + "T00:00:00");
  return Math.abs((d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24));
}

export function computeConfidence(sameDay: boolean, dayDiff: number, similarity: number): number {
  let score = 50;

  if (sameDay) {
    score += 30;
  } else if (dayDiff === 1) {
    score += 25;
  } else if (dayDiff === 2) {
    score += 15;
  }

  score += Math.round(similarity * 20);

  return score;
}
