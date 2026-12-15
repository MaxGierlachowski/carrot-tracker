/** Transfer links: two transactions recorded as one move between own accounts. */
import type PocketBase from "pocketbase";

import type { Id } from "@/shared/types";

import { f } from "../db/filter";
import { findInTracker } from "../db/scoped";

export interface TransferLink {
  id: Id;
  expenseId: Id;
  incomeId: Id;
  confidence: number;
  matchedBy: "auto" | "manual";
  status: "active" | "unlinked";
}

interface TransferLinkRecord {
  id: string;
  tracker: string;
  expense: string;
  income: string;
  confidence: number;
  matched_by: "auto" | "manual";
  status: "active" | "unlinked";
}

const COLLECTION = "transfer_links";

const toLink = (r: TransferLinkRecord): TransferLink => ({
  id: r.id,
  expenseId: r.expense,
  incomeId: r.income,
  confidence: r.confidence,
  matchedBy: r.matched_by,
  status: r.status,
});

export async function listForTracker(pb: PocketBase, trackerId: Id): Promise<TransferLink[]> {
  const rows = await pb.collection(COLLECTION).getFullList<TransferLinkRecord>({
    filter: f("tracker = {:tracker}", { tracker: trackerId }),
    batch: 500,
  });
  return rows.map(toLink);
}

export async function getInTracker(
  pb: PocketBase,
  trackerId: Id,
  id: Id,
): Promise<TransferLink | null> {
  const rec = await findInTracker<TransferLinkRecord>(pb, COLLECTION, trackerId, id);
  return rec ? toLink(rec) : null;
}

export async function create(
  pb: PocketBase,
  data: {
    trackerId: Id;
    userId: Id;
    expenseId: Id;
    incomeId: Id;
    confidence: number;
    matchedBy: "auto" | "manual";
  },
): Promise<TransferLink> {
  const rec = await pb.collection(COLLECTION).create<TransferLinkRecord>({
    tracker: data.trackerId,
    user: data.userId,
    expense: data.expenseId,
    income: data.incomeId,
    confidence: Math.round(data.confidence),
    matched_by: data.matchedBy,
    status: "active",
  });
  return toLink(rec);
}

/** Unlinking is a soft delete: the pair stays recorded so auto-detection
 *  does not immediately re-suggest the match the user just rejected. */
export async function unlink(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(COLLECTION).update(id, { status: "unlinked" });
}
