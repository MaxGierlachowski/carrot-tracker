/**
 * Pulls booked transactions from the bank and folds them into the tracker.
 *
 * For each linked bank account:
 *
 * 1. Fetch bookings since the last sync (with a few days' overlap, because
 *    banks book late) and drop the ones already imported, by the bank's id.
 * 2. Bring recurring series up to date (never past today), then run the same
 *    matcher the CSV import uses. A booking that matches an existing
 *    transaction -- a generated subscription occurrence, a CSV-imported row,
 *    an expense entered by hand or through Claude -- merges into it: the row
 *    takes the booking's date, amount, text, account and bank id, and keeps
 *    its category and series.
 * 3. Everything else becomes a new transaction, categorized the way an
 *    unattended import should be (merchant history, AI, merchant, keywords).
 *
 * Transfers between two synced accounts (N26 main account to a Space, say)
 * need nothing special: both legs land with their account set, and the
 * existing transfer detection pairs them at read time.
 *
 * Runs as the user who gave the consent, so collection rules apply to every
 * transaction it writes.
 */
import type PocketBase from "pocketbase";

import { fillNote, foreignNote, limitedNote } from "@/lib/bankNotes";
import type { ParsedTransaction } from "@/lib/parsers/types";
import type { BankSyncResult, Id } from "@/shared/types";

import { requireMembership } from "../../auth";
import { getAdminPb, getPbAsUser } from "../../db/pb";
import * as banking from "../../repositories/banking";
import * as transactionsRepo from "../../repositories/transactions";
import { categorizeNewRows, logCategoryPicks } from "../autoCategorize";
import { matchStatement, mergeBooking } from "../matching";
import { lookupOrCreateMerchant } from "../merchants/resolution";
import { materialize } from "../recurring";
import { countSuggestions } from "../recurringSuggestions";
import { type EbTransaction, EnableBankingError, getAllTransactions } from "./enableBanking";
import {
  type BankRow,
  type HeldAmount,
  heldRemainders,
  isReleasedHold,
  normalizeTransactions,
} from "./normalize";
import { shiftDays, syncWindowStart, todayIso } from "./window";

/** Series are brought up to date this far either side of the bookings. */
const MATCH_WINDOW_DAYS = 7;

const CURRENCY = "EUR";

/** One sync per connection at a time; the scheduler and a button can race. */
const running = new Set<Id>();

/**
 * And one per bank account: right after linking, the account route syncs a
 * single account while the scheduler may be syncing its whole connection.
 */
const runningAccounts = new Set<Id>();

/** Syncs one account unless another sync already holds it. */
async function syncAccountOnce(
  ctx: SyncContext,
  account: banking.AccountSecrets,
): Promise<BankSyncResult> {
  if (runningAccounts.has(account.id)) {
    return { ...emptyResult(account), error: "A sync of this account is already running" };
  }
  runningAccounts.add(account.id);
  try {
    return await syncAccount(ctx, account);
  } finally {
    runningAccounts.delete(account.id);
  }
}

const emptyResult = (account: banking.AccountSecrets): BankSyncResult => ({
  bankAccountId: account.id,
  name: account.name,
  fetched: 0,
  alreadyImported: 0,
  matched: 0,
  created: 0,
});

interface SyncContext {
  pb: PocketBase;
  adminPb: PocketBase;
  trackerId: Id;
  userId: Id;
}

