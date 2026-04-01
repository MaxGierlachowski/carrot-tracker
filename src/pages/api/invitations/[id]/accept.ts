import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ params, locals }) => {
  const { supabase, user } = locals;
  const invitationId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!invitationId || isNaN(parseInt(invitationId, 10))) {
    return new Response(JSON.stringify({ error: "Invalid invitation ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const invitationIdNum = parseInt(invitationId, 10);

  try {
    // Get the invitation
    const { data: invitation, error: invitationError } = await supabase
      .from("tracker_invitations")
      .select("*, trackers:tracker_id (name)")
      .eq("id", invitationIdNum)
      .eq("invited_email", user.email)
      .eq("status", "pending")
      .single();

    if (invitationError || !invitation) {
      return new Response(
        JSON.stringify({ error: "Invitation not found or already processed" }),
        {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Check if invitation is expired
    if (new Date(invitation.expires_at) < new Date()) {
      // Update invitation to expired
      await supabase
        .from("tracker_invitations")
        .update({ status: "expired" })
        .eq("id", invitationIdNum);

      return new Response(
        JSON.stringify({ error: "Invitation has expired" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Create membership
    const { error: membershipError } = await supabase
      .from("tracker_memberships")
      .insert({
        tracker_id: invitation.tracker_id,
        user_id: user.id,
        role: "member",
        invited_by_user_id: invitation.invited_by_user_id,
      });

    if (membershipError) {
      console.error("Error creating membership:", membershipError);
      return new Response(
        JSON.stringify({ error: "Failed to join tracker" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Update invitation status
    const { error: updateError } = await supabase
      .from("tracker_invitations")
      .update({
        status: "accepted",
        accepted_at: new Date().toISOString(),
      })
      .eq("id", invitationIdNum);

    if (updateError) {
      console.error("Error updating invitation:", updateError);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Invitation accepted",
        tracker: {
          id: invitation.tracker_id,
          name: invitation.trackers?.name || "Unknown Tracker",
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error accepting invitation:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
