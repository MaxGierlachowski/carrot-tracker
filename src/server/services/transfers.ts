/**
 * Internal transfer detection.
 *
 * Money moved between two of the user's own accounts shows up twice, as an
 * expense on one and an income on the other. Both legs are hidden from totals
 * and paired in the UI instead.
 *
 * The pairing is pure and lives in `@/lib/transferPairs`. This module supplies
 * the stored links.
 */
import type PocketBase from "pocketbase";

import { pairTransfers, type TransferResult } from "@/lib/transferPairs";
import type { Account, Id, Transaction } from "@/shared/types";

import * as transferLinks from "../repositories/transferLinks";

export async function detectTransfers(
  pb: PocketBase,
  trackerId: Id,
  transactions: readonly Transaction[],
  accounts: readonly Account[],
): Promise<TransferResult> {
  const links = await transferLinks.listForTracker(pb, trackerId);
  return pairTransfers(transactions, accounts, links);
}