async function importRows(
  ctx: SyncContext,
  accountId: Id,
  rows: BankRow[],
): Promise<{ matched: number; created: number }> {
  const { pb, adminPb, trackerId, userId } = ctx;
  if (!rows.length) return { matched: 0, created: 0 };

  const dates = rows.map((r) => r.date).sort();
  await materialize(
    pb,
    trackerId,
    userId,
    shiftDays(dates[0]!, -MATCH_WINDOW_DAYS),
    shiftDays(dates[dates.length - 1]!, MATCH_WINDOW_DAYS),
  );

  // The matcher speaks the CSV importer's signed-amount shape.
  const bySigned = new Map<ParsedTransaction, BankRow>();
  const parsed = rows.map((r) => {
    const p: ParsedTransaction = {
      date: r.date,
      description: r.description,
      amount: r.type === "income" ? r.amount : -r.amount,
      currency: r.currency,
    };
    bySigned.set(p, r);
    return p;
  });

  const result = await matchStatement(pb, trackerId, parsed, accountId, {
    includeUnassigned: true,
    onlyUnsynced: true,
  });

  let matched = 0;
  for (const m of result.matched) {
    const row = bySigned.get(m.csvTransaction)!;
    const existing = m.matched!;
    const merchant = existing.merchant
      ? null
      : await lookupOrCreateMerchant(adminPb, row.description);
    // The booking merges into the row it matched -- a generated recurring
    // occurrence, an earlier import, a manual entry -- so it is one row, not two.
    const merged = await mergeBooking(pb, trackerId, existing, {
      date: row.date,
      amount: row.amount,
      description: row.description,
      externalId: row.externalId,
      accountId,
      merchantId: merchant?.id,
      remittance: row.remittance,
    });
    if (merged) matched++;
  }

  const fresh = result.unmatched.map((u) => bySigned.get(u.csvTransaction)!);
  const picks = await categorizeNewRows(pb, adminPb, trackerId, fresh);
  const { created, ids } = await transactionsRepo.createMany(
    pb,
    fresh.map((row, i) => ({
      trackerId,
      userId,
      type: row.type,
      description: row.description,
      amount: row.amount,
      date: row.date,
      category: picks[i]!.category,
      categorySource: picks[i]!.categorySource,
      categoryStatus: picks[i]!.categoryStatus,
      merchantId: picks[i]!.merchantId,
      accountId,
      reconciled: true,
      externalId: row.externalId,
      remittance: row.remittance,
    })),
  );

  // Log each new row's decision now that it has an id, so AI accuracy and
  // later corrections cover synced rows too. The rows are already written, so
  // a logging failure must not fail the account's sync.
  try {
    await logCategoryPicks(
      adminPb,
      trackerId,
      userId,
      ids.flatMap((id, i) => (id ? [{ transactionId: id, pick: picks[i]! }] : [])),
    );
  } catch (err) {
    console.error("Bank sync: categorization log failed:", err);
  }

  return { matched, created };
}

/**
 * A card hold imported before the bank released it stays as an expense that
 * never reaches the statement. Once the release shows up, shrink the row to
 * what is left of the hold, or delete it when nothing is.
 */
async function settleImportedHolds(
  ctx: SyncContext,
  accountId: Id,
  remainders: Map<string, HeldAmount>,
): Promise<void> {
  if (!remainders.size) return;
  const rows = await transactionsRepo.findExpensesByExternalIds(ctx.pb, ctx.trackerId, accountId, [
    ...remainders.keys(),
  ]);
  for (const row of rows) {
    const { hold, remainder } = remainders.get(row.externalId)!;
    // Only the hold as it was imported; a row already settled or edited stays.
    if (row.amount !== hold) continue;
    if (remainder === 0) await transactionsRepo.remove(ctx.pb, row.id);
    else await transactionsRepo.update(ctx.pb, row.id, { amount: remainder });
  }
}

async function syncAccount(
  ctx: SyncContext,
  account: banking.AccountSecrets,
): Promise<BankSyncResult> {
  const result = emptyResult(account);
  const accountId = account.accountId!;
  const today = todayIso();
  const from = syncWindowStart(account.syncFrom, account.lastBookingDate, today);

  let raw: EbTransaction[];
  let isLimited = false;
  try {
    raw = await getAllTransactions(account.uid, from, today);
  } catch (err) {
    if (!(err instanceof EnableBankingError) || !err.isPeriodUnavailable) throw err;
    // The bank will not go back to `from`. Take everything it still gives out
    // rather than failing on every sync from now on.
    raw = await getAllTransactions(account.uid, from, today, "longest");
    isLimited = true;
  }
  const releasedHolds = raw.filter(isReleasedHold).length;
  if (releasedHolds) {
    console.warn(
      `[bank-sync] account ${account.id}: skipped ${releasedHolds} released card hold(s)`,
    );
  }
  await settleImportedHolds(ctx, accountId, heldRemainders(raw));
  const all = normalizeTransactions(raw).filter(
    (r) => !account.syncFrom || r.date >= account.syncFrom,
  );
  const foreign = all.filter((r) => r.currency !== CURRENCY);
  const rows = all.filter((r) => r.currency === CURRENCY);
  result.fetched = all.length;

  const known = await transactionsRepo.findExternalIds(
    ctx.pb,
    ctx.trackerId,
    accountId,
    rows.map((r) => r.externalId),
  );
  const fresh = rows.filter((r) => !known.has(r.externalId));
  result.alreadyImported = rows.length - fresh.length;

  const { matched, created } = await importRows(ctx, accountId, fresh);
  result.matched = matched;
  result.created = created;

  const latest = all.reduce<string | null>((max, r) => (!max || r.date > max ? r.date : max), null);
  const earliest = all.reduce<string | null>(
    (min, r) => (!min || r.date < min ? r.date : min),
    null,
  );
  if (isLimited) result.limitedFrom = earliest ?? today;
  const notes = [
    isLimited &&
      fillNote(limitedNote, { name: account.name, start: result.limitedFrom!, wanted: from }),
    foreign.length && fillNote(foreignNote, { count: foreign.length }),
  ].filter(Boolean);
  await banking.updateAccount(ctx.adminPb, account.id, {
    lastSynced: new Date().toISOString(),
    lastBookingDate:
      latest && (!account.lastBookingDate || latest > account.lastBookingDate)
        ? latest
        : account.lastBookingDate,
    lastError: notes.length ? notes.join("\n") : null,
  });
  return result;
}

