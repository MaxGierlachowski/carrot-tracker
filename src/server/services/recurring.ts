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
 * How far back a rangeless read materializes. A series started years ago would
 * otherwise create one row per day since, on a view the user did not scope.
 */
const HORIZON_BACK_MONTHS = 12;

/**
 * How far ahead it materializes.
 *
 * This used to stop at the end of the current month, which made the horizon
 * depend on when a series happened to be created: older series carried rows
 * months into the future (materialized when someone once opened a wide range),
 * while a series created today produced nothing past month end. Two series with
 * the same frequency therefore showed different horizons in the same list.
 *
 * A fixed number of whole months ahead makes it the same for every series and
 * for every caller, and keeps it bounded -- the alternative, materializing to
 * each template's own end date, is unbounded for an open-ended series.
 */
const HORIZON_FORWARD_MONTHS = 3;

/**
 * The window used when the caller asks for no particular range.
 *
 * The dashboard's default view has no date filter, and a read without one used
 * to skip materialization entirely, so a series the user had just created
 * produced no rows at all until they happened to pick a range. Both ends are
 * snapped to month boundaries so the window only moves once a month rather than
 * every day.
 */
export function defaultWindow(today = new Date()): { start: DateString; end: DateString } {
  const start = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - HORIZON_BACK_MONTHS, 1),
  );
  // Day 0 of a month is the last day of the one before it.
  const end = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + HORIZON_FORWARD_MONTHS + 1, 0),
  );
  return { start: toIsoDate(start), end: toIsoDate(end) };
}

const toIsoDate = (d: Date): DateString => d.toISOString().slice(0, 10) as DateString;

/**
 * Creates any missing occurrences for the templates active in a date range.
 *
 * Called on read, so opening a date range the user has not visited before
 * brings its rows into existence. Idempotent through the
 * (recurring, transaction_date) unique index, so concurrent requests for the
 * same range converge instead of duplicating.
 *
 * Both dates are optional together: a caller with no range gets
 * `defaultWindow()` rather than no materialization at all.
 */
export async function materialize(
  pb: PocketBase,
  trackerId: Id,
  userId: Id,
  from?: DateString,
  to?: DateString,
): Promise<{ created: number }> {
  const fallback = defaultWindow();
  const startDate = from ?? fallback.start;
  const endDate = to ?? fallback.end;

  const templates = await recurringRepo.listActiveInRange(pb, trackerId, startDate, endDate);
  return materializeTemplates(pb, trackerId, userId, templates, startDate, endDate);
}

/**
 * The insert half of `materialize`, for callers that already know which
 * templates to expand -- re-materializing one series after it was edited, for
 * instance, without re-reading every template in the tracker.
 */
