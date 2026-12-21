/**
 * Recurring series: materialization, upcoming payments, conversion, and the
 * single/future/all edit and delete modes.
 *
 * The model, in one paragraph: a series generates a row for an occurrence once
 * its due date has come (never ahead of it), unless a row of the series
 * already accounts for that occurrence within the series' date tolerance -- a
 * bank booking two days late, rent paid on the 30th for the 1st. Future
 * occurrences are computed on the fly ("upcoming") and never stored or
 * counted. A booking that arrives for a generated row merges into it (see
 * `@/server/services/matching`), so each payment is one row.
 *
 * Rows a series did not generate -- bank bookings, imports, anything entered
 * by hand, and every row from before the `generated` flag existed that lies in
 * the past -- are never deleted by an edit of the series.
 *
 * The date arithmetic lives in `@/lib/recurring` so it stays pure.
 */
import type PocketBase from "pocketbase";

import { daysBetween, shiftDays } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { keySimilarity, merchantKey } from "@/lib/merchantKey";
import { minDate } from "@/lib/recurring/dates";
import { assign, type Booking, type Expectation, matchScore } from "@/lib/recurring/match";
import { seriesAmountBand } from "@/lib/recurring/match";
import { placeholderFor, planMerge, withAliases } from "@/lib/recurring/merge";
import {
  computeOccurrences,
  type Schedule,
  toleranceDays,
  uncoveredOccurrences,
} from "@/lib/recurring/schedule";
import type {
  DateString,
  Id,
  RecurringTemplate,
  Transaction,
  TransactionType,
  UpcomingPayment,
} from "@/shared/types";

import { isUniqueViolation } from "../db/errors";
import { badRequest, conflict } from "../http";
import * as recurringRepo from "../repositories/recurring";
import * as transactionsRepo from "../repositories/transactions";
import { todayIso } from "./banking/window";

/** How an edit or delete applies across a series. */
export type SeriesMode = "single" | "future" | "all";

/**
 * How far back a rangeless read materializes. A series started years ago would
 * otherwise create one row per day since, on a view the user did not scope.
 */
const HORIZON_BACK_MONTHS = 12;

/**
 * How far ahead the rangeless window reaches. Materialization itself stops at
 * today; the window's end still matters to callers that list rows, so legacy
 * rows generated ahead of time by older versions stay visible.
 */
const HORIZON_FORWARD_MONTHS = 3;

/** Rows this far outside a window still take part in coverage at its edges. */
const COVERAGE_PAD_DAYS = 30;

/**
 * The window used when the caller asks for no particular range. Both ends are
 * snapped to month boundaries so the window only moves once a month.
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

/** The schedule maths' view of a template. */
export function toSchedule(t: RecurringTemplate): Schedule {
  return {
    frequency: t.frequency,
    interval: t.interval,
    startDate: t.startDate,
    endDate: t.endDate,
    excludedDates: t.excludedDates,
    anchorDay: t.anchorDay,
    weekendRoll: t.weekendRoll,
  };
}

export const seriesTolerance = (t: RecurringTemplate): number =>
  toleranceDays(toSchedule(t), t.toleranceDays);

/**
 * What a series expects for one occurrence, in the matcher's terms. Known
 * descriptions include its recent bookings, so a series named "Miete" still
 * recognises the landlord's name the bank shows.
 */
export function seriesExpectation(
  t: RecurringTemplate,
  date: DateString,
  history: readonly { amount: number; description: string; synced: boolean }[],
): Expectation {
  const posted = history.filter((h) => h.synced);
  return {
    date,
    amount: t.amount,
    type: t.type,
    descriptions: [
      t.description,
      ...t.aliases,
      ...new Set(posted.slice(-3).map((h) => h.description)),
    ],
    toleranceDays: seriesTolerance(t),
    amountBand: seriesAmountBand(
      t.amount,
      posted.map((h) => h.amount),
      t.amountTolerance,
    ),
  };
}

export interface MaterializeResult {
  /** Rows generated for occurrences nothing accounted for. */
  created: number;
  /** Existing loose rows recognised as an occurrence and attached instead. */
  linked: number;
}

