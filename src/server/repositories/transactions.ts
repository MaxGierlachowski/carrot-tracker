/**
 * Transactions repository.
 *
 * The reference implementation for this layer: routes never build a PocketBase
 * filter, never see a raw record, and never learn that `merchant` arrives under
 * `expand`. Every other repository follows the same shape.
 *
 * Expenses and incomes share one collection, discriminated by `type`, so there
 * is one code path rather than two near-identical ones.
 */
import type PocketBase from "pocketbase";

import { t } from "@/lib/i18n";
import { isHiddenFrom, surpriseLabel } from "@/lib/surprise";
import type {
  CategorySource,
  CategoryStatus,
  DateString,
  Id,
  Page,
  Transaction,
  TransactionType,
} from "@/shared/types";

import { isNotFound, isUniqueViolation } from "../db/errors";
import { and, chunkIds, contains, dateRange, f, inList, isEmpty, isSet } from "../db/filter";
import { findInTracker, idsInTracker as idsInTrackerOf } from "../db/scoped";
import { notHiddenFrom, viewerOf } from "../db/surprise";

const COLLECTION = "transactions";

/** Guard against an unbounded read: a tracker-wide query with no date filter
 *  should fail loudly rather than pull an unbounded result set into memory. */
const MAX_FULL_LIST = 5000;

/** Matches the schema's `remittance` field limit. */
export const REMITTANCE_MAX = 500;

/** Raw PocketBase record, as returned by the API. */
interface TransactionRecord {
  id: string;
  tracker: string;
  user: string;
  account: string;
  type: TransactionType;
  description: string;
  amount: number;
  category: string;
  category_source: CategorySource;
  /** Empty on rows older than the field; see `statusOf`. */
  category_status?: CategoryStatus | "";
  transaction_date: string;
  reconciled: boolean;
  recurring: string;
  merchant: string;
  external_id?: string;
  remittance?: string;
  generated?: boolean;
  surprise_until?: string;
  created: string;
  updated: string;
  expand?: {
    merchant?: { id: string; name: string; domain: string; logo_url: string };
    account?: { id: string; name: string };
  };
}

export interface TransactionInsert {
  trackerId: Id;
  userId: Id;
  type: TransactionType;
  description: string;
  amount: number;
  category: string;
  date: DateString;
  categorySource?: CategorySource;
  /** Derived from `categorySource` when omitted: manual -> confirmed. */
  categoryStatus?: CategoryStatus;
  accountId?: Id | null;
  recurringId?: Id | null;
  merchantId?: Id | null;
  reconciled?: boolean;
  /** The bank's id for a row synced through open banking. */
  externalId?: string | null;
  /** The bank's free-text remittance information, for a synced row. */
  remittance?: string | null;
  /** Created by recurring materialization, not yet confirmed by a booking. */
  generated?: boolean;
  /** Until this day only the booker sees what was bought. */
  surpriseUntil?: DateString | null;
}

export type TransactionPatch = Partial<Omit<TransactionInsert, "trackerId" | "userId">>;

export interface TransactionFilter {
  trackerId: Id;
  type?: TransactionType;
  startDate?: DateString;
  endDate?: DateString;
  category?: string;
  search?: string;
  /** `null` matches rows with no account. */
  accountId?: Id | null;
  ids?: Id[];
  recurringId?: Id;
  /** `null` matches rows with no merchant, used by the backfill job. */
  merchantId?: Id | null;
  userId?: Id;
  /** `true`: only rows that came from bank sync; `false`: only rows that did not. */
  synced?: boolean;
}

export interface ListOptions {
  page?: number;
  perPage?: number;
  /** PocketBase sort expression, e.g. `-transaction_date,-created`. */
  sort?: string;
  expand?: boolean;
}

/** Money is a float64 in SQLite; round at the boundary so 2-decimal values
 *  stay exact rather than drifting through repeated arithmetic. */
const money = (n: number): number => Math.round(n * 100) / 100;

const SORT_FIELDS = {
  date: "transaction_date",
  amount: "amount",
  description: "description",
  category: "category",
  created: "created",
} as const;

