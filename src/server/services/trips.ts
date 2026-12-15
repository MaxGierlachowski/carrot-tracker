/**
 * Trip figures computed from the linked bookings.
 */
import type PocketBase from "pocketbase";

import type { Id, TripTotals } from "@/shared/types";

import * as transactionsRepo from "../repositories/transactions";
import * as tripsRepo from "../repositories/trips";

const cents = (n: number) => Math.round(n * 100);

/** Count, spending and income of every trip visible in the tracker. */
export async function tripTotals(pb: PocketBase, trackerId: Id, userId: Id): Promise<TripTotals[]> {
  const trips = await tripsRepo.listForTracker(pb, trackerId, userId);
  const allIds = [...new Set(trips.flatMap((t) => t.transactionIds))];
  // Only rows of this tracker count, as on the trip page.
  const inTracker = await transactionsRepo.idsInTracker(pb, trackerId, allIds);
  const rows = await transactionsRepo.getManyByIds(pb, [...inTracker]);
  const byId = new Map(rows.map((r) => [r.id, r]));

  return trips.map((trip) => {
    let count = 0;
    let expenses = 0;
    let income = 0;
    for (const id of trip.transactionIds) {
      const row = byId.get(id);
      if (!row) continue;
      count++;
      if (row.type === "expense") expenses += cents(row.amount);
      else income += cents(row.amount);
    }
    return { tripId: trip.id, count, expenses: expenses / 100, income: income / 100 };
  });
}