/**
 * Brings the series active in a range up to date, up to today.
 *
 * Called on read. A caller with no range gets `defaultWindow()`.
 */
export async function materialize(
  pb: PocketBase,
  trackerId: Id,
  userId: Id,
  from?: DateString,
  to?: DateString,
): Promise<MaterializeResult> {
  const fallback = defaultWindow();
  const startDate = from ?? fallback.start;
  const endDate = minDate(to ?? fallback.end, todayIso());
  if (endDate < startDate) return { created: 0, linked: 0 };

  const templates = await recurringRepo.listActiveInRange(pb, trackerId, startDate, endDate);
  return materializeTemplates(pb, trackerId, userId, templates, startDate, endDate);
}

/**
 * The write half of `materialize`, for callers that already know which
 * templates to expand.
 *
 * For each due occurrence in the range, in this order:
 *
 * 1. a row of the series within the tolerance accounts for it: nothing to do;
 * 2. a loose row (no series) looks like it -- same direction, inside the
 *    window and amount band, and a recognisable payee: it is attached;
 * 3. otherwise a row is generated, flagged `generated`.
 *
 * Idempotent: the (recurring, transaction_date) unique index makes concurrent
 * requests converge, and step 1 sees whatever an earlier run created.
 */
export async function materializeTemplates(
  pb: PocketBase,
  trackerId: Id,
  userId: Id,
  templates: readonly RecurringTemplate[],
  startDate: DateString,
  endDate: DateString,
): Promise<MaterializeResult> {
  const end = minDate(endDate, todayIso());
  if (!templates.length || end < startDate) return { created: 0, linked: 0 };

  const rows = await transactionsRepo.listSeriesRows(
    pb,
    templates.map((t) => t.id),
    shiftDays(startDate, -COVERAGE_PAD_DAYS),
    shiftDays(end, COVERAGE_PAD_DAYS),
  );

  const due: Array<{ template: RecurringTemplate; date: DateString }> = [];
  for (const template of templates) {
    const tolerance = seriesTolerance(template);
    const own = rows.filter((r) => r.recurringId === template.id);
    // Occurrences just before the range take part too, so a row that belongs
    // to one of them is not mistaken for this range's payment.
    const occurrences = computeOccurrences(
      toSchedule(template),
      shiftDays(startDate, -2 * tolerance),
      end,
    );
    const open = uncoveredOccurrences(
      occurrences,
      own.map((r) => r.date),
      tolerance,
    );
    for (const date of open) {
      if (date < startDate) continue;
      if (template.generateFrom && date < template.generateFrom) continue;
      due.push({ template, date });
    }
  }
  if (!due.length) return { created: 0, linked: 0 };

  const linkedIdx = await linkLooseRows(pb, trackerId, due, rows);

  const toCreate: transactionsRepo.TransactionInsert[] = due
    .filter((_, i) => !linkedIdx.has(i))
    .map(({ template, date }) => ({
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
      generated: true,
    }));

  const { created } = toCreate.length
    ? await transactionsRepo.createMany(pb, toCreate)
    : { created: 0 };
  return { created, linked: linkedIdx.size };
}

/** Busy trackers exceed the default listing cap over a year. */
const LOOSE_ROW_LIMIT = 20_000;

/** A loose row only joins a series when its payee is at least this alike. */
const LINK_MIN_PAYEE = 0.5;

/**
 * Attaches loose rows (no series) that are evidently an occurrence the series
 * would otherwise generate: a booking that arrived before its due date, or a
 * statement row imported without the series. Returns the indexes of `due`
 * now accounted for.
 */
