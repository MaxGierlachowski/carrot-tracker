import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Get current tracker from cookie
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie 
      ? parseInt(currentTrackerIdCookie.value, 10) 
      : null;

    if (!trackerId) {
      return new Response(JSON.stringify({ error: "No tracker selected" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Verify user has access to this tracker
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

    // Get all accounts for this tracker
    const { data: accounts, error: accountsError } = await supabase
      .from("accounts")
      .select("id, name, iban, tracker_id")
      .eq("tracker_id", trackerId)
      .order("name");

    if (accountsError) {
      console.error("Error fetching accounts:", accountsError);
      return new Response(JSON.stringify({ error: accountsError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        accounts: accounts || [],
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error in accounts GET:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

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
    const { name, iban } = body;

    if (!name || typeof name !== "string" || name.trim() === "") {
      return new Response(JSON.stringify({ error: "Account name is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Get current tracker from cookie
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie 
      ? parseInt(currentTrackerIdCookie.value, 10) 
      : null;

    if (!trackerId) {
      return new Response(JSON.stringify({ error: "No tracker selected" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Verify user has access to this tracker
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

    // Create the account
    const { data: account, error: insertError } = await supabase
      .from("accounts")
      .insert({
        tracker_id: trackerId,
        name: name.trim(),
        iban: iban?.trim() || null,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Error creating account:", insertError);
      return new Response(JSON.stringify({ error: insertError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(account), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in accounts POST:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
