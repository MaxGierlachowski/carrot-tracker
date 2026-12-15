import type { APIContext } from "astro";

import { getAdminPb } from "@/server/db/pb";
import * as invitations from "@/server/repositories/invitations";
import { acceptInvitation } from "@/server/services/invitations";
import { setTrackerCookie } from "@/server/session";
import { confirmInvitationBody } from "@/shared/schemas";

/**
 * The link in an invitation email.
 *
 * Reached by a person clicking through from their inbox, so every outcome is
 * a redirect to a readable page rather than a JSON error. A signed-out visitor
 * is sent to sign in first and returned here afterwards.
 *
 * GET never changes anything -- mail scanners and link previews follow links
 * -- it only lands on /invitations/confirm, which asks the person to confirm
 * and POSTs back here. Links in emails already sent keep working that way.
 */

/** Statuses as /invitations/result understands them. */
const result = (status: string, extra: Record<string, string> = {}) =>
  `/invitations/result?${new URLSearchParams({ status, ...extra }).toString()}`;

export async function GET({ url, locals, redirect }: APIContext) {
  const token = url.searchParams.get("token");
  if (!token) return redirect(result("error", { message: "This invitation link is invalid." }));

  const confirmPage = `/invitations/confirm?token=${encodeURIComponent(token)}`;
  if (!locals.user) return redirect(`/?returnTo=${encodeURIComponent(confirmPage)}`);
  return redirect(confirmPage);
}

export async function POST({ request, locals, cookies, redirect }: APIContext) {
  const form = await request.formData().catch(() => null);
  const parsed = confirmInvitationBody.safeParse({ token: form?.get("token") });
  if (!parsed.success) {
    return redirect(result("error", { message: "This invitation link is invalid." }), 303);
  }
  const { token } = parsed.data;

  if (!locals.user) {
    const returnTo = `/invitations/confirm?token=${encodeURIComponent(token)}`;
    return redirect(`/?returnTo=${encodeURIComponent(returnTo)}`, 303);
  }

  try {
    // Looked up as superuser: the recipient is not a member yet, so the
    // collection rules would not let them read their own invitation by token.
    const adminPb = await getAdminPb();
    const invitation = await invitations.findByToken(adminPb, token);
    if (!invitation) {
      return redirect(result("error", { message: "This invitation link is invalid." }), 303);
    }

    const outcome = await acceptInvitation(adminPb, invitation, locals.user);
    switch (outcome.status) {
      case "accepted":
        setTrackerCookie(cookies, outcome.trackerId);
        return redirect(result("success", { trackerId: outcome.trackerId }), 303);
      case "already_member":
        setTrackerCookie(cookies, outcome.trackerId);
        return redirect(result("already-member"), 303);
      case "wrong_account":
        return redirect(result("wrong-email"), 303);
      case "expired":
        return redirect(result("expired"), 303);
      default:
        return redirect(
          result("error", { message: "This invitation has already been answered." }),
          303,
        );
    }
  } catch (err) {
    console.error("[invitations] confirm failed:", err);
    return redirect(result("error"), 303);
  }
}