async function linkLooseRows(
  pb: PocketBase,
  trackerId: Id,
  due: ReadonlyArray<{ template: RecurringTemplate; date: DateString }>,
  seriesRows: readonly transactionsRepo.SeriesRow[],
): Promise<Set<number>> {
  const dates = due.map((d) => d.date).sort();
  const loose = (
    await transactionsRepo.listAll(
      pb,
      {
        trackerId,
        startDate: shiftDays(dates[0]!, -7),
        endDate: shiftDays(dates[dates.length - 1]!, 7),
      },
      // A series first expanded over a whole year reads a year of rows once.
      { expand: false, limit: LOOSE_ROW_LIMIT },
    )
  ).filter((t) => !t.recurringId);
  if (!loose.length) return new Set();

  const expectations = due.map(({ template, date }) =>
    seriesExpectation(
      template,
      date,
      seriesRows.filter((r) => r.recurringId === template.id),
    ),
  );
  const pairs = assign<Booking & { row: Transaction }, Expectation>(
    loose.map((row) => ({ ...row, row })),
    expectations,
    {
      score: (b, e) => {
        const payee = Math.max(
          ...e.descriptions.map((d) => keySimilarity(merchantKey(b.description), merchantKey(d))),
        );
        return payee >= LINK_MIN_PAYEE ? matchScore(b, e) : null;
      },
    },
  );

  const linked = new Set<number>();
  for (const p of pairs) {
    const row = loose[p.booking]!;
    const { template } = due[p.expectation]!;
    try {
      await transactionsRepo.update(pb, row.id, {
        recurringId: template.id,
        // The user's own choice stays; an automatic guess yields to the series.
        ...(row.categorySource === "manual" ? {} : { category: template.category }),
      });
    } catch (err) {
      // Another row of the series already sits on that date: it is covered
      // either way, so generating one would only duplicate it.
      if (!isUniqueViolation(err)) throw err;
    }
    linked.add(p.expectation);
  }
  return linked;
}

/**
 * The series' occurrences in the next `days` days that nothing has paid yet.
 *
 * Read-only. A payment that already arrived early (rent on the 30th for the
 * 1st) accounts for its occurrence, so it is not listed again.
 */
export async function upcoming(
  pb: PocketBase,
  trackerId: Id,
  days: number,
  today = todayIso(),
): Promise<UpcomingPayment[]> {
  const end = shiftDays(today, days);
  const templates = await recurringRepo.listActiveInRange(pb, trackerId, today, end);
  if (!templates.length) return [];

  const rows = await transactionsRepo.listSeriesRows(
    pb,
    templates.map((t) => t.id),
    shiftDays(today, -COVERAGE_PAD_DAYS),
    today,
  );

  const out: UpcomingPayment[] = [];
  for (const t of templates) {
    const tolerance = seriesTolerance(t);
    const own = rows.filter((r) => r.recurringId === t.id);
    const occurrences = computeOccurrences(toSchedule(t), shiftDays(today, -2 * tolerance), end);
    const open = uncoveredOccurrences(
      occurrences,
      own.map((r) => r.date),
      tolerance,
    ).filter((d) => d > today);
    const merchant = [...own].reverse().find((r) => r.merchant)?.merchant ?? null;
    for (const date of open) {
      out.push({
        seriesId: t.id,
        date,
        daysUntil: daysBetween(today, date),
        type: t.type,
        description: t.description,
        amount: t.amount,
        category: t.category,
        accountId: t.accountId,
        merchant,
        frequency: t.frequency,
        interval: t.interval,
      });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));
}

/** The day before `date`, used when splitting a series. */
const previousDay = (date: DateString): DateString => shiftDays(date, -1);

export interface EditSeriesInput {
  description?: string;
  amount?: number;
  category?: string;
  accountId?: Id | null;
}

/** Rows ids are written in chunks small enough for one filter string. */
const ID_CHUNK = 100;

async function updateIds(
  pb: PocketBase,
  trackerId: Id,
  ids: readonly Id[],
  patch: transactionsRepo.TransactionPatch,
): Promise<number> {
  let n = 0;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    n += await transactionsRepo.updateWhere(
      pb,
      { trackerId, ids: ids.slice(i, i + ID_CHUNK) },
      patch,
    );
  }
  return n;
}

async function removeIds(pb: PocketBase, trackerId: Id, ids: readonly Id[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    n += await transactionsRepo.removeWhere(pb, { trackerId, ids: ids.slice(i, i + ID_CHUNK) });
  }
  return n;
}

/** A row whose figures came from a bank or a statement and must stay as booked. */
const isPosted = (t: Transaction): boolean => Boolean(t.synced) || t.reconciled;

/**
 * Applies a series edit to its rows. The category is the user's
 * classification and applies to every row; description, amount and account
 * are the bank's facts on a posted row and only change on the rest.
 */
