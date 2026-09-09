import type { APIRoute } from "astro";

export const DELETE: APIRoute = async ({ params, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!params.id) {
    return new Response(JSON.stringify({ error: "Transfer link ID is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const linkId = parseInt(params.id, 10);

  if (isNaN(linkId)) {
    return new Response(JSON.stringify({ error: "Invalid transfer link ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

    if (!trackerId) {
      return new Response(JSON.stringify({ error: "No tracker selected" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerId)
      .eq("user_id", user.id)
      .single();

    if (membershipError || !membership) {
      return new Response(JSON.stringify({ error: "Access denied" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: existingLink, error: fetchError } = await supabase
      .from("transfer_links")
      .select("id, tracker_id")
      .eq("id", linkId)
      .single();

    if (fetchError || !existingLink) {
      return new Response(JSON.stringify({ error: "Transfer link not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (existingLink.tracker_id !== trackerId) {
      return new Response(JSON.stringify({ error: "Access denied" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { error: updateError } = await supabase
      .from("transfer_links")
      .update({ status: "unlinked" })
      .eq("id", linkId);

    if (updateError) {
      console.error("Error unlinking transfer:", updateError);
      return new Response(JSON.stringify({ error: updateError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in transfer-links DELETE:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