export async function materializeTemplates(
  pb: PocketBase,
  trackerId: Id,
  userId: Id,
  templates: readonly RecurringTemplate[],
  startDate: DateString,
  endDate: DateString,
): Promise<{ created: number }> {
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

/** Occurrence ids are pruned in batches small enough for one filter string. */
const PRUNE_CHUNK = 100;

/** The parts of a template that decide which dates it produces. */
export type Schedule = Pick<
  RecurringTemplate,
  "frequency" | "startDate" | "endDate" | "excludedDates"
>;

/**
 * Which of the dates a series has already materialized its schedule no longer
 * produces -- because the start moved later, the end moved earlier, or the
 * frequency changed and they no longer land on the grid.
 *
 * Judged over the range the rows actually span rather than over the
 * materialization horizon, so occurrences an earlier, wider horizon created are
 * kept when they still land on the schedule instead of being deleted as a side
 * effect of an unrelated edit.
 */
export function offScheduleDates(
  schedule: Schedule,
  existing: readonly DateString[],
): DateString[] {
  if (!existing.length) return [];
  const last = existing.reduce((max, d) => (d > max ? d : max), schedule.startDate);
  const valid = new Set(
    computeOccurrences(
      schedule.startDate,
      last,
      schedule.frequency,
      schedule.startDate,
      schedule.endDate,
      schedule.excludedDates,
    ),
  );
  return existing.filter((d) => !valid.has(d));
}

/** Deletes the occurrences `offScheduleDates` identifies. */
async function pruneOffScheduleOccurrences(
  pb: PocketBase,
  template: RecurringTemplate,
  trackerId: Id,
): Promise<number> {
  const occurrences = await transactionsRepo.listAll(
    pb,
    { trackerId, recurringId: template.id },
    { expand: false },
  );
  if (!occurrences.length) return 0;

  const stale = new Set(
    offScheduleDates(
      template,
      occurrences.map((t) => t.date),
    ),
  );
  const staleIds = occurrences.filter((t) => stale.has(t.date)).map((t) => t.id);
  if (!staleIds.length) return 0;

  let removed = 0;
  for (let i = 0; i < staleIds.length; i += PRUNE_CHUNK) {
    removed += await transactionsRepo.removeWhere(pb, {
      trackerId,
      recurringId: template.id,
      ids: staleIds.slice(i, i + PRUNE_CHUNK),
    });
  }
  return removed;
}

export interface UpdateSeriesResult {
  template: RecurringTemplate;
  /** Occurrences brought back in line with the template's values. */
  updated: number;
  /** Occurrences the new schedule no longer produces. */
  removed: number;
  /** Occurrences the new schedule adds inside the materialization horizon. */
  created: number;
}

/**
 * Edits the template *and* the rows it has already produced.
 *
 * Writing only the template left every materialized occurrence showing the old
 * description, amount, category and account, with no way to bring them back in
 * line short of deleting the series. A change to the schedule itself --
 * frequency, start date, end date -- additionally prunes the occurrences the
 * new schedule does not produce and materializes the ones it now does, so
 * moving a series' start a month earlier actually creates that month's row.
 */
export async function updateSeries(
  pb: PocketBase,
  template: RecurringTemplate,
  patch: recurringRepo.RecurringPatch,
  ctx: { trackerId: Id; userId: Id },
): Promise<UpdateSeriesResult> {
  const next = await recurringRepo.update(pb, template.id, patch);

  const changes: transactionsRepo.TransactionPatch = {};
  if (patch.description !== undefined) changes.description = next.description;
  if (patch.amount !== undefined) changes.amount = next.amount;
  if (patch.category !== undefined) changes.category = next.category;
  if (patch.accountId !== undefined) changes.accountId = next.accountId;

  let updated = 0;
  if (Object.keys(changes).length) {
    updated = await transactionsRepo.updateWhere(
      pb,
      { trackerId: ctx.trackerId, recurringId: next.id },
      changes,
    );
  }

  const scheduleChanged =
    next.frequency !== template.frequency ||
    next.startDate !== template.startDate ||
    next.endDate !== template.endDate;

  if (!scheduleChanged) return { template: next, updated, removed: 0, created: 0 };

  const removed = await pruneOffScheduleOccurrences(pb, next, ctx.trackerId);
  const window = defaultWindow();
  const { created } = await materializeTemplates(
    pb,
    ctx.trackerId,
    ctx.userId,
    [next],
    window.start,
    window.end,
  );
  return { template: next, updated, removed, created };
}

/**
 * Removes a series, keeping the transactions it already produced by default.
 *
 * The `recurring` relation cascades, so deleting the template alone also
 * deleted every occurrence -- the opposite of what the confirmation promised,
 * and a silent loss of rows the user may already have reconciled. Detaching
 * first turns them into ordinary standalone transactions. Callers that really
 * do mean "and its transactions" have to say so.
 */
export async function deleteTemplate(
  pb: PocketBase,
  templateId: Id,
  trackerId: Id,
  opts: { deleteOccurrences?: boolean } = {},
): Promise<{ detached: number }> {
  let detached = 0;
  if (!opts.deleteOccurrences) {
    detached = await transactionsRepo.updateWhere(
      pb,
      { trackerId, recurringId: templateId },
      { recurringId: null },
    );
  }
  await recurringRepo.remove(pb, templateId);
  return { detached };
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