export function sortExpression(
  by: keyof typeof SORT_FIELDS,
  order: "asc" | "desc" = "desc",
): string {
  const field = SORT_FIELDS[by] ?? SORT_FIELDS.date;
  const sign = order === "asc" ? "" : "-";
  // `created` breaks ties so pagination is stable across identical dates.
  return field === "created" ? `${sign}created` : `${sign}${field},-created`;
}

/** A user-made category is confirmed; anything older and automatic, suggested. */
function statusOf(r: TransactionRecord): CategoryStatus {
  if (r.category_status) return r.category_status;
  return r.category_source === "manual" ? "confirmed" : "suggested";
}

function toTransaction(r: TransactionRecord, viewer: string | null): Transaction {
  const surpriseUntil = r.surprise_until?.slice(0, 10) || null;
  const isHidden = isHiddenFrom(surpriseUntil, r.user, viewer);
  const visible: Transaction = {
    id: r.id,
    type: r.type,
    description: r.description,
    amount: money(r.amount),
    category: r.category,
    categorySource: r.category_source,
    categoryStatus: statusOf(r),
    date: r.transaction_date,
    reconciled: Boolean(r.reconciled),
    accountId: r.account || null,
    accountName: r.expand?.account?.name ?? null,
    recurringId: r.recurring || null,
    remittance: r.remittance || null,
    synced: Boolean(r.external_id),
    generated: Boolean(r.generated),
    merchant: r.expand?.merchant
      ? {
          id: r.expand.merchant.id,
          name: r.expand.merchant.name,
          domain: r.expand.merchant.domain || null,
          logoUrl: r.expand.merchant.logo_url || null,
        }
      : null,
    created: r.created,
    updated: r.updated,
    surpriseUntil,
    isHidden,
    isMine: r.user === viewer,
  };
  return isHidden
    ? { ...visible, description: t(surpriseLabel), merchant: null, remittance: null }
    : visible;
}

/** Maps records as the client's user may see them. */
const mapperFor = (pb: PocketBase) => {
  const viewer = viewerOf(pb);
  return (r: TransactionRecord) => toTransaction(r, viewer);
};

/**
 * PocketBase has no column defaults, so anything the old Postgres schema
 * defaulted has to be supplied here. `isCreate` distinguishes an insert (which
 * must carry every required field) from a patch (which must only carry the
 * fields being changed).
 */
function toRecord(
  data: TransactionInsert | TransactionPatch,
  isCreate = false,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (isCreate) {
    out.category_source = data.categorySource ?? "manual";
    out.reconciled = data.reconciled ?? false;
  }
  if ("trackerId" in data && data.trackerId) out.tracker = data.trackerId;
  if ("userId" in data && data.userId) out.user = data.userId;
  if (data.type !== undefined) out.type = data.type;
  if (data.description !== undefined) out.description = data.description.trim();
  if (data.amount !== undefined) out.amount = money(data.amount);
  if (data.category !== undefined) out.category = data.category;
  if (data.date !== undefined) out.transaction_date = data.date;
  if (data.categorySource !== undefined) out.category_source = data.categorySource;
  const source = data.categorySource ?? (isCreate ? "manual" : undefined);
  if (data.categoryStatus !== undefined) out.category_status = data.categoryStatus;
  else if (source === "manual") {
    // A category the user chose needs no review, whoever writes it.
    out.category_status = "confirmed";
  } else if (source) {
    out.category_status = "suggested";
  }
  if (data.reconciled !== undefined) out.reconciled = data.reconciled;
  // PocketBase represents "no relation" as empty string, not null.
  if (data.accountId !== undefined) out.account = data.accountId ?? "";
  if (data.recurringId !== undefined) out.recurring = data.recurringId ?? "";
  if (data.merchantId !== undefined) out.merchant = data.merchantId ?? "";
  if (data.externalId !== undefined) out.external_id = data.externalId ?? "";
  if (data.remittance !== undefined)
    out.remittance = (data.remittance ?? "").slice(0, REMITTANCE_MAX);
  if (data.generated !== undefined) out.generated = data.generated;
  if (data.surpriseUntil !== undefined) out.surprise_until = data.surpriseUntil ?? "";
  return out;
}

