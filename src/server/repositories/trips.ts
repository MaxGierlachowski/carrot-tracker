/**
 * Trips: a named date range with transactions attached.
 *
 * Shared by every member of the trip's tracker. Trips from before trips were
 * tracker-scoped may have no tracker; those stay visible to their creator
 * alone until `scripts/backfill-trip-trackers.mjs` assigns them.
 */
import type PocketBase from "pocketbase";

import type { DateString, Id, Trip } from "@/shared/types";

import { and, f, isEmpty, or } from "../db/filter";
import { findInTracker } from "../db/scoped";

interface TripRecord {
  id: string;
  user: string;
  tracker: string;
  title: string;
  description: string;
  cover_photo_url: string;
  start_date: string;
  end_date: string;
  transactions: string[];
}

const COLLECTION = "trips";

const toTrip = (r: TripRecord): Trip => ({
  id: r.id,
  title: r.title,
  description: r.description || null,
  coverPhotoUrl: r.cover_photo_url || null,
  startDate: r.start_date || null,
  endDate: r.end_date || null,
  transactionIds: r.transactions ?? [],
});

export interface TripInput {
  title: string;
  description?: string | null;
  coverPhotoUrl?: string | null;
  startDate?: DateString | null;
  endDate?: DateString | null;
}

function toRecord(data: Partial<TripInput>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.title !== undefined) out.title = data.title.trim();
  if (data.description !== undefined) out.description = data.description ?? "";
  if (data.coverPhotoUrl !== undefined) out.cover_photo_url = data.coverPhotoUrl ?? "";
  if (data.startDate !== undefined) out.start_date = data.startDate ?? "";
  if (data.endDate !== undefined) out.end_date = data.endDate ?? "";
  return out;
}

/** The tracker's trips, plus the caller's own legacy trips that have none. */
const visibleIn = (trackerId: Id, userId: Id) =>
  or(
    f("tracker = {:tracker}", { tracker: trackerId }),
    and(isEmpty("tracker"), f("user = {:user}", { user: userId })),
  );

export async function listForTracker(pb: PocketBase, trackerId: Id, userId: Id): Promise<Trip[]> {
  const rows = await pb.collection(COLLECTION).getFullList<TripRecord>({
    filter: visibleIn(trackerId, userId),
    sort: "-created",
  });
  return rows.map(toTrip);
}

/** The trip, when it is in the tracker (or is the caller's own legacy trip). */
export async function getInTracker(
  pb: PocketBase,
  trackerId: Id,
  id: Id,
  userId?: Id,
): Promise<Trip | null> {
  const rec = await findInTracker<TripRecord>(pb, COLLECTION, trackerId, id);
  if (rec) return toTrip(rec);
  if (!userId) return null;
  const legacy = await pb.collection(COLLECTION).getList<TripRecord>(1, 1, {
    filter: and(f("id = {:id}", { id }), visibleIn(trackerId, userId)),
  });
  return legacy.items[0] ? toTrip(legacy.items[0]) : null;
}

export async function create(
  pb: PocketBase,
  userId: Id,
  trackerId: Id,
  data: TripInput,
): Promise<Trip> {
  const rec = await pb.collection(COLLECTION).create<TripRecord>({
    user: userId,
    tracker: trackerId,
    ...toRecord(data),
  });
  return toTrip(rec);
}

export async function update(pb: PocketBase, id: Id, data: Partial<TripInput>): Promise<Trip> {
  return toTrip(await pb.collection(COLLECTION).update<TripRecord>(id, toRecord(data)));
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(COLLECTION).delete(id);
}

/** `transactions+` appends without duplicating; `-` removes. Replaces the
 *  old join table with its unique-triple constraint. */
export async function linkTransactions(
  pb: PocketBase,
  id: Id,
  transactionIds: Id[],
): Promise<Trip> {
  const rec = await pb
    .collection(COLLECTION)
    .update<TripRecord>(id, { "transactions+": transactionIds });
  return toTrip(rec);
}

export async function unlinkTransactions(
  pb: PocketBase,
  id: Id,
  transactionIds: Id[],
): Promise<Trip> {
  const rec = await pb
    .collection(COLLECTION)
    .update<TripRecord>(id, { "transactions-": transactionIds });
  return toTrip(rec);
}
