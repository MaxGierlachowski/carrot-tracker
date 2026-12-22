/**
 * Budgets and their planned items (the gift list). Shared by every member of
 * the tracker, like trips.
 */
import type PocketBase from "pocketbase";

import { t } from "@/lib/i18n";
import { isHiddenFrom, surpriseLabel } from "@/lib/surprise";
import type { Budget, BudgetItem, BudgetPeriod, DateString, Id } from "@/shared/types";

import { f } from "../db/filter";
import { findInTracker } from "../db/scoped";
import { viewerOf } from "../db/surprise";

interface BudgetRecord {
  id: string;
  user: string;
  tracker: string;
  title: string;
  emoji: string;
  amount: number;
  period: BudgetPeriod;
  start_date: string;
  end_date: string;
  categories: string[] | null;
  transactions: string[];
  excluded: string[];
  ask_on_match: boolean;
  notify_each: boolean;
  warn_at: number;
  items_enabled: boolean;
  amounts: Record<string, number> | null;
}

interface BudgetItemRecord {
  id: string;
  budget: string;
  tracker: string;
  title: string;
  note: string;
  planned_amount: number;
  done: boolean;
  transactions: string[];
  owner: string;
  surprise_until: string;
}

const BUDGETS = "budgets";
const ITEMS = "budget_items";

const toBudget = (r: BudgetRecord): Budget => ({
  id: r.id,
  title: r.title,
  emoji: r.emoji || null,
  amount: r.amount,
  period: r.period,
  startDate: r.start_date || null,
  endDate: r.end_date || null,
  categories: Array.isArray(r.categories) ? r.categories : [],
  transactionIds: r.transactions ?? [],
  excludedIds: r.excluded ?? [],
  askOnMatch: r.ask_on_match,
  notifyEach: r.notify_each,
  warnAt: r.warn_at ?? 0,
  itemsEnabled: Boolean(r.items_enabled),
  amounts: r.amounts && typeof r.amounts === "object" ? r.amounts : {},
});

function toItem(r: BudgetItemRecord, viewer: string | null): BudgetItem {
  const surpriseUntil = r.surprise_until?.slice(0, 10) || null;
  const isHidden = isHiddenFrom(surpriseUntil, r.owner, viewer);
  return {
    id: r.id,
    budgetId: r.budget,
    title: isHidden ? t(surpriseLabel) : r.title,
    note: isHidden ? null : r.note || null,
    plannedAmount: r.planned_amount ?? 0,
    done: r.done,
    transactionIds: r.transactions ?? [],
    surpriseUntil,
    isHidden,
    isMine: Boolean(viewer) && r.owner === viewer,
  };
}

export interface BudgetInput {
  title: string;
  emoji?: string | null;
  amount: number;
  period: BudgetPeriod;
  startDate?: DateString | null;
  endDate?: DateString | null;
  categories?: string[];
  askOnMatch?: boolean;
  notifyEach?: boolean;
  warnAt?: number;
  itemsEnabled?: boolean;
}

function toRecord(data: Partial<BudgetInput>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.title !== undefined) out.title = data.title.trim();
  if (data.emoji !== undefined) out.emoji = data.emoji ?? "";
  if (data.amount !== undefined) out.amount = data.amount;
  if (data.period !== undefined) out.period = data.period;
  if (data.startDate !== undefined) out.start_date = data.startDate ?? "";
  if (data.endDate !== undefined) out.end_date = data.endDate ?? "";
  if (data.categories !== undefined) out.categories = data.categories;
  if (data.askOnMatch !== undefined) out.ask_on_match = data.askOnMatch;
  if (data.notifyEach !== undefined) out.notify_each = data.notifyEach;
  if (data.warnAt !== undefined) out.warn_at = data.warnAt;
  if (data.itemsEnabled !== undefined) out.items_enabled = data.itemsEnabled;
  return out;
}

export async function listForTracker(pb: PocketBase, trackerId: Id): Promise<Budget[]> {
  const rows = await pb.collection(BUDGETS).getFullList<BudgetRecord>({
    filter: f("tracker = {:tracker}", { tracker: trackerId }),
    sort: "-created",
  });
  return rows.map(toBudget);
}

export async function getInTracker(pb: PocketBase, trackerId: Id, id: Id): Promise<Budget | null> {
  const rec = await findInTracker<BudgetRecord>(pb, BUDGETS, trackerId, id);
  return rec ? toBudget(rec) : null;
}

