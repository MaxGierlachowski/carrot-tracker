/** Tracker invitations: an emailed, expiring offer to join a tracker. */
import type PocketBase from "pocketbase";

import type { Id, Invitation, InvitationStatus } from "@/shared/types";

import { orNull } from "../db/errors";
import { and, f } from "../db/filter";

interface InvitationRecord {
  id: string;
  tracker: string;
  invited_email: string;
  invited_by: string;
  token: string;
  expires_at: string;
  status: InvitationStatus;
  accepted_at: string;
  last_sent_at?: string;
  created: string;
  expand?: { tracker?: { id: string; name: string } };
}

/** An invitation with the secret its emailed link carries. Server-side only. */
export type InvitationWithToken = Invitation & { token: string };

const COLLECTION = "tracker_invitations";

/** Invitations expire seven days after they are (re)sent. */
const EXPIRY_DAYS = 7;

const toInvitation = (r: InvitationRecord): Invitation => ({
  id: r.id,
  trackerId: r.tracker,
  trackerName: r.expand?.tracker?.name ?? "",
  invitedEmail: r.invited_email,
  status: r.status,
  expiresAt: r.expires_at,
  // Never resent: the first send happened when the row was created.
  lastSentAt: r.last_sent_at || r.created || null,
});

const withToken = (r: InvitationRecord): InvitationWithToken => ({
  ...toInvitation(r),
  token: r.token,
});

function expiryFromNow(): string {
  const expires = new Date();
  expires.setDate(expires.getDate() + EXPIRY_DAYS);
  return expires.toISOString();
}

const pending = f("status = {:status}", { status: "pending" });

export async function listForEmail(pb: PocketBase, email: string): Promise<Invitation[]> {
  const rows = await pb.collection(COLLECTION).getFullList<InvitationRecord>({
    filter: and(f("invited_email = {:email}", { email }), pending),
    expand: "tracker",
    sort: "-created",
  });
  return rows.map(toInvitation);
}

export async function listForTracker(pb: PocketBase, trackerId: Id): Promise<Invitation[]> {
  const rows = await pb.collection(COLLECTION).getFullList<InvitationRecord>({
    filter: and(f("tracker = {:tracker}", { tracker: trackerId }), pending),
    expand: "tracker",
    sort: "-created",
  });
  return rows.map(toInvitation);
}

export async function getById(pb: PocketBase, id: Id): Promise<InvitationWithToken | null> {
  const rec = await orNull(
    pb.collection(COLLECTION).getOne<InvitationRecord>(id, { expand: "tracker" }),
  );
  return rec ? withToken(rec) : null;
}

/** Looked up by the emailed link, before the recipient is known to be signed
 *  in, so this runs on the superuser client. */
export async function findByToken(
  adminPb: PocketBase,
  token: string,
): Promise<InvitationWithToken | null> {
  const rec = await orNull(
    adminPb
      .collection(COLLECTION)
      .getFirstListItem<InvitationRecord>(f("token = {:token}", { token }), {
        expand: "tracker",
      }),
  );
  return rec ? withToken(rec) : null;
}

export async function create(
  pb: PocketBase,
  data: { trackerId: Id; email: string; invitedBy: Id },
): Promise<InvitationWithToken> {
  const rec = await pb.collection(COLLECTION).create<InvitationRecord>(
    {
      tracker: data.trackerId,
      invited_email: data.email.toLowerCase(),
      invited_by: data.invitedBy,
      expires_at: expiryFromNow(),
      status: "pending",
      last_sent_at: new Date().toISOString(),
    },
    { expand: "tracker" },
  );
  return withToken(rec);
}

/** Records a resend: the link is valid for another full period from now. */
export async function markResent(pb: PocketBase, id: Id): Promise<InvitationWithToken> {
  const rec = await pb
    .collection(COLLECTION)
    .update<InvitationRecord>(
      id,
      { expires_at: expiryFromNow(), last_sent_at: new Date().toISOString() },
      { expand: "tracker" },
    );
  return withToken(rec);
}

export async function setStatus(pb: PocketBase, id: Id, status: InvitationStatus): Promise<void> {
  await pb.collection(COLLECTION).update(id, {
    status,
    ...(status === "accepted" ? { accepted_at: new Date().toISOString() } : {}),
  });
}

export async function remove(pb: PocketBase, id: Id): Promise<void> {
  await pb.collection(COLLECTION).delete(id);
}

/** Forgets every invitation sent to an address, answered or not. */
export async function removeForEmail(adminPb: PocketBase, email: string): Promise<void> {
  const rows = await adminPb.collection(COLLECTION).getFullList<{ id: Id }>({
    filter: f("invited_email = {:email}", { email: email.toLowerCase() }),
    fields: "id",
  });
  for (const row of rows) await remove(adminPb, row.id);
}

export function isExpired(invitation: { expiresAt: string }): boolean {
  return new Date(invitation.expiresAt).getTime() < Date.now();
}
