/** Recurring templates. Occurrences live in `transactions` with a `recurring` link. */
import type PocketBase from "pocketbase";

import type { DateString, Frequency, Id, RecurringTemplate, TransactionType } from "@/shared/types";

import { isNotFound } from "../db/errors";
import { and, f, or } from "../db/filter";
import { findInTracker } from "../db/scoped";

interface RecurringRecord {
  id: string;
  tracker: string;
  user: string;
  account: string;
  type: TransactionType;
  description: string;
  amount: number;
  category: string;
  frequency: Frequency;
  start_date: string;
  end_date: string;
  excluded_dates: unknown;
}

const money = (n: number): number => Math.round(n * 100) / 100;

function toTemplate(r: RecurringRecord): RecurringTemplate {
  return {
    id: r.id,
    type: r.type,
    description: r.description,
    amount: money(r.amount),
    category: r.category,
    frequency: r.frequency,
    startDate: r.start_date,
    endDate: r.end_date || null,
    excludedDates: Array.isArray(r.excluded_dates) ? (r.excluded_dates as string[]) : [],
    accountId: r.account || null,
  };
}

export interface RecurringInsert {
  trackerId: Id;
  userId: Id;
  type: TransactionType;
  description: string;
  amount: number;
  category: string;
  frequency: Frequency;
  startDate: DateString;
  endDate?: DateString | null;
  accountId?: Id | null;
  excludedDates?: DateString[];
}

export type RecurringPatch = Partial<Omit<RecurringInsert, "trackerId" | "userId" | "type">>;

function toRecord(
  data: RecurringInsert | RecurringPatch,
  isCreate = false,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (isCreate) out.excluded_dates = data.excludedDates ?? [];
  if ("trackerId" in data && data.trackerId) out.tracker = data.trackerId;
  if ("userId" in data && data.userId) out.user = data.userId;
  if ("type" in data && data.type) out.type = data.type;
  if (data.description !== undefined) out.description = data.description.trim();
  if (data.amount !== undefined) out.amount = money(data.amount);
  if (data.category !== undefined) out.category = data.category;
  if (data.frequency !== undefined) out.frequency = data.frequency;
  if (data.startDate !== undefined) out.start_date = data.startDate;
  if (data.endDate !== undefined) out.end_date = data.endDate ?? "";
  if (data.accountId !== undefined) out.account = data.accountId ?? "";
  if (data.excludedDates !== undefined) out.excluded_dates = data.excludedDates;
  return out;
}

export async function listForTracker(
  pb: PocketBase,
  trackerId: Id,
  type?: TransactionType,
): Promise<RecurringTemplate[]> {
  const rows = await pb.collection("recurring_templates").getFullList<RecurringRecord>({
    filter: and(
      f("tracker = {:tracker}", { tracker: trackerId }),
      type ? f("type = {:type}", { type }) : null,
    ),
    sort: "-created",
  });
  return rows.map(toTemplate);
}

/**
 * Templates that could produce an occurrence inside the window: they start on
 * or before the end of it, and have not already ended before the start.
 * An empty `end_date` means open-ended.
 */
export async function listActiveInRange(
  pb: PocketBase,
  trackerId: Id,
  startDate: DateString,
  endDate: DateString,
): Promise<RecurringTemplate[]> {
  const rows = await pb.collection("recurring_templates").getFullList<RecurringRecord>({
    filter: and(
      f("tracker = {:tracker}", { tracker: trackerId }),
      f("start_date <= {:end}", { end: endDate }),
      or('end_date = ""', f("end_date >= {:start}", { start: startDate })),
    ),
  });
  return rows.map(toTemplate);
}

export async function getById(pb: PocketBase, id: Id): Promise<RecurringTemplate | null> {
  try {
    return toTemplate(await pb.collection("recurring_templates").getOne<RecurringRecord>(id));
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getInTracker(
  pb: PocketBase,
  trackerId: Id,
  id: Id,
): Promise<RecurringTemplate | null> {
  const rec = await findInTracker<RecurringRecord>(pb, "recurring_templates", trackerId, id);
  return rec ? toTemplate(rec) : null;
}

export async function create(pb: PocketBase, data: RecurringInsert): Promise<RecurringTemplate> {
  const rec = await pb
    .collection("recurring_templates")
    .create<RecurringRecord>(toRecord(data, true));
  return toTemplate(rec);
}

export async function update(
  pb: PocketBase,
  id: Id,
  patch: RecurringPatch,
): Promise<RecurringTemplate> {
  const rec = await pb
    .collection("recurring_templates")
    .update<RecurringRecord>(id, toRecord(patch));
  return toTemplate(rec);
}

/** Deleting a template cascades to the occurrences it generated. */
export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection("recurring_templates").delete(id);
}

/** Marks one date as skipped, so materialization stops recreating it. */
export async function excludeDate(
  pb: PocketBase,
  id: Id,
  date: DateString,
): Promise<RecurringTemplate> {
  const current = await getById(pb, id);
  if (!current) throw new Error(`recurring template ${id} not found`);
  const excluded = current.excludedDates.includes(date)
    ? current.excludedDates
    : [...current.excludedDates, date];
  return update(pb, id, { excludedDates: excluded });
}