export interface ConnectionSyncOutcome {
  connectionId: Id;
  status: "ok" | "skipped" | "expired" | "error";
  message?: string;
  accounts: BankSyncResult[];
  /** Recurring payments found in the history that are not a series yet. */
  recurringSuggestions?: number;
}

/**
 * Syncs every enabled, linked account of one connection.
 *
 * `onlyAccountId` limits it to one account, used right after the user links an
 * account so they see its bookings arrive.
 */
export async function syncConnection(
  connectionId: Id,
  opts: { onlyAccountId?: Id } = {},
): Promise<ConnectionSyncOutcome> {
  if (running.has(connectionId)) {
    return { connectionId, status: "skipped", message: "A sync is already running", accounts: [] };
  }
  running.add(connectionId);
  try {
    const adminPb = await getAdminPb();
    const conn = await banking.getConnectionSecrets(adminPb, connectionId);
    if (!conn) return { connectionId, status: "error", message: "Not found", accounts: [] };
    if (conn.status !== "active" || !conn.sessionId) {
      return {
        connectionId,
        status: "skipped",
        message: `Connection is ${conn.status}`,
        accounts: [],
      };
    }
    if (conn.validUntil && Date.parse(conn.validUntil) < Date.now()) {
      await banking.updateConnection(adminPb, conn.id, {
        status: "expired",
        lastError: "The bank consent has expired. Reconnect to keep syncing.",
      });
      return { connectionId, status: "expired", accounts: [] };
    }

    const pb = await getPbAsUser(conn.userId);
    try {
      await requireMembership(pb, conn.trackerId, conn.userId);
    } catch {
      await banking.updateConnection(adminPb, conn.id, {
        status: "error",
        lastError: "The person who connected this bank no longer has access to the tracker.",
      });
      return { connectionId, status: "error", message: "Owner left the tracker", accounts: [] };
    }

    const ctx: SyncContext = { pb, adminPb, trackerId: conn.trackerId, userId: conn.userId };
    const accounts = (await banking.listAccountSecrets(adminPb, conn.id)).filter(
      (a) => a.syncEnabled && a.accountId && (!opts.onlyAccountId || a.id === opts.onlyAccountId),
    );

    const results: BankSyncResult[] = [];
    for (const account of accounts) {
      try {
        results.push(await syncAccountOnce(ctx, account));
      } catch (err) {
        if (err instanceof EnableBankingError && err.isSessionGone) {
          await banking.updateConnection(adminPb, conn.id, {
            status: "expired",
            lastError: "The bank ended the consent. Reconnect to keep syncing.",
          });
          return { connectionId, status: "expired", accounts: results };
        }
        const message = err instanceof Error ? err.message : "Unknown error";
        console.error(`[bank-sync] account ${account.id} failed:`, err);
        await banking
          .updateAccount(adminPb, account.id, { lastError: message })
          .catch((saveErr) => console.error(`[bank-sync] could not record the error:`, saveErr));
        // One account failing must not cost the others their sync.
        results.push({ ...emptyResult(account), error: message });
      }
    }

    await banking.updateConnection(adminPb, conn.id, {
      lastSynced: new Date().toISOString(),
      lastError: results.some((r) => r.error) ? "Some accounts failed to sync" : null,
    });
    // New bookings may complete a pattern. Only counted: series are never
    // created without the user accepting a suggestion.
    const recurringSuggestions = await countSuggestions(pb, conn.trackerId).catch((err) => {
      console.error("[bank-sync] recurring detection failed:", err);
      return undefined;
    });
    return { connectionId, status: "ok", accounts: results, recurringSuggestions };
  } finally {
    running.delete(connectionId);
  }
}

/**
 * Syncs every active connection that has not synced within `minAgeMs`.
 * The age check keeps restarts and the external cron from spending the banks'
 * daily allowance of unattended reads.
 */
export async function syncDueConnections(minAgeMs: number): Promise<ConnectionSyncOutcome[]> {
  const adminPb = await getAdminPb();
  const active = await banking.listActive(adminPb);
  const outcomes: ConnectionSyncOutcome[] = [];
  for (const conn of active) {
    const last = conn.lastSynced ? Date.parse(conn.lastSynced) : 0;
    if (Date.now() - last < minAgeMs) continue;
    outcomes.push(await syncConnection(conn.id));
  }
  return outcomes;
}
