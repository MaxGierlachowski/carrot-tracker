/**
 * Pure scoring helpers for internal-transfer detection.
 *
 * Kept separate from the service that queries the database so the matching
 * rules stay unit-testable and free of any backend dependency.
 */
import { daysBetween } from "./dates";
import { similarity } from "./strings";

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

  return similarity(n1, n2);
}

export function dateDifference(date1: string, date2: string): number {
  return Math.abs(daysBetween(date1, date2));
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