export async function create(
  pb: PocketBase,
  userId: Id,
  trackerId: Id,
  data: BudgetInput,
): Promise<Budget> {
  const rec = await pb
    .collection(BUDGETS)
    .create<BudgetRecord>({ user: userId, tracker: trackerId, ...toRecord(data) });
  return toBudget(rec);
}

export async function update(pb: PocketBase, id: Id, data: Partial<BudgetInput>): Promise<Budget> {
  return toBudget(await pb.collection(BUDGETS).update<BudgetRecord>(id, toRecord(data)));
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(BUDGETS).delete(id);
}

/** Counts `amount` of a booking instead of all of it; null counts all of it. */
export async function setAmount(
  pb: PocketBase,
  budget: Budget,
  transactionId: Id,
  amount: number | null,
): Promise<Budget> {
  const { [transactionId]: _old, ...rest } = budget.amounts;
  const amounts = amount === null ? rest : { ...rest, [transactionId]: amount };
  return toBudget(await pb.collection(BUDGETS).update<BudgetRecord>(budget.id, { amounts }));
}

/** Counts bookings in: links them and lifts any earlier exclusion. */
export async function include(pb: PocketBase, id: Id, transactionIds: Id[]): Promise<Budget> {
  const rec = await pb.collection(BUDGETS).update<BudgetRecord>(id, {
    "transactions+": transactionIds,
    "excluded-": transactionIds,
  });
  return toBudget(rec);
}

/** Takes bookings out: unlinks them and, so a category match stays out, excludes them. */
export async function exclude(pb: PocketBase, id: Id, transactionIds: Id[]): Promise<Budget> {
  const rec = await pb.collection(BUDGETS).update<BudgetRecord>(id, {
    "transactions-": transactionIds,
    "excluded+": transactionIds,
  });
  return toBudget(rec);
}

// ------------------------------------------------------------------ items

export async function listItems(
  pb: PocketBase,
  trackerId: Id,
  budgetId: Id,
): Promise<BudgetItem[]> {
  const rows = await pb.collection(ITEMS).getFullList<BudgetItemRecord>({
    filter: f("tracker = {:tracker} && budget = {:budget}", {
      tracker: trackerId,
      budget: budgetId,
    }),
    sort: "created",
  });
  const viewer = viewerOf(pb);
  return rows.map((r) => toItem(r, viewer));
}

export async function getItemInTracker(
  pb: PocketBase,
  trackerId: Id,
  id: Id,
): Promise<BudgetItem | null> {
  const rec = await findInTracker<BudgetItemRecord>(pb, ITEMS, trackerId, id);
  return rec ? toItem(rec, viewerOf(pb)) : null;
}

export interface BudgetItemInput {
  title?: string;
  note?: string | null;
  plannedAmount?: number;
  done?: boolean;
  transactionIds?: Id[];
  surpriseUntil?: DateString | null;
}

function toItemRecord(pb: PocketBase, data: BudgetItemInput): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.title !== undefined) out.title = data.title.trim();
  if (data.note !== undefined) out.note = data.note ?? "";
  if (data.plannedAmount !== undefined) out.planned_amount = data.plannedAmount;
  if (data.done !== undefined) out.done = data.done;
  if (data.transactionIds !== undefined) out.transactions = data.transactionIds;
  if (data.surpriseUntil !== undefined) {
    out.surprise_until = data.surpriseUntil ?? "";
    // Whoever plans the surprise is the one who keeps seeing it.
    if (data.surpriseUntil) out.owner = viewerOf(pb) ?? "";
  }
  return out;
}

export async function createItem(
  pb: PocketBase,
  trackerId: Id,
  budgetId: Id,
  data: BudgetItemInput,
): Promise<BudgetItem> {
  const rec = await pb
    .collection(ITEMS)
    .create<BudgetItemRecord>({ tracker: trackerId, budget: budgetId, ...toItemRecord(pb, data) });
  return toItem(rec, viewerOf(pb));
}

export async function updateItem(
  pb: PocketBase,
  id: Id,
  data: BudgetItemInput,
): Promise<BudgetItem> {
  const rec = await pb.collection(ITEMS).update<BudgetItemRecord>(id, toItemRecord(pb, data));
  return toItem(rec, viewerOf(pb));
}

export async function removeItem(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(ITEMS).delete(id);
}
