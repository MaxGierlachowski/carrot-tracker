import type { APIRoute } from "astro";

import type { Database } from "@/lib/database.types";

interface PatchTrackerSettingsBody {
  ai_enabled?: boolean;
  ai_model?: string | null;
  ai_base_url?: string | null;
  ai_api_key?: string | null;
}

export const GET: APIRoute = async ({ locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = trackerIdCookie ? parseInt(trackerIdCookie.value, 10) : null;

  if (!trackerId || isNaN(trackerId)) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerId)
      .eq("user_id", user.id)
      .single();

    if (membershipError || !membership) {
      return new Response(JSON.stringify({ error: "Access denied to this tracker" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: settings, error: settingsError } = await supabase
      .from("tracker_settings")
      .select(
        "id, tracker_id, ai_enabled, ai_model, ai_custom_prompt, ai_base_url, ai_api_key, created_at, updated_at",
      )
      .eq("tracker_id", trackerId)
      .maybeSingle();

    if (settingsError) {
      console.error("Error fetching tracker settings:", settingsError);
      return new Response(JSON.stringify({ error: settingsError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const isOwner = membership.role === "owner";

    const response: {
      settings: Database["public"]["Tables"]["tracker_settings"]["Row"] | null;
      isOwner: boolean;
    } = {
      settings,
      isOwner,
    };

    if (settings?.ai_api_key) {
      (response.settings as Record<string, unknown>).ai_api_key = "••••••••";
    }

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching tracker settings:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const PATCH: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const trackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = trackerIdCookie ? parseInt(trackerIdCookie.value, 10) : null;

  if (!trackerId || isNaN(trackerId)) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: PatchTrackerSettingsBody;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (
    body.ai_enabled === undefined &&
    body.ai_model === undefined &&
    body.ai_base_url === undefined &&
    body.ai_api_key === undefined
  ) {
    return new Response(
      JSON.stringify({
        error: "At least one field (ai_enabled, ai_model, ai_base_url, ai_api_key) is required",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  try {
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerId)
      .eq("user_id", user.id)
      .eq("role", "owner")
      .single();

    if (membershipError || !membership) {
      return new Response(JSON.stringify({ error: "Only owners can update tracker settings" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const updates: Database["public"]["Tables"]["tracker_settings"]["Update"] = {};
    if (body.ai_enabled !== undefined) updates.ai_enabled = body.ai_enabled;
    if (body.ai_model !== undefined) updates.ai_model = body.ai_model;
    if (body.ai_base_url !== undefined) updates.ai_base_url = body.ai_base_url;
    if (body.ai_api_key !== undefined) updates.ai_api_key = body.ai_api_key;

    const { data: existing, error: existingError } = await supabase
      .from("tracker_settings")
      .select("id")
      .eq("tracker_id", trackerId)
      .maybeSingle();

    if (existingError) {
      console.error("Error checking existing settings:", existingError);
      return new Response(JSON.stringify({ error: existingError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (existing) {
      const { data: settings, error: updateError } = await supabase
        .from("tracker_settings")
        .update(updates)
        .eq("tracker_id", trackerId)
        .select()
        .single();

      if (updateError) {
        console.error("Error updating tracker settings:", updateError);
        return new Response(JSON.stringify({ error: updateError.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      const response = { ...settings };
      if (response.ai_api_key) {
        (response as Record<string, unknown>).ai_api_key = "••••••••";
      }

      return new Response(JSON.stringify({ settings: response }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: settings, error: insertError } = await supabase
      .from("tracker_settings")
      .insert({ tracker_id: trackerId, ...updates })
      .select()
      .single();

    if (insertError) {
      console.error("Error creating tracker settings:", insertError);
      return new Response(JSON.stringify({ error: insertError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const response = { ...settings };
    if (response.ai_api_key) {
      (response as Record<string, unknown>).ai_api_key = "••••••••";
    }

    return new Response(JSON.stringify({ settings: response }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error updating tracker settings:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
