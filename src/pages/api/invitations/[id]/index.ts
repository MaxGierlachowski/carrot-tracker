import type { APIRoute } from "astro";

export const DELETE: APIRoute = async ({ params, locals }) => {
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
    // Get the invitation to verify ownership
    const { data: invitation, error: invitationError } = await supabase
      .from("tracker_invitations")
      .select("tracker_id")
      .eq("id", invitationIdNum)
      .single();

    if (invitationError || !invitation) {
      return new Response(
        JSON.stringify({ error: "Invitation not found" }),
        {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Verify user is owner of the tracker
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", invitation.tracker_id)
      .eq("user_id", user.id)
      .eq("role", "owner")
      .single();

    if (membershipError || !membership) {
      return new Response(
        JSON.stringify({ error: "Only owners can revoke invitations" }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Delete the invitation
    const { error: deleteError } = await supabase
      .from("tracker_invitations")
      .delete()
      .eq("id", invitationIdNum);

    if (deleteError) {
      console.error("Error revoking invitation:", deleteError);
      return new Response(
        JSON.stringify({ error: "Failed to revoke invitation" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Invitation revoked successfully",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error revoking invitation:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
