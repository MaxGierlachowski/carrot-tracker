import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ params, request, locals }) => {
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

  const { email } = body;

  if (!email || typeof email !== "string" || !email.includes("@")) {
    return new Response(
      JSON.stringify({ error: "Valid email address is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const normalizedEmail = email.toLowerCase().trim();

  // Prevent self-invitation
  if (normalizedEmail === user.email?.toLowerCase()) {
    return new Response(
      JSON.stringify({ error: "Cannot invite yourself" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    // Verify user is owner of the tracker
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerIdNum)
      .eq("user_id", user.id)
      .eq("role", "owner")
      .single();

    if (membershipError || !membership) {
      return new Response(
        JSON.stringify({ error: "Only owners can invite members" }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Check if user is already a member
    const { data: existingMember } = await supabase
      .from("tracker_memberships")
      .select("user_id")
      .eq("tracker_id", trackerIdNum)
      .eq("user_id", normalizedEmail)
      .maybeSingle();

    if (existingMember) {
      return new Response(
        JSON.stringify({ error: "User is already a member of this tracker" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Create invitation
    const { data: invitation, error: invitationError } = await supabase
      .from("tracker_invitations")
      .insert({
        tracker_id: trackerIdNum,
        invited_email: normalizedEmail,
        invited_by_user_id: user.id,
      })
      .select()
      .single();

    if (invitationError) {
      // Check for unique constraint violation (pending invitation already exists)
      if (invitationError.message.includes("unique_pending_invitation")) {
        return new Response(
          JSON.stringify({ error: "An invitation is already pending for this email" }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        );
      }

      console.error("Error creating invitation:", invitationError);
      return new Response(
        JSON.stringify({ error: "Failed to create invitation" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Invitation sent successfully",
        invitation: {
          id: invitation.id,
          email: invitation.invited_email,
          expiresAt: invitation.expires_at,
        },
      }),
      {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error creating invitation:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
