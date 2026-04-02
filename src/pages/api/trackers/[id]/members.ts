import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ params, locals }) => {
  const { supabase, user } = locals;
  const trackerId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!trackerId || isNaN(parseInt(trackerId, 10))) {
    return new Response(JSON.stringify({ error: "Invalid tracker ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerIdNum = parseInt(trackerId, 10);

  try {
    // Verify user is a member of the tracker
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerIdNum)
      .eq("user_id", user.id)
      .single();

    if (membershipError || !membership) {
      return new Response(
        JSON.stringify({ error: "Access denied to this tracker" }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Get all members
    const { data: members, error: membersError } = await supabase
      .from("tracker_memberships")
      .select(`
        user_id,
        role,
        joined_at,
        invited_by_user_id
      `)
      .eq("tracker_id", trackerIdNum);

    if (membersError) {
      console.error("Error fetching members:", membersError);
      return new Response(JSON.stringify({ error: membersError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Get pending invitations for owners
    let invitations = null;
    if (membership.role === "owner") {
      const { data: pendingInvitations, error: invitationsError } = await supabase
        .from("tracker_invitations")
        .select(`
          id,
          invited_email,
          status,
          created_at,
          expires_at
        `)
        .eq("tracker_id", trackerIdNum)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString());

      if (!invitationsError) {
        invitations = pendingInvitations || [];
      }
    }

    return new Response(
      JSON.stringify({
        members: members || [],
        invitations: invitations,
        isOwner: membership.role === "owner",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error fetching members:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params, request, locals }) => {
  const { supabase, user } = locals;
  const trackerId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!trackerId || isNaN(parseInt(trackerId, 10))) {
    return new Response(JSON.stringify({ error: "Invalid tracker ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerIdNum = parseInt(trackerId, 10);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { userId } = body;

  if (!userId || typeof userId !== "string") {
    return new Response(
      JSON.stringify({ error: "User ID is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Prevent removing yourself
  if (userId === user.id) {
    return new Response(
      JSON.stringify({ error: "Cannot remove yourself. Delete the tracker instead." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    // Verify user is owner
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerIdNum)
      .eq("user_id", user.id)
      .eq("role", "owner")
      .single();

    if (membershipError || !membership) {
      return new Response(
        JSON.stringify({ error: "Only owners can remove members" }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Remove member
    const { error: deleteError } = await supabase
      .from("tracker_memberships")
      .delete()
      .eq("tracker_id", trackerIdNum)
      .eq("user_id", userId);

    if (deleteError) {
      console.error("Error removing member:", deleteError);
      return new Response(
        JSON.stringify({ error: "Failed to remove member" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Member removed successfully",
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error removing member:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
