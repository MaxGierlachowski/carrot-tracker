/**
 * Recurring-occurrence maths.
 *
 * Pure and free of any backend dependency: given a template and a window, it
 * says which dates fall inside. Turning those dates into rows is the job of
 * `@/server/services/recurring`.
 */
type Frequency = "daily" | "weekly" | "monthly" | "yearly";

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addFrequency(base: Date, frequency: Frequency, n: number): Date {
  const result = new Date(base);
  switch (frequency) {
    case "daily":
      result.setDate(result.getDate() + n);
      break;
    case "weekly":
      result.setDate(result.getDate() + n * 7);
      break;
    case "monthly": {
      const targetMonth = result.getMonth() + n;
      result.setMonth(targetMonth);
      // Handle overflow: e.g. Jan 31 + 1 month → Feb 28
      if (result.getMonth() !== ((targetMonth % 12) + 12) % 12) {
        result.setDate(0); // last day of previous month
      }
      break;
    }
    case "yearly": {
      const targetYear = result.getFullYear() + n;
      result.setFullYear(targetYear);
      // Handle leap year: Feb 29 in a non-leap year → Feb 28
      if (result.getMonth() !== base.getMonth()) {
        result.setDate(0);
      }
      break;
    }
  }
  return result;
}

/**
 * Computes all occurrence dates for a recurring template that fall within
 * [rangeStart, rangeEnd], excluding any dates in the exclusion list.
 */
export function computeOccurrences(
  rangeStart: string,
  rangeEnd: string,
  frequency: Frequency,
  recurringStart: string,
  recurringEnd: string | null,
  excludedDates: string[],
): string[] {
  const rStart = parseDate(rangeStart);
  const rEnd = parseDate(rangeEnd);
  const recStart = parseDate(recurringStart);
  const recEnd = recurringEnd ? parseDate(recurringEnd) : null;
  const excluded = new Set(excludedDates);

  const occurrences: string[] = [];
  let n = 0;

  while (true) {
    const date = addFrequency(recStart, frequency, n);
    n++;

    if (date > rEnd) break;
    if (recEnd && date > recEnd) break;
    if (date < rStart) continue;

    const dateStr = formatDate(date);
    if (!excluded.has(dateStr)) {
      occurrences.push(dateStr);
    }
  }

  return occurrences;
}
