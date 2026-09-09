import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Get pending invitations for the user's email
    const { data: invitations, error: invitationsError } = await supabase
      .from("tracker_invitations")
      .select(
        `
        id,
        tracker_id,
        invited_email,
        invited_by_user_id,
        status,
        created_at,
        expires_at,
        trackers:tracker_id (
          name
        )
      `,
      )
      .eq("invited_email", user.email)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString());

    if (invitationsError) {
      console.error("Error fetching invitations:", invitationsError);
      return new Response(JSON.stringify({ error: invitationsError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Format invitations
    const formattedInvitations =
      invitations?.map((inv) => ({
        id: inv.id,
        trackerId: inv.tracker_id,
        trackerName: inv.trackers?.name || "Unknown Tracker",
        invitedBy: inv.invited_by_user_id,
        status: inv.status,
        createdAt: inv.created_at,
        expiresAt: inv.expires_at,
      })) || [];

    return new Response(
      JSON.stringify({
        invitations: formattedInvitations,
        count: formattedInvitations.length,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error in invitations GET:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
