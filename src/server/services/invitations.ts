/**
 * Invitation workflows shared by the routes: sending (and resending) the
 * email under a per-tracker rate limit, and accepting.
 */
import type PocketBase from "pocketbase";

import type { AuthUser, Id } from "@/shared/types";

import { badRequest, HttpError } from "../http";
import type { InvitationWithToken } from "../repositories/invitations";
import * as invitations from "../repositories/invitations";
import * as trackers from "../repositories/trackers";
import { sendTrackerInvitationEmail } from "./email";

/** Per-tracker hourly cap on invitation emails, sends and resends together,
 *  so an owner cannot use invitations to send mail in bulk. Per process,
 *  which is enough for a single container. */
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 10;
const sent = new Map<Id, { count: number; resetAt: number }>();

/** A single invitation can be resent at most this often. */
export const RESEND_COOLDOWN_MS = 5 * 60 * 1000;

/** Counts one email against the tracker's budget; throws once it is spent. */
export function chargeEmailBudget(trackerId: Id, now = Date.now()): void {
  const entry = sent.get(trackerId);
  if (!entry || now > entry.resetAt) {
    sent.set(trackerId, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
  if (entry.count > MAX_PER_WINDOW) {
    throw badRequest(
      "Too many invitations sent for this tracker. Try again later.",
      "rate_limited",
    );
  }
}

/** Seconds until the invitation may be resent; 0 when it may be now. */
export function resendWaitSeconds(lastSentAt: string | null | undefined, now = Date.now()): number {
  const last = lastSentAt ? Date.parse(lastSentAt) : Number.NaN;
  if (Number.isNaN(last)) return 0;
  return Math.max(0, Math.ceil((last + RESEND_COOLDOWN_MS - now) / 1000));
}

export async function emailInvitation(
  invitation: InvitationWithToken,
  trackerName: string,
  inviter: AuthUser,
): Promise<void> {
  await sendTrackerInvitationEmail({
    to: invitation.invitedEmail,
    trackerName,
    inviterName: inviter.name ?? inviter.email,
    inviterEmail: inviter.email,
    token: invitation.token,
    expiresAt: invitation.expiresAt,
  });
}

export type AcceptOutcome =
  | { status: "accepted" | "already_member"; trackerId: Id; trackerName: string }
  | { status: "expired" | "invalid" }
  | { status: "wrong_account"; invitedEmail: string };

/**
 * Accepts an invitation for `user`. Membership creation is superuser-only, so
 * a member cannot add themselves to a tracker without an invitation.
 */
export async function acceptInvitation(
  adminPb: PocketBase,
  invitation: InvitationWithToken,
  user: AuthUser,
): Promise<AcceptOutcome> {
  if (invitation.invitedEmail !== user.email.toLowerCase()) {
    return { status: "wrong_account", invitedEmail: invitation.invitedEmail };
  }
  const tracker = { trackerId: invitation.trackerId, trackerName: invitation.trackerName };
  if (invitation.status === "accepted") return { status: "already_member", ...tracker };
  if (invitation.status !== "pending") return { status: "invalid" };
  if (invitations.isExpired(invitation)) {
    await invitations.setStatus(adminPb, invitation.id, "expired");
    return { status: "expired" };
  }

  await trackers.addMember(adminPb, invitation.trackerId, user.id, "member");
  await invitations.setStatus(adminPb, invitation.id, "accepted");
  return { status: "accepted", ...tracker };
}

/** The outcome as the JSON API reports a failure. */
export function outcomeError(outcome: AcceptOutcome): HttpError | null {
  switch (outcome.status) {
    case "wrong_account":
      return new HttpError(403, "That invitation was sent to a different address");
    case "expired":
      return badRequest("That invitation has expired", "expired");
    case "invalid":
      return badRequest("That invitation has already been answered");
    default:
      return null;
  }
}
