import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ request, locals }) => {
  const { supabase, user } = locals;
  const url = new URL(request.url);
  const token = url.searchParams.get("token");

  if (!token) {
    return new Response(null, {
      status: 302,
      headers: {
        Location:
          "/invitations/result?status=error&message=" +
          encodeURIComponent("Missing invitation token"),
      },
    });
  }

  try {
    // Find the invitation by token
    const { data: invitation, error: invitationError } = await supabase
      .from("tracker_invitations")
      .select("*, trackers(name)")
      .eq("token", token)
      .eq("status", "pending")
      .single();

    if (invitationError || !invitation) {
      return new Response(null, {
        status: 302,
        headers: {
          Location:
            "/invitations/result?status=error&message=" +
            encodeURIComponent("Invalid or expired invitation"),
        },
      });
    }

    // Check if invitation is expired
    if (new Date(invitation.expires_at) < new Date()) {
      // Update invitation to expired
      await supabase
        .from("tracker_invitations")
        .update({ status: "expired" })
        .eq("id", invitation.id);

      return new Response(null, {
        status: 302,
        headers: {
          Location: "/invitations/result?status=expired",
        },
      });
    }

    // If user is not logged in, redirect to login with return URL
    if (!user) {
      const returnUrl = encodeURIComponent(`/api/invitations/confirm?token=${token}`);
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/?returnTo=${returnUrl}`,
        },
      });
    }

    // Verify the invitation is for this user
    if (invitation.invited_email.toLowerCase() !== user.email?.toLowerCase()) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: "/invitations/result?status=wrong-email",
        },
      });
    }

    // Check if user is already a member
    const { data: existingMembership } = await supabase
      .from("tracker_memberships")
      .select("user_id")
      .eq("tracker_id", invitation.tracker_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingMembership) {
      // Update invitation status to accepted anyway
      await supabase
        .from("tracker_invitations")
        .update({ status: "accepted" })
        .eq("id", invitation.id);

      return new Response(null, {
        status: 302,
        headers: {
          Location: "/invitations/result?status=already-member",
        },
      });
    }

    // Create membership
    const { error: membershipError } = await supabase.from("tracker_memberships").insert({
      tracker_id: invitation.tracker_id,
      user_id: user.id,
      role: "member",
      invited_by_user_id: invitation.invited_by_user_id,
    });

    if (membershipError) {
      console.error("Error creating membership:", membershipError);
      return new Response(null, {
        status: 302,
        headers: {
          Location:
            "/invitations/result?status=error&message=" +
            encodeURIComponent("Failed to join tracker"),
        },
      });
    }

    // Update invitation status to accepted
    await supabase
      .from("tracker_invitations")
      .update({
        status: "accepted",
        accepted_at: new Date().toISOString(),
      })
      .eq("id", invitation.id);

    // Redirect to result page with success message
    return new Response(null, {
      status: 302,
      headers: {
        Location: "/invitations/result?status=success&trackerId=" + invitation.tracker_id,
      },
    });
  } catch (error) {
    console.error("Error confirming invitation:", error);
    return new Response(null, {
      status: 302,
      headers: {
        Location:
          "/invitations/result?status=error&message=" +
          encodeURIComponent("Failed to process invitation"),
      },
    });
  }
};
