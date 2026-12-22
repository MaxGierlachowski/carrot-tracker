/**
 * Trackers, memberships and the tracker bootstrap.
 *
 * Memberships are written with the superuser client: creating one is always
 * part of a larger step (bootstrap, invitation accept) that the collection
 * rules deliberately forbid to users, so that a member cannot add themselves
 * to a tracker.
 */
import type PocketBase from "pocketbase";

import { defaultCategories } from "@/lib/categories";
import { t } from "@/lib/i18n";
import type { Id, Tracker, TrackerMember, TrackerRole } from "@/shared/types";

import { isNotFound, isUniqueViolation } from "../db/errors";
import { f, inList } from "../db/filter";

interface TrackerRecord {
  id: string;
  name: string;
  created_by: string;
}

interface MembershipRecord {
  id: string;
  tracker: string;
  user: string;
  role: TrackerRole;
  joined: string;
  expand?: {
    tracker?: TrackerRecord;
    user?: { id: string; email: string; name: string };
  };
}

/** Every tracker the user belongs to, with their role. */
export async function listForUser(pb: PocketBase, userId: Id): Promise<Tracker[]> {
  const rows = await pb.collection("tracker_memberships").getFullList<MembershipRecord>({
    filter: f("user = {:user}", { user: userId }),
    expand: "tracker",
    sort: "joined",
  });
  return rows
    .filter((r) => r.expand?.tracker)
    .map((r) => ({
      id: r.expand!.tracker!.id,
      name: r.expand!.tracker!.name,
      role: r.role,
    }));
}

export async function getById(pb: PocketBase, trackerId: Id): Promise<Tracker | null> {
  try {
    const rec = await pb.collection("trackers").getOne<TrackerRecord>(trackerId);
    return { id: rec.id, name: rec.name, role: "member" };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function rename(pb: PocketBase, trackerId: Id, name: string): Promise<void> {
  await pb.collection("trackers").update(trackerId, { name: name.trim() });
}

/** Trackers the user created, including ones they no longer belong to. */
export async function listCreatedBy(adminPb: PocketBase, userId: Id): Promise<Id[]> {
  const rows = await adminPb.collection("trackers").getFullList<{ id: Id }>({
    filter: f("created_by = {:user}", { user: userId }),
    fields: "id",
  });
  return rows.map((r) => r.id);
}

/** Deletes a tracker; everything in it cascades. */
export async function remove(pb: PocketBase, trackerId: Id): Promise<void> {
  await pb.collection("trackers").delete(trackerId);
}

/** Members of a tracker, with emails. Needs the superuser client: the `users`
 *  view rule hides other users, so `expand` would come back empty otherwise. */
export async function listMembers(adminPb: PocketBase, trackerId: Id): Promise<TrackerMember[]> {
  const rows = await adminPb.collection("tracker_memberships").getFullList<MembershipRecord>({
    filter: f("tracker = {:tracker}", { tracker: trackerId }),
    expand: "user",
    sort: "joined",
  });
  return rows.map((r) => ({
    userId: r.user,
    email: r.expand?.user?.email ?? "",
    name: r.expand?.user?.name || null,
    role: r.role,
    joined: r.joined,
  }));
}

export async function getMembership(
  pb: PocketBase,
  trackerId: Id,
  userId: Id,
): Promise<{ id: Id; role: TrackerRole } | null> {
  try {
    const rec = await pb
      .collection("tracker_memberships")
      .getFirstListItem<MembershipRecord>(
        f("tracker = {:tracker} && user = {:user}", { tracker: trackerId, user: userId }),
      );
    return { id: rec.id, role: rec.role };
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function addMember(
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  role: TrackerRole,
  invitedBy?: Id,
): Promise<void> {
  try {
    await adminPb.collection("tracker_memberships").create({
      tracker: trackerId,
      user: userId,
      role,
      invited_by: invitedBy ?? "",
    });
  } catch (err) {
    // Already a member: accepting an invitation twice is not an error.
    if (!isUniqueViolation(err)) throw err;
  }
}

export async function removeMember(pb: PocketBase, membershipId: Id): Promise<void> {
  await pb.collection("tracker_memberships").delete(membershipId);
}

/** Seeds a tracker's starting categories. Ignores ones that already exist. */
export async function seedDefaultCategories(adminPb: PocketBase, trackerId: Id): Promise<void> {
  const rows = [
    ...defaultCategories("expense").map((c) => ({ ...c, type: "expense" })),
    ...defaultCategories("income").map((c) => ({ ...c, type: "income" })),
  ];
  const batch = adminPb.createBatch();
  for (const row of rows) {
    batch.collection("categories").create({ tracker: trackerId, ...row });
  }
  try {
    await batch.send();
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    for (const row of rows) {
      await adminPb
        .collection("categories")
        .create({ tracker: trackerId, ...row })
        .catch((e) => {
          if (!isUniqueViolation(e)) throw e;
        });
    }
  }
}

/**
 * Creates a tracker with its owner membership and starting categories.
 *
 * Called on first sign-in, so a brand new account always lands on a working
 * dashboard rather than an empty one.
 */
export async function createWithOwner(
  adminPb: PocketBase,
  userId: Id,
  name = t("My Tracker"),
): Promise<Tracker> {
  const tracker = await adminPb
    .collection("trackers")
    .create<TrackerRecord>({ name, created_by: userId });
  await addMember(adminPb, tracker.id, userId, "owner");
  await seedDefaultCategories(adminPb, tracker.id);
  return { id: tracker.id, name: tracker.name, role: "owner" };
}

/** The user's tracker, creating their first one if they have none. */
export async function ensureDefaultTracker(adminPb: PocketBase, userId: Id): Promise<Tracker> {
  const existing = await listForUser(adminPb, userId);
  if (existing.length) return existing[0]!;
  return createWithOwner(adminPb, userId);
}

/** Resolves user ids to email addresses in one query. */
export async function emailsByUserId(
  adminPb: PocketBase,
  userIds: readonly Id[],
): Promise<Map<Id, string>> {
  const out = new Map<Id, string>();
  if (!userIds.length) return out;
  const rows = await adminPb
    .collection("users")
    .getFullList<{ id: string; email: string }>({ filter: inList("id", userIds) });
  for (const r of rows) out.set(r.id, r.email);
  return out;
}
