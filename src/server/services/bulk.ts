/**
 * Bulk actions on a selection of transactions, for the list's multi-select.
 *
 * All or nothing on ownership: every id must be a transaction of the tracker,
 * or nothing happens. Writes go out in batches.
 */
import type PocketBase from "pocketbase";

import type { BulkTransactionsBody } from "@/shared/schemas";
import type { BulkResult, Id, Transaction } from "@/shared/types";

import { getAdminPb } from "../db/pb";
import { notFound } from "../http";
import * as accounts from "../repositories/accounts";
import * as categorizationLog from "../repositories/categorizationLog";
import * as recurring from "../repositories/recurring";
import * as transactions from "../repositories/transactions";
import * as trips from "../repositories/trips";
import { onUserCategorized } from "./categoryFeedback";

interface BulkScope {
  pb: PocketBase;
  trackerId: Id;
  userId: Id;
}

async function loadSelection(scope: BulkScope, ids: readonly Id[]): Promise<Transaction[]> {
  const unique = [...new Set(ids)];
  const owned = await transactions.idsInTracker(scope.pb, scope.trackerId, unique);
  if (owned.size !== unique.length) throw notFound("Transaction not found");
  return transactions.getManyByIds(scope.pb, unique);
}

export async function runBulkAction(
  scope: BulkScope,
  body: BulkTransactionsBody,
): Promise<BulkResult> {
  const { pb, trackerId } = scope;
  const selection = await loadSelection(scope, body.ids);
  const ids = selection.map((t) => t.id);

  switch (body.action) {
    case "delete": {
      // A recurring occurrence is excluded from its series first, or the next
      // materialization would bring it back.
      for (const t of selection) {
        if (t.recurringId) await recurring.excludeDate(pb, t.recurringId, t.date);
      }
      return { action: body.action, affected: await transactions.removeMany(pb, ids) };
    }

    case "setCategory": {
      const category = body.value;
      const changed = selection.filter((t) => t.category !== category).map((t) => t.id);
      // Hand-picked, so authoritative over later AI passes and inheritance.
      await transactions.updateMany(pb, ids, { category, categorySource: "manual" });
      const adminPb = await getAdminPb();
      for (const id of changed) await categorizationLog.recordCorrection(adminPb, id, category);
      await onUserCategorized(trackerId, ids, category);
      return { action: body.action, affected: ids.length };
    }

    case "setAccount": {
      if (body.value && !(await accounts.getInTracker(pb, trackerId, body.value))) {
        throw notFound("Account not found");
      }
      await transactions.updateMany(pb, ids, { accountId: body.value });
      return { action: body.action, affected: ids.length };
    }

    case "assignTrip": {
      const trip = await trips.getInTracker(pb, trackerId, body.value, scope.userId);
      if (!trip) throw notFound("Trip not found");
      await trips.linkTransactions(pb, trip.id, ids);
      return { action: body.action, affected: ids.length };
    }
  }
}
