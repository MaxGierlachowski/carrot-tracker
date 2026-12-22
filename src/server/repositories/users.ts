/**
 * What a user leaves behind when their account is deleted.
 *
 * Many collections point at the user who added a row, and most of them cascade:
 * deleting the user would delete their bookings out of trackers that other
 * people still use. `handOver` moves those rows to another member first.
 *
 * Everything here takes the superuser client, since the rows also sit in
 * trackers the user has already left.
 */
import type PocketBase from "pocketbase";

import type { Id } from "@/shared/types";

import { chunkIds, f } from "../db/filter";

/**
 * Every relation to `users` on rows that belong to a tracker. Series come first,
 * so no new occurrence is created for the leaving user halfway through.
 * Memberships, API tokens and bank connections are missing on purpose: they are
 * the user's own and go with the account. A test compares this with the schema.
 */
export const handedOverRelations = [
  ["recurring_templates", "user"],
  ["transactions", "user"],
  ["transfer_links", "user"],
  ["trips", "user"],
  ["budgets", "user"],
  ["budget_items", "owner"],
  ["category_rules", "user"],
  ["categorization_log", "user"],
  ["recurring_dismissals", "user"],
  ["tracker_invitations", "invited_by"],
] as const;

/** Gives the user's rows to `successorOf(tracker)`; rows without a successor stay. */
export async function handOver(
  adminPb: PocketBase,
  userId: Id,
  successorOf: (trackerId: Id) => Promise<Id | null>,
): Promise<void> {
  for (const [collection, field] of handedOverRelations) {
    const rows = await adminPb.collection(collection).getFullList<{ id: Id; tracker: Id }>({
      filter: f(`${field} = {:user}`, { user: userId }),
      fields: "id,tracker",
      batch: 500,
    });
    for (const chunk of chunkIds(rows, 200)) {
      const batch = adminPb.createBatch();
      let size = 0;
      for (const row of chunk) {
        const successor = await successorOf(row.tracker);
        if (!successor) continue;
        batch.collection(collection).update(row.id, { [field]: successor });
        size += 1;
      }
      if (size) await batch.send();
    }
  }
}

export interface Handover {
  trackerId: Id;
  successorId: Id;
  /** The successor's membership, which becomes the owner's. */
  membershipId: Id;
}

/**
 * Passes on the shared trackers and deletes the user, all or nothing. The
 * user's memberships, API tokens and sign-ins cascade.
 */
export async function removeUser(
  adminPb: PocketBase,
  userId: Id,
  handovers: readonly Handover[],
): Promise<void> {
  const batch = adminPb.createBatch();
  for (const { trackerId, successorId, membershipId } of handovers) {
    batch.collection("trackers").update(trackerId, { created_by: successorId });
    batch.collection("tracker_memberships").update(membershipId, { role: "owner" });
  }
  batch.collection("users").delete(userId);
  await batch.send();
}
