/**
 * Trip figures computed from the linked bookings.
 */
import type PocketBase from "pocketbase";

import { totalsOfTrips } from "@/lib/trips";
import type { Id, TripTotals } from "@/shared/types";

import * as transactionsRepo from "../repositories/transactions";
import * as tripsRepo from "../repositories/trips";

/** Count, spending and income of every trip visible in the tracker. */
export async function tripTotals(pb: PocketBase, trackerId: Id, userId: Id): Promise<TripTotals[]> {
  const trips = await tripsRepo.listForTracker(pb, trackerId, userId);
  const allIds = [...new Set(trips.flatMap((t) => t.transactionIds))];
  // Only rows of this tracker count, as on the trip page.
  const inTracker = await transactionsRepo.idsInTracker(pb, trackerId, allIds);
  const rows = await transactionsRepo.getManyByIds(pb, [...inTracker]);
  return totalsOfTrips(trips, rows);
}
