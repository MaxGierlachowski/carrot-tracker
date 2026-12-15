/**
 * Loading one record by id *within a tracker*.
 *
 * The collection rules admit every tracker the caller belongs to, so fetching
 * by id alone lets a member of two trackers reach the inactive one's records.
 * Every by-id lookup a route makes goes through here instead: the tracker is
 * part of the query, and a record in another tracker is indistinguishable
 * from one that does not exist.
 */
import type PocketBase from "pocketbase";
import type { RecordOptions } from "pocketbase";

import { and, chunkIds, f, inList } from "./filter";

/** PocketBase record ids are exactly 15 lowercase alphanumerics. */
const RECORD_ID = /^[a-z0-9]{15}$/;

/** `null` unless the record exists, is visible to `pb`, and is in `trackerId`. */
export async function findInTracker<R>(
  pb: PocketBase,
  collection: string,
  trackerId: string,
  id: string,
  options: RecordOptions = {},
): Promise<R | null> {
  if (!RECORD_ID.test(id) || !RECORD_ID.test(trackerId)) return null;
  // A list query rather than getOne: a miss is an empty page, not a 404 to
  // tell apart from real failures.
  const page = await pb.collection(collection).getList<R>(1, 1, {
    ...options,
    filter: f("id = {:id} && tracker = {:tracker}", { id, tracker: trackerId }),
  });
  return page.items[0] ?? null;
}

/** Of `ids`, the ones that are records of `collection` in `trackerId`. */
export async function idsInTracker(
  pb: PocketBase,
  collection: string,
  trackerId: string,
  ids: readonly string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  const valid = [...new Set(ids)].filter((id) => RECORD_ID.test(id));
  for (const batch of chunkIds(valid)) {
    const rows = await pb.collection(collection).getFullList<{ id: string }>({
      filter: and(f("tracker = {:tracker}", { tracker: trackerId }), inList("id", batch)),
      fields: "id",
      batch: 500,
    });
    for (const r of rows) found.add(r.id);
  }
  return found;
}