async function propagate(
  pb: PocketBase,
  trackerId: Id,
  seriesId: Id,
  changes: EditSeriesInput,
  fromDate?: DateString,
): Promise<number> {
  const rows = await transactionsRepo.listAll(
    pb,
    { trackerId, recurringId: seriesId, startDate: fromDate },
    { expand: false },
  );
  const { category, ...facts } = changes;
  const hasFacts = Object.values(facts).some((v) => v !== undefined);
  let updated = 0;
  if (category !== undefined) {
    updated = await updateIds(
      pb,
      trackerId,
      rows.map((r) => r.id),
      { category },
    );
  }
  if (hasFacts) {
    const open = rows.filter((r) => !isPosted(r)).map((r) => r.id);
    updated = Math.max(updated, await updateIds(pb, trackerId, open, facts));
  }
  return updated;
}

function definedChanges(changes: EditSeriesInput): EditSeriesInput {
  return Object.fromEntries(
    Object.entries(changes).filter(([, v]) => v !== undefined),
  ) as EditSeriesInput;
}

/**
 * Applies an edit to one occurrence, to it and everything after it, or to the
 * whole series.
 *
 * `future` splits the series: the original template is closed off the day
 * before, and a new one carries the changed values from this date on. If the
 * second step fails the new template is removed rather than left orphaned.
 */
export async function editSeries(
  pb: PocketBase,
  transactionId: Id,
  template: RecurringTemplate,
  occurrenceDate: DateString,
  mode: SeriesMode,
  input: EditSeriesInput,
  ctx: { trackerId: Id; userId: Id },
): Promise<void> {
  const changes = definedChanges(input);
  if (mode === "single") {
    // Detach this occurrence so the template no longer governs it.
    await transactionsRepo.update(pb, transactionId, { ...changes, recurringId: null });
    await recurringRepo.excludeDate(pb, template.id, occurrenceDate);
    return;
  }

  if (mode === "all") {
    await recurringRepo.update(pb, template.id, changes);
    await propagate(pb, ctx.trackerId, template.id, changes);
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
    interval: template.interval,
    anchorDay: template.anchorDay,
    weekendRoll: template.weekendRoll,
    toleranceDays: template.toleranceDays,
    amountTolerance: template.amountTolerance,
    generateFrom:
      template.generateFrom && template.generateFrom > occurrenceDate
        ? template.generateFrom
        : null,
    startDate: occurrenceDate,
    endDate: template.endDate,
    accountId: changes.accountId !== undefined ? changes.accountId : template.accountId,
    excludedDates: template.excludedDates.filter((d) => d >= occurrenceDate),
  });

  try {
    await recurringRepo.update(pb, template.id, { endDate: previousDay(occurrenceDate) });
    await transactionsRepo.updateWhere(
      pb,
      { trackerId: ctx.trackerId, recurringId: template.id, startDate: occurrenceDate },
      { recurringId: newTemplate.id },
    );
    await propagate(pb, ctx.trackerId, newTemplate.id, changes);
  } catch (err) {
    // Roll back the half-made split rather than leaving two templates covering
    // the same dates.
    await recurringRepo.remove(pb, newTemplate.id).catch(() => {});
    throw err;
  }
}

/**
 * Which of the dates a series has produced its schedule no longer produces --
 * because the start moved later, the end moved earlier, or the frequency
 * changed and they no longer land on the grid. Judged over the range the rows
 * span, not the materialization horizon.
 */
export function offScheduleDates(s: Schedule, existing: readonly DateString[]): DateString[] {
  if (!existing.length) return [];
  const last = existing.reduce((max, d) => (d > max ? d : max), s.startDate);
  const valid = new Set(computeOccurrences(s, s.startDate, last));
  return existing.filter((d) => !valid.has(d));
}

/**
 * A row an edit of the schedule may delete: one the series generated and no
 * booking ever confirmed, or a legacy projection still in the future. Bank
 * rows, imported rows and anything else are never deleted.
 */
export function isRegenerable(t: Transaction, today: DateString): boolean {
  if (t.synced || t.reconciled) return false;
  return Boolean(t.generated) || t.date > today;
}

