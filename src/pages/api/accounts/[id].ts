import type { APIRoute } from "astro";

export const PATCH: APIRoute = async ({ params, request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!params.id) {
    return new Response(JSON.stringify({ error: "Account ID is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const accountId = parseInt(params.id, 10);

  if (isNaN(accountId)) {
    return new Response(JSON.stringify({ error: "Invalid account ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = await request.json();
    const { name, iban } = body;

    if (name !== undefined && (typeof name !== "string" || name.trim() === "")) {
      return new Response(JSON.stringify({ error: "Account name cannot be empty" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Get current tracker from cookie
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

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

    // Verify the account belongs to this tracker
    const { data: existingAccount, error: fetchError } = await supabase
      .from("accounts")
      .select("id")
      .eq("id", accountId)
      .eq("tracker_id", trackerId)
      .single();

    if (fetchError || !existingAccount) {
      return new Response(JSON.stringify({ error: "Account not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Update the account
    const updates: { name?: string; iban?: string | null } = {};
    if (name !== undefined) updates.name = name.trim();
    if (iban !== undefined) updates.iban = iban?.trim() || null;

    const { data: account, error: updateError } = await supabase
      .from("accounts")
      .update(updates)
      .eq("id", accountId)
      .select()
      .single();

    if (updateError) {
      console.error("Error updating account:", updateError);
      return new Response(JSON.stringify({ error: updateError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(account), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in accounts PATCH:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!params.id) {
    return new Response(JSON.stringify({ error: "Account ID is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const accountId = parseInt(params.id, 10);

  if (isNaN(accountId)) {
    return new Response(JSON.stringify({ error: "Invalid account ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Get current tracker from cookie
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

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

    // Verify the account belongs to this tracker
    const { data: existingAccount, error: fetchError } = await supabase
      .from("accounts")
      .select("id")
      .eq("id", accountId)
      .eq("tracker_id", trackerId)
      .single();

    if (fetchError || !existingAccount) {
      return new Response(JSON.stringify({ error: "Account not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Check if this is the last account for this tracker
    const { data: accountCount, error: countError } = await supabase
      .from("accounts")
      .select("id", { count: "exact" })
      .eq("tracker_id", trackerId);

    if (countError) {
      console.error("Error counting accounts:", countError);
      return new Response(JSON.stringify({ error: countError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (accountCount && accountCount.length <= 1) {
      return new Response(
        JSON.stringify({
          error: "Cannot delete the last account. At least one account is required.",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    // Delete the account
    const { error: deleteError } = await supabase.from("accounts").delete().eq("id", accountId);

    if (deleteError) {
      console.error("Error deleting account:", deleteError);
      return new Response(JSON.stringify({ error: deleteError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in accounts DELETE:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
