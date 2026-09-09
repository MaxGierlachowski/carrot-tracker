/**
 * Recurring series: occurrence maths, on-demand materialization, and the
 * single/future/all edit and delete modes.
 *
 * The date arithmetic lives in `@/lib/recurring` so it stays pure and
 * unit-testable; this module turns those dates into rows. Expenses and incomes
 * share one implementation.
 */
import type PocketBase from "pocketbase";

import { computeOccurrences } from "@/lib/recurring";
import type { DateString, Id, RecurringTemplate, TransactionType } from "@/shared/types";

import * as recurringRepo from "../repositories/recurring";
import * as transactionsRepo from "../repositories/transactions";

/** How an edit or delete applies across a series. */
export type SeriesMode = "single" | "future" | "all";

/**
 * Creates any missing occurrences for the templates active in a date range.
 *
 * Called on read, so opening a date range the user has not visited before
 * brings its rows into existence. Idempotent through the
 * (recurring, transaction_date) unique index, so concurrent requests for the
 * same range converge instead of duplicating.
 */
export async function materialize(
  pb: PocketBase,
  trackerId: Id,
  userId: Id,
  startDate: DateString,
  endDate: DateString,
): Promise<{ created: number }> {
  const templates = await recurringRepo.listActiveInRange(pb, trackerId, startDate, endDate);
  if (!templates.length) return { created: 0 };

  const existing = await transactionsRepo.findExistingOccurrences(
    pb,
    templates.map((t) => t.id),
    startDate,
    endDate,
  );

  const toCreate: transactionsRepo.TransactionInsert[] = [];
  for (const template of templates) {
    const dates = computeOccurrences(
      startDate,
      endDate,
      template.frequency,
      template.startDate,
      template.endDate,
      template.excludedDates,
    );
    for (const date of dates) {
      if (existing.has(`${template.id}:${date}`)) continue;
      toCreate.push({
        trackerId,
        userId,
        type: template.type,
        description: template.description,
        amount: template.amount,
        category: template.category,
        date,
        accountId: template.accountId,
        recurringId: template.id,
        categorySource: "manual",
      });
    }
  }

  if (!toCreate.length) return { created: 0 };
  const { created } = await transactionsRepo.createMany(pb, toCreate);
  return { created };
}

/** The day before `date`, used when splitting a series. */
function previousDay(date: DateString): DateString {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y!, m! - 1, d!);
  dt.setDate(dt.getDate() - 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export interface EditSeriesInput {
  description?: string;
  amount?: number;
  category?: string;
  accountId?: Id | null;
}

/**
 * Applies an edit to one occurrence, to it and everything after it, or to the
 * whole series.
 *
 * `future` splits the series: the original template is closed off the day
 * before, and a new one carries the changed values from this date on. The
 * template has to be created before the occurrences can point at it, so this
 * cannot be a single batch; if the second step fails the new template is
 * removed rather than left orphaned.
 */
export async function editSeries(
  pb: PocketBase,
  transactionId: Id,
  template: RecurringTemplate,
  occurrenceDate: DateString,
  mode: SeriesMode,
  changes: EditSeriesInput,
  ctx: { trackerId: Id; userId: Id },
): Promise<void> {
  if (mode === "single") {
    // Detach this occurrence so the template no longer governs it.
    await transactionsRepo.update(pb, transactionId, { ...changes, recurringId: null });
    await recurringRepo.excludeDate(pb, template.id, occurrenceDate);
    return;
  }

  if (mode === "all") {
    await recurringRepo.update(pb, template.id, changes);
    await transactionsRepo.updateWhere(
      pb,
      { trackerId: ctx.trackerId, recurringId: template.id },
      changes,
    );
    return;
  }

  // mode === "future"
  const newTemplate = await recurringRepo.create(pb, {
    trackerId: ctx.trackerId,
    userId: ctx.userId,
    type: template.type,
    description: changes.description ?? template.description,
    amount: changes.amount ?? template.amount,
    category: changes.category ?? template.category,
    frequency: template.frequency,
    startDate: occurrenceDate,
    endDate: template.endDate,
    accountId: changes.accountId !== undefined ? changes.accountId : template.accountId,
    excludedDates: template.excludedDates.filter((d) => d >= occurrenceDate),
  });

  try {
    await recurringRepo.update(pb, template.id, { endDate: previousDay(occurrenceDate) });
    await transactionsRepo.updateWhere(
      pb,
      {
        trackerId: ctx.trackerId,
        recurringId: template.id,
        startDate: occurrenceDate,
      },
      { ...changes, recurringId: newTemplate.id },
    );
  } catch (err) {
    // Roll back the half-made split rather than leaving two templates covering
    // the same dates.
    await recurringRepo.remove(pb, newTemplate.id).catch(() => {});
    throw err;
  }
}

/** Deletes one occurrence, this one and later ones, or the whole series. */
export async function deleteSeries(
  pb: PocketBase,
  transactionId: Id,
  template: RecurringTemplate,
  occurrenceDate: DateString,
  mode: SeriesMode,
  trackerId: Id,
): Promise<void> {
  if (mode === "single") {
    // Exclude first: if the delete succeeded but the exclusion did not, the
    // next materialization would simply recreate the row.
    await recurringRepo.excludeDate(pb, template.id, occurrenceDate);
    await transactionsRepo.remove(pb, transactionId);
    return;
  }

  if (mode === "all") {
    // Cascade removes every occurrence.
    await recurringRepo.remove(pb, template.id);
    return;
  }

  await transactionsRepo.removeWhere(pb, {
    trackerId,
    recurringId: template.id,
    startDate: occurrenceDate,
  });
  const newEnd = previousDay(occurrenceDate);
  if (newEnd < template.startDate) {
    await recurringRepo.remove(pb, template.id);
  } else {
    await recurringRepo.update(pb, template.id, { endDate: newEnd });
  }
}

/** Converts an existing one-off transaction into a recurring series. */
export async function convertToRecurring(
  pb: PocketBase,
  transactionId: Id,
  data: {
    trackerId: Id;
    userId: Id;
    type: TransactionType;
    description: string;
    amount: number;
    category: string;
    frequency: RecurringTemplate["frequency"];
    startDate: DateString;
    endDate?: DateString | null;
    accountId?: Id | null;
  },
): Promise<RecurringTemplate> {
  const template = await recurringRepo.create(pb, { ...data, excludedDates: [] });
  await transactionsRepo.update(pb, transactionId, { recurringId: template.id });
  return template;
}
