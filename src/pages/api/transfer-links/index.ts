import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = await request.json();
    const { trackerId, expenseTransactionId, incomeTransactionId, createdBy } = body;

    if (!trackerId || !expenseTransactionId || !incomeTransactionId) {
      return new Response(
        JSON.stringify({
          error: "trackerId, expenseTransactionId, and incomeTransactionId are required",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const cookieTrackerId = currentTrackerIdCookie
      ? parseInt(currentTrackerIdCookie.value, 10)
      : null;

    if (!cookieTrackerId || cookieTrackerId !== trackerId) {
      return new Response(JSON.stringify({ error: "Tracker mismatch" }), {
        status: 403,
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

    const { data: link, error: insertError } = await supabase
      .from("transfer_links")
      .insert({
        tracker_id: trackerId,
        expense_transaction_id: expenseTransactionId,
        income_transaction_id: incomeTransactionId,
        matched_by: createdBy ?? "manual",
        user_id: user.id,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Error creating transfer link:", insertError);
      return new Response(JSON.stringify({ error: insertError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(link), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in transfer-links POST:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