function buildFilter(filter: TransactionFilter): string {
  return and(
    f("tracker = {:tracker}", { tracker: filter.trackerId }),
    filter.type ? f("type = {:type}", { type: filter.type }) : null,
    dateRange("transaction_date", filter.startDate, filter.endDate),
    filter.category ? f("category = {:category}", { category: filter.category }) : null,
    filter.search ? contains("description", filter.search) : null,
    filter.accountId === null
      ? isEmpty("account")
      : filter.accountId
        ? f("account = {:account}", { account: filter.accountId })
        : null,
    filter.merchantId === null
      ? isEmpty("merchant")
      : filter.merchantId
        ? f("merchant = {:merchant}", { merchant: filter.merchantId })
        : null,
    filter.recurringId ? f("recurring = {:recurring}", { recurring: filter.recurringId }) : null,
    filter.userId ? f("user = {:user}", { user: filter.userId }) : null,
    filter.synced === true ? isSet("external_id") : null,
    filter.synced === false ? isEmpty("external_id") : null,
    filter.ids ? inList("id", filter.ids) : null,
  );
}

/** A search must not find a surprise by what it hides. */
const filterFor = (pb: PocketBase, filter: TransactionFilter): string =>
  and(buildFilter(filter), filter.search ? notHiddenFrom(viewerOf(pb), "user") : null);

const expandOpts = (expand?: boolean) => (expand === false ? {} : { expand: "merchant,account" });

export async function list(
  pb: PocketBase,
  filter: TransactionFilter,
  opts: ListOptions = {},
): Promise<Page<Transaction>> {
  const res = await pb
    .collection(COLLECTION)
    .getList<TransactionRecord>(opts.page ?? 1, opts.perPage ?? 50, {
      filter: filterFor(pb, filter),
      sort: opts.sort ?? sortExpression("date"),
      ...expandOpts(opts.expand),
    });
  return {
    items: res.items.map(mapperFor(pb)),
    total: res.totalItems,
    page: res.page,
    perPage: res.perPage,
  };
}

/** Every row matching the filter. Throws past `MAX_FULL_LIST` rather than
 *  quietly truncating, so an unbounded query surfaces as a bug. */
export async function listAll(
  pb: PocketBase,
  filter: TransactionFilter,
  opts: { sort?: string; expand?: boolean; limit?: number } = {},
): Promise<Transaction[]> {
  const limit = opts.limit ?? MAX_FULL_LIST;
  const total = await count(pb, filter);
  if (total > limit) {
    throw new Error(`transactions.listAll: ${total} rows exceeds the ${limit} row cap`);
  }
  const rows = await pb.collection(COLLECTION).getFullList<TransactionRecord>({
    filter: filterFor(pb, filter),
    sort: opts.sort ?? sortExpression("date"),
    batch: 500,
    ...expandOpts(opts.expand),
  });
  return rows.map(mapperFor(pb));
}

export async function count(pb: PocketBase, filter: TransactionFilter): Promise<number> {
  const res = await pb
    .collection(COLLECTION)
    .getList(1, 1, { filter: filterFor(pb, filter), fields: "id" });
  return res.totalItems;
}