/** Deletes the regenerable rows the new schedule no longer produces. */
async function pruneProjections(
  pb: PocketBase,
  template: RecurringTemplate,
  trackerId: Id,
): Promise<number> {
  const today = todayIso();
  const rows = (
    await transactionsRepo.listAll(pb, { trackerId, recurringId: template.id }, { expand: false })
  ).filter((t) => isRegenerable(t, today));
  if (!rows.length) return 0;

  const stale = new Set(
    offScheduleDates(
      toSchedule(template),
      rows.map((t) => t.date),
    ),
  );
  return removeIds(
    pb,
    trackerId,
    rows.filter((t) => stale.has(t.date)).map((t) => t.id),
  );
}

export interface UpdateSeriesResult {
  template: RecurringTemplate;
  /** Rows brought back in line with the template's values. */
  updated: number;
  /** Generated rows the new schedule no longer produces. */
  removed: number;
  /** Rows the new schedule adds inside the materialization horizon. */
  created: number;
}

/**
 * Edits the template and the rows it has already produced. A change to the
 * schedule itself also regenerates its projections: generated rows off the new
 * grid go, missing occurrences are filled in, everything else stays.
 */
export async function updateSeries(
  pb: PocketBase,
  template: RecurringTemplate,
  patch: recurringRepo.RecurringPatch,
  ctx: { trackerId: Id; userId: Id },
): Promise<UpdateSeriesResult> {
  const next = await recurringRepo.update(pb, template.id, patch);

  const updated = await propagate(
    pb,
    ctx.trackerId,
    next.id,
    definedChanges({
      description: patch.description !== undefined ? next.description : undefined,
      amount: patch.amount !== undefined ? next.amount : undefined,
      category: patch.category !== undefined ? next.category : undefined,
      accountId: patch.accountId !== undefined ? next.accountId : undefined,
    }),
  );

  const scheduleChanged =
    next.frequency !== template.frequency ||
    next.interval !== template.interval ||
    next.anchorDay !== template.anchorDay ||
    next.weekendRoll !== template.weekendRoll ||
    next.startDate !== template.startDate ||
    next.endDate !== template.endDate;

  if (!scheduleChanged) return { template: next, updated, removed: 0, created: 0 };

  const removed = await pruneProjections(pb, next, ctx.trackerId);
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

/** Detaches the series' bank-synced rows, so a delete never takes them along. */
async function detachSynced(
  pb: PocketBase,
  trackerId: Id,
  seriesId: Id,
  fromDate?: DateString,
): Promise<Transaction[]> {
  const rows = await transactionsRepo.listAll(
    pb,
    { trackerId, recurringId: seriesId, startDate: fromDate },
    { expand: false },
  );
  const synced = rows.filter((r) => r.synced).map((r) => r.id);
  await updateIds(pb, trackerId, synced, { recurringId: null });
  return rows.filter((r) => !r.synced);
}

/**
 * Removes a series, keeping the transactions it already produced by default.
 * With `deleteOccurrences` its rows go too, except bank-synced ones, which are
 * detached: deleting them would only bring them back on the next sync.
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
  } else {
    await detachSynced(pb, trackerId, templateId);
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
    await detachSynced(pb, trackerId, template.id);
    // Cascade removes the remaining occurrences.
    await recurringRepo.remove(pb, template.id);
    return;
  }

  const rest = await detachSynced(pb, trackerId, template.id, occurrenceDate);
  await removeIds(
    pb,
    trackerId,
    rest.map((r) => r.id),
  );
  const newEnd = previousDay(occurrenceDate);
  if (newEnd < template.startDate) {
    await recurringRepo.remove(pb, template.id);
  } else {
    await recurringRepo.update(pb, template.id, { endDate: newEnd });
  }
}

export interface ConvertInput {
  trackerId: Id;
  userId: Id;
  type: TransactionType;
  description: string;
  amount: number;
  category: string;
  frequency: RecurringTemplate["frequency"];
  interval?: number;
  anchorDay?: number | null;
  weekendRoll?: RecurringTemplate["weekendRoll"];
  toleranceDays?: number | null;
  amountTolerance?: number | null;
  /** Defaults to the earliest attached row. */
  startDate?: DateString;
  endDate?: DateString | null;
  accountId?: Id | null;
}

