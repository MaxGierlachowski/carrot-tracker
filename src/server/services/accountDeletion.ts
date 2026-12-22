/**
 * Deleting an account, for good.
 *
 * A tracker only the user belongs to goes with them. A tracker shared with
 * others stays complete: the user's bookings move to the owner, and when the
 * user is the owner, the member who joined first takes over. Bank consents are
 * the user's own, so they always end.
 *
 * Every step can run twice. The user is deleted last, so after a failure they
 * can still sign in and try again.
 */
import type PocketBase from "pocketbase";

import type { AccountDeletionPreview, AuthUser, Id, Tracker, TrackerMember } from "@/shared/types";

import * as banking from "../repositories/banking";
import * as invitations from "../repositories/invitations";
import * as trackers from "../repositories/trackers";
import * as users from "../repositories/users";
import { deleteSession } from "./banking/enableBanking";

/** Who takes over the leaving user's part of a tracker: its owner, or the longest member. */
export function successorIn(
  members: readonly TrackerMember[],
  leavingUserId: Id,
): TrackerMember | null {
  const others = members.filter((m) => m.userId !== leavingUserId);
  return others.find((m) => m.role === "owner") ?? others[0] ?? null;
}

interface TrackerPlan {
  tracker: Tracker;
  successor: TrackerMember | null;
}

async function planFor(adminPb: PocketBase, userId: Id): Promise<TrackerPlan[]> {
  const mine = await trackers.listForUser(adminPb, userId);
  return Promise.all(
    mine.map(async (tracker) => ({
      tracker,
      successor: successorIn(await trackers.listMembers(adminPb, tracker.id), userId),
    })),
  );
}

/** What deleting the account does to each tracker, to show before asking. */
export async function previewDeletion(
  adminPb: PocketBase,
  userId: Id,
): Promise<AccountDeletionPreview> {
  const plan = await planFor(adminPb, userId);
  return {
    deleted: plan.filter((p) => !p.successor).map((p) => p.tracker.name),
    kept: plan.flatMap(({ tracker, successor }) =>
      successor
        ? [
            {
              name: tracker.name,
              newOwner: tracker.role === "owner" ? successor.name || successor.email : null,
            },
          ]
        : [],
    ),
  };
}

export async function deleteAccount(adminPb: PocketBase, user: AuthUser): Promise<void> {
  const cache = new Map<Id, Promise<TrackerMember | null>>();
  const successorOf = (trackerId: Id) => {
    const successor =
      cache.get(trackerId) ??
      trackers.listMembers(adminPb, trackerId).then((members) => successorIn(members, user.id));
    cache.set(trackerId, successor);
    return successor;
  };

  // Trackers the user created name them even after they left.
  const memberOf = await trackers.listForUser(adminPb, user.id);
  const trackerIds = new Set([
    ...memberOf.map((t) => t.id),
    ...(await trackers.listCreatedBy(adminPb, user.id)),
  ]);
  const abandoned: Id[] = [];
  const handovers: users.Handover[] = [];
  for (const trackerId of trackerIds) {
    const successor = await successorOf(trackerId);
    const membership =
      successor && (await trackers.getMembership(adminPb, trackerId, successor.userId));
    if (membership) {
      handovers.push({ trackerId, successorId: successor.userId, membershipId: membership.id });
    } else {
      abandoned.push(trackerId);
    }
  }

  // Banks first, so no sync adds bookings while the rest is moved.
  for (const connection of await banking.listForDeletion(adminPb, user.id, abandoned)) {
    if (connection.sessionId) {
      // Best effort: the consent also expires on its own.
      await deleteSession(connection.sessionId).catch((err) =>
        console.warn("[account] could not close bank session:", err),
      );
    }
    await banking.removeConnection(adminPb, connection.id);
  }

  await users.handOver(adminPb, user.id, async (id) => (await successorOf(id))?.userId ?? null);
  await invitations.removeForEmail(adminPb, user.email);
  for (const trackerId of abandoned) await trackers.remove(adminPb, trackerId);
  await users.removeUser(adminPb, user.id, handovers);
}