export async function getById(pb: PocketBase, id: Id): Promise<Transaction | null> {
  try {
    const rec = await pb
      .collection(COLLECTION)
      .getOne<TransactionRecord>(id, { expand: "merchant,account" });
    return mapperFor(pb)(rec);
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

/** The transaction, or `null` when it does not exist or is in another tracker. */
export async function getInTracker(
  pb: PocketBase,
  trackerId: Id,
  id: Id,
): Promise<Transaction | null> {
  const rec = await findInTracker<TransactionRecord>(pb, COLLECTION, trackerId, id, {
    expand: "merchant,account",
  });
  return rec ? mapperFor(pb)(rec) : null;
}

/** Of `ids`, the ones that are transactions in `trackerId`. */
export function idsInTracker(pb: PocketBase, trackerId: Id, ids: readonly Id[]): Promise<Set<Id>> {
  return idsInTrackerOf(pb, COLLECTION, trackerId, ids);
}

export async function getManyByIds(pb: PocketBase, ids: readonly Id[]): Promise<Transaction[]> {
  if (!ids.length) return [];
  const out: Transaction[] = [];
  for (const batch of chunkIds(ids)) {
    const rows = await pb.collection(COLLECTION).getFullList<TransactionRecord>({
      filter: inList("id", batch),
      expand: "merchant,account",
      batch: 500,
    });
    out.push(...rows.map(mapperFor(pb)));
  }
  return out;
}

export async function create(pb: PocketBase, data: TransactionInsert): Promise<Transaction> {
  const rec = await pb
    .collection(COLLECTION)
    .create<TransactionRecord>(toRecord(data, true), { expand: "merchant,account" });
  return mapperFor(pb)(rec);
}

export interface BulkCreateResult {
  created: number;
  skippedDuplicates: number;
  /** The new row's id per input row, in order; null where it was a duplicate. */
  ids: (Id | null)[];
}

/**
 * Creates many rows, tolerating collisions with the
 * `(recurring, transaction_date)` unique index.
 *
 * The batch endpoint is a single transaction, so one duplicate would roll back
 * the whole set. Recurring materialization runs concurrently whenever two tabs
 * request the same unseen date range, and a duplicate there means "another
 * request already created it", which is success, not failure. So a failed batch
 * is retried row by row and unique violations are counted rather than thrown.
 */
export async function createMany(
  pb: PocketBase,
  rows: readonly TransactionInsert[],
): Promise<BulkCreateResult> {
  if (!rows.length) return { created: 0, skippedDuplicates: 0, ids: [] };

  let created = 0;
  let skippedDuplicates = 0;
  const ids: (Id | null)[] = [];

  // Stay under the server's batch.maxRequests (500).
  for (const chunk of chunkIds(rows, 200)) {
    try {
      const batch = pb.createBatch();
      for (const row of chunk) batch.collection(COLLECTION).create(toRecord(row, true));
      const results = await batch.send();
      for (const r of results) {
        const body = r.body as { id?: unknown } | null;
        ids.push(typeof body?.id === "string" ? body.id : null);
      }
      created += chunk.length;
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      for (const row of chunk) {
        try {
          const rec = await pb.collection(COLLECTION).create(toRecord(row, true));
          ids.push(rec.id);
          created++;
        } catch (rowErr) {
          if (!isUniqueViolation(rowErr)) throw rowErr;
          ids.push(null);
          skippedDuplicates++;
        }
      }
    }
  }

  return { created, skippedDuplicates, ids };
}

export async function update(
  pb: PocketBase,
  id: Id,
  patch: TransactionPatch,
): Promise<Transaction> {
  const rec = await pb
    .collection(COLLECTION)
    .update<TransactionRecord>(id, toRecord(patch), { expand: "merchant,account" });
  return mapperFor(pb)(rec);
}

/** Applies the same patch to every row matching the filter. Returns the count. */
export async function updateWhere(
  pb: PocketBase,
  filter: TransactionFilter,
  patch: TransactionPatch,
): Promise<number> {
  return updateMany(pb, await listIds(pb, filter), patch);
}

/** Applies one patch to each of `ids` in batches. The caller checks ownership. */
export async function updateMany(
  pb: PocketBase,
  ids: readonly Id[],
  patch: TransactionPatch,
): Promise<number> {
  const body = toRecord(patch);
  for (const chunk of chunkIds(ids, 200)) {
    const batch = pb.createBatch();
    for (const id of chunk) batch.collection(COLLECTION).update(id, body);
    await batch.send();
  }
  return ids.length;
}

/** Deletes each of `ids` in batches. The caller checks ownership. */
export async function removeMany(pb: PocketBase, ids: readonly Id[]): Promise<number> {
  for (const chunk of chunkIds(ids, 200)) {
    const batch = pb.createBatch();
    for (const id of chunk) batch.collection(COLLECTION).delete(id);
    await batch.send();
  }
  return ids.length;
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(COLLECTION).delete(id);
}

export async function removeWhere(pb: PocketBase, filter: TransactionFilter): Promise<number> {
  return removeMany(pb, await listIds(pb, filter));
}

async function listIds(pb: PocketBase, filter: TransactionFilter): Promise<Id[]> {
  const rows = await pb.collection(COLLECTION).getFullList<{ id: string }>({
    filter: buildFilter(filter),
    fields: "id",
    batch: 500,
  });
  return rows.map((r) => r.id);
}

/** The imported expenses of the account carrying these bank ids. */
export async function findExpensesByExternalIds(
  pb: PocketBase,
  trackerId: Id,
  accountId: Id,
  externalIds: readonly string[],
): Promise<{ id: Id; externalId: string; amount: number }[]> {
  const out: { id: Id; externalId: string; amount: number }[] = [];
  for (const batch of chunkIds(externalIds, 50)) {
    if (!batch.length) continue;
    const rows = await pb
      .collection(COLLECTION)
      .getFullList<{ id: string; external_id: string; amount: number }>({
        filter: and(
          f("tracker = {:tracker} && account = {:account} && type = 'expense'", {
            tracker: trackerId,
            account: accountId,
          }),
          inList("external_id", batch),
        ),
        fields: "id,external_id,amount",
        batch: 500,
      });
    out.push(...rows.map((r) => ({ id: r.id, externalId: r.external_id, amount: r.amount })));
  }
  return out;
}

/** Which of these bank ids are already imported into the account. */
export async function findExternalIds(
  pb: PocketBase,
  trackerId: Id,
  accountId: Id,
  externalIds: readonly string[],
): Promise<Set<string>> {
  const seen = new Set<string>();
  for (const batch of chunkIds(externalIds, 50)) {
    if (!batch.length) continue;
    const rows = await pb.collection(COLLECTION).getFullList<{ external_id: string }>({
      filter: and(
        f("tracker = {:tracker} && account = {:account}", {
          tracker: trackerId,
          account: accountId,
        }),
        inList("external_id", batch),
      ),
      fields: "external_id",
      batch: 500,
    });
    for (const r of rows) seen.add(r.external_id);
  }
  return seen;
}

/**
 * Which `templateId:date` occurrences already exist, so materialization only
 * inserts the missing ones. Cheap membership test used on every dashboard load.
 */
export async function findExistingOccurrences(
  pb: PocketBase,
  recurringIds: readonly Id[],
  startDate: DateString,
  endDate: DateString,
): Promise<Set<string>> {
  const seen = new Set<string>();
  if (!recurringIds.length) return seen;

  for (const batch of chunkIds(recurringIds)) {
    const rows = await pb
      .collection(COLLECTION)
      .getFullList<{ recurring: string; transaction_date: string }>({
        filter: and(inList("recurring", batch), dateRange("transaction_date", startDate, endDate)),
        fields: "recurring,transaction_date",
        batch: 500,
      });
    for (const r of rows) seen.add(`${r.recurring}:${r.transaction_date}`);
  }
  return seen;
}

// ---------------------------------------------------- recurring reconciliation

/** A series row as far as occurrence coverage and matching need to know it. */
export interface SeriesRow {
  id: Id;
  recurringId: Id;
  date: DateString;
  amount: number;
  description: string;
  synced: boolean;
  merchant: MerchantSummaryRecord | null;
}

interface MerchantSummaryRecord {
  id: Id;
  name: string;
  domain: string | null;
  logoUrl: string | null;
}

/** Every row of these series dated inside the window, oldest first. */
export async function listSeriesRows(
  pb: PocketBase,
  recurringIds: readonly Id[],
  startDate: DateString,
  endDate: DateString,
): Promise<SeriesRow[]> {
  const out: SeriesRow[] = [];
  for (const batch of chunkIds(recurringIds)) {
    if (!batch.length) continue;
    const rows = await pb.collection(COLLECTION).getFullList<TransactionRecord>({
      filter: and(inList("recurring", batch), dateRange("transaction_date", startDate, endDate)),
      sort: "transaction_date",
      expand: "merchant",
      batch: 500,
    });
    for (const r of rows) {
      const m = r.expand?.merchant;
      out.push({
        id: r.id,
        recurringId: r.recurring,
        date: r.transaction_date,
        amount: money(r.amount),
        description: r.description,
        synced: Boolean(r.external_id),
        merchant: m
          ? { id: m.id, name: m.name, domain: m.domain || null, logoUrl: m.logo_url || null }
          : null,
      });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