/**
 * Creates a series from rows that already happened and attaches them.
 *
 * The attached rows are the series' history: nothing is generated before the
 * day after the latest of them (`generateFrom`), and coverage tolerance keeps
 * a payment on the 16th from leaving the 14th "unpaid". Converting a Netflix
 * history therefore never creates a phantom row next to a real one.
 *
 * `rows` must already be checked to belong to the tracker. Rows in another
 * series are left alone; of two rows on one date only the first is attached
 * (one row per series per date).
 */
export async function convertToRecurring(
  pb: PocketBase,
  input: ConvertInput,
  rows: readonly Transaction[],
): Promise<{ template: RecurringTemplate; attached: number }> {
  const free = [...rows]
    .filter((r) => !r.recurringId)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter((r, i, all) => i === 0 || all[i - 1]!.date !== r.date);

  const earliest = free[0]?.date;
  const latest = free[free.length - 1]?.date;
  const startDate = input.startDate ?? earliest ?? todayIso();

  const template = await recurringRepo.create(pb, {
    ...input,
    startDate,
    excludedDates: [],
    generateFrom: latest && latest >= startDate ? shiftDays(latest, 1) : null,
  });

  let attached = 0;
  for (const row of free) {
    try {
      await transactionsRepo.update(pb, row.id, { recurringId: template.id });
      attached++;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  return { template, attached };
}

/** Amounts within this fraction (or 2 EUR) count as the same recurring charge. */
const SIMILAR_AMOUNT_TOLERANCE = 0.15;

/**
 * Earlier rows that look like the same recurring charge as `source`: same
 * direction, same payee by merchant key, a similar amount, in no series yet.
 * Used by the conversion dialog and the MCP conversion tool.
 */
export async function findSimilar(
  pb: PocketBase,
  trackerId: Id,
  source: Transaction,
): Promise<Transaction[]> {
  const key = merchantKey(source.description);
  // The leading payee word narrows the read; the key comparison decides.
  const search = key ? key.split(" ")[0] : source.description;
  const candidates = await transactionsRepo.listAll(
    pb,
    { trackerId, type: source.type, search },
    { expand: false },
  );
  const band = Math.max(2, source.amount * SIMILAR_AMOUNT_TOLERANCE);
  return candidates.filter(
    (t) =>
      t.id !== source.id &&
      !t.recurringId &&
      Math.abs(t.amount - source.amount) <= band &&
      (key
        ? keySimilarity(merchantKey(t.description), key) >= 0.8
        : t.description === source.description),
  );
}

/** The scheduled date a booking on `date` pays: the nearest within the tolerance. */
function nearestOccurrence(t: RecurringTemplate, date: DateString): DateString | null {
  const tolerance = seriesTolerance(t);
  const dates = computeOccurrences(
    toSchedule(t),
    shiftDays(date, -tolerance),
    shiftDays(date, tolerance),
  );
  return (
    dates.sort((a, b) => Math.abs(daysBetween(a, date)) - Math.abs(daysBetween(b, date)))[0] ?? null
  );
}

export interface AssignResult {
  /** Generated placeholders the booking replaced, so it is not counted twice. */
  replaced: number;
}

/**
 * Adds a booking the matcher missed to a series. The placeholder the series
 * generated for that payment goes, the booking takes the series' category
 * unless the user chose one, and its payee name is remembered so the next
 * booking under that name matches on its own.
 *
 * A booking taken from another series leaves that one's occurrence excluded,
 * so it is not generated again there.
 */
export async function assignToSeries(
  pb: PocketBase,
  trackerId: Id,
  row: Transaction,
  template: RecurringTemplate,
): Promise<AssignResult> {
  if (row.recurringId === template.id) return { replaced: 0 };
  if (row.type !== template.type) {
    throw badRequest(
      row.type === "income"
        ? "Income cannot join a series of expenses"
        : "An expense cannot join a series of income",
    );
  }

  const tolerance = seriesTolerance(template);
  const rows = await transactionsRepo.listAll(
    pb,
    {
      trackerId,
      recurringId: template.id,
      startDate: shiftDays(row.date, -tolerance),
      endDate: shiftDays(row.date, tolerance),
    },
    { expand: false },
  );
  const placeholder = placeholderFor(rows, row.date, tolerance);
  if (rows.some((r) => r.date === row.date && r.id !== placeholder?.id)) {
    throw conflict(
      t("{name} already has a booking on {date}", {
        name: template.description,
        date: formatDate(row.date),
      }),
    );
  }
  if (placeholder) await transactionsRepo.remove(pb, placeholder.id);

  await transactionsRepo.update(pb, row.id, {
    recurringId: template.id,
    ...(row.categorySource === "manual" ? {} : { category: template.category }),
  });

  const previous = row.recurringId
    ? await recurringRepo.getInTracker(pb, trackerId, row.recurringId)
    : null;
  if (previous) {
    const occurrence = nearestOccurrence(previous, row.date);
    if (occurrence) await recurringRepo.excludeDate(pb, previous.id, occurrence);
  }

  const aliases = withAliases(template.description, template.aliases, [row.description]);
  if (aliases.length !== template.aliases.length) {
    await recurringRepo.update(pb, template.id, { aliases });
  }
  return { replaced: placeholder ? 1 : 0 };
}

export interface MergeResult {
  template: RecurringTemplate;
  /** Rows of the merged series now in the surviving one. */
  moved: number;
  /** Placeholders dropped because a row of the other series already paid them. */
  removed: number;
  /** Real bookings whose date the survivor already held; kept as single bookings. */
  detached: number;
}

/**
 * Merges `source` into `keep`: two series that are the same payment under
 * different names, or one that a price change or new bank text split in two.
 *
 * Every real booking survives. A generated placeholder that stands for a
 * payment the other series booked is removed, so nothing counts twice. The
 * survivor stretches over both date ranges without generating anything for
 * the past, learns the merged series' names, and the merged series is
 * deleted only once none of its rows is left on it.
 */
export async function mergeSeries(
  pb: PocketBase,
  trackerId: Id,
  keep: RecurringTemplate,
  source: RecurringTemplate,
): Promise<MergeResult> {
  if (keep.id === source.id) throw badRequest("Pick two different series");
  if (keep.type !== source.type) throw badRequest("Only series of the same direction merge");

  const [keepRows, sourceRows] = await Promise.all(
    [keep.id, source.id].map((recurringId) =>
      transactionsRepo.listAll(pb, { trackerId, recurringId }, { expand: false }),
    ),
  );
  const plan = planMerge(keepRows!, sourceRows!, seriesTolerance(keep));
  const byId = new Map(sourceRows!.map((r) => [r.id, r]));

  await removeIds(pb, trackerId, plan.remove);
  await updateIds(pb, trackerId, plan.detach, { recurringId: null });
  // Rows that carried the merged series' category take the survivor's; a
  // category the user set on one booking stays.
  const recategorize = plan.move.filter((id) => byId.get(id)!.category === source.category);
  const keepCategory = plan.move.filter((id) => byId.get(id)!.category !== source.category);
  await updateIds(pb, trackerId, recategorize, {
    recurringId: keep.id,
    category: keep.category,
  });
  await updateIds(pb, trackerId, keepCategory, { recurringId: keep.id });

  // Deleting a series cascades to its rows: never while one is still on it.
  const left = await transactionsRepo.count(pb, { trackerId, recurringId: source.id });
  if (left > 0) throw conflict("Some bookings could not be moved; nothing was deleted");

  const patch: recurringRepo.RecurringPatch = {
    aliases: withAliases(keep.description, keep.aliases, [source.description, ...source.aliases]),
  };
  if (source.startDate < keep.startDate) {
    patch.startDate = source.startDate;
    // The merged series' rows are that history; nothing new for it.
    patch.generateFrom = keep.generateFrom ?? keep.startDate;
  }
  if (keep.endDate && (!source.endDate || source.endDate > keep.endDate)) {
    patch.endDate = source.endDate;
  }
  const template = await recurringRepo.update(pb, keep.id, patch);
  await recurringRepo.remove(pb, source.id);

  return {
    template,
    moved: plan.move.length,
    removed: plan.remove.length,
    detached: plan.detach.length,
  };
}
