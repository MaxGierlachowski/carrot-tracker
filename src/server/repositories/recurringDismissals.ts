/** Recurring suggestions a member turned down, per tracker. */
import type PocketBase from "pocketbase";

import type { Id, TransactionType } from "@/shared/types";

import { f } from "../db/filter";

const COLLECTION = "recurring_dismissals";

interface DismissalRecord {
  id: string;
  type: TransactionType;
  merchant_key: string;
  amount: number;
}

export interface Dismissal {
  id: Id;
  type: TransactionType;
  merchantKey: string;
  amount: number;
}

export async function listForTracker(pb: PocketBase, trackerId: Id): Promise<Dismissal[]> {
  const rows = await pb.collection(COLLECTION).getFullList<DismissalRecord>({
    filter: f("tracker = {:tracker}", { tracker: trackerId }),
    batch: 500,
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    merchantKey: r.merchant_key,
    amount: r.amount,
  }));
}

export async function create(
  pb: PocketBase,
  data: { trackerId: Id; userId: Id; type: TransactionType; merchantKey: string; amount: number },
): Promise<Dismissal> {
  const r = await pb.collection(COLLECTION).create<DismissalRecord>({
    tracker: data.trackerId,
    user: data.userId,
    type: data.type,
    merchant_key: data.merchantKey,
    amount: Math.round(data.amount * 100) / 100,
  });
  return { id: r.id, type: r.type, merchantKey: r.merchant_key, amount: r.amount };
}
