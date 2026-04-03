import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables, TablesInsert } from "./database.types";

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

/**
 * Materializes missing expense rows for all recurring_expenses templates
 * that are active within the given date range.
 */
export async function materializeExpenses(
  supabase: SupabaseClient<Database>,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<void> {
  const { data: templates, error: tErr } = await supabase
    .from("recurring_expenses")
    .select("*")
    .lte("start_date", endDate)
    .or(`end_date.is.null,end_date.gte.${startDate}`);

  if (tErr || !templates || templates.length === 0) return;

  const templateIds = templates.map((t) => t.id);

  const { data: existing } = await supabase
    .from("expenses")
    .select("recurring_expense_id, expense_date")
    .in("recurring_expense_id", templateIds)
    .gte("expense_date", startDate)
    .lte("expense_date", endDate);

  const existingSet = new Set(
    (existing ?? []).map((e) => `${e.recurring_expense_id}:${e.expense_date}`),
  );

  const toInsert: TablesInsert<"expenses">[] = [];

  for (const tmpl of templates) {
    const excluded = (Array.isArray(tmpl.excluded_dates)
      ? tmpl.excluded_dates
      : []) as string[];

    const dates = computeOccurrences(
      startDate,
      endDate,
      tmpl.frequency as Frequency,
      tmpl.start_date,
      tmpl.end_date,
      excluded,
    );

    for (const date of dates) {
      if (!existingSet.has(`${tmpl.id}:${date}`)) {
        toInsert.push({
          user_id: userId,
          tracker_id: tmpl.tracker_id,
          description: tmpl.description,
          amount: tmpl.amount,
          category: tmpl.category,
          expense_date: date,
          recurring_expense_id: tmpl.id,
          account_id: tmpl.account_id,
        });
      }
    }
  }

  if (toInsert.length > 0) {
    await supabase.from("expenses").upsert(toInsert, {
      onConflict: "recurring_expense_id,expense_date",
      ignoreDuplicates: true,
    });
  }
}

/**
 * Materializes missing income rows for all recurring_incomes templates
 * that are active within the given date range.
 */
export async function materializeIncomes(
  supabase: SupabaseClient<Database>,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<void> {
  const { data: templates, error: tErr } = await supabase
    .from("recurring_incomes")
    .select("*")
    .lte("start_date", endDate)
    .or(`end_date.is.null,end_date.gte.${startDate}`);

  if (tErr || !templates || templates.length === 0) return;

  const templateIds = templates.map((t) => t.id);

  const { data: existing } = await supabase
    .from("incomes")
    .select("recurring_income_id, income_date")
    .in("recurring_income_id", templateIds)
    .gte("income_date", startDate)
    .lte("income_date", endDate);

  const existingSet = new Set(
    (existing ?? []).map((e) => `${e.recurring_income_id}:${e.income_date}`),
  );

  const toInsert: TablesInsert<"incomes">[] = [];

  for (const tmpl of templates) {
    const excluded = (Array.isArray(tmpl.excluded_dates)
      ? tmpl.excluded_dates
      : []) as string[];

    const dates = computeOccurrences(
      startDate,
      endDate,
      tmpl.frequency as Frequency,
      tmpl.start_date,
      tmpl.end_date,
      excluded,
    );

    for (const date of dates) {
      if (!existingSet.has(`${tmpl.id}:${date}`)) {
        toInsert.push({
          user_id: userId,
          tracker_id: tmpl.tracker_id,
          description: tmpl.description,
          amount: tmpl.amount,
          category: tmpl.category,
          income_date: date,
          recurring_income_id: tmpl.id,
          account_id: tmpl.account_id,
        });
      }
    }
  }

  if (toInsert.length > 0) {
    await supabase.from("incomes").upsert(toInsert, {
      onConflict: "recurring_income_id,income_date",
      ignoreDuplicates: true,
    });
  }
}
