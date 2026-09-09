import type { APIRoute } from "astro";

import type { TablesInsert } from "@/lib/database.types";

export const GET: APIRoute = async ({ locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { data, error } = await supabase
      .from("trips")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching trips:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ trips: data }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in trips GET:", error);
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

  // Get current tracker from cookie
  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

  if (!trackerId) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { title, description, cover_photo_url, start_date, end_date } = body;

  if (!title || typeof title !== "string" || title.trim() === "") {
    return new Response(JSON.stringify({ error: "Title is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const trip: TablesInsert<"trips"> = {
      user_id: user.id,
      tracker_id: trackerId,
      title: title.trim(),
      description: description ? (description as string).trim() : null,
      cover_photo_url: cover_photo_url ? (cover_photo_url as string).trim() : null,
      start_date: start_date ? (start_date as string) : null,
      end_date: end_date ? (end_date as string) : null,
    };

    const { data, error } = await supabase.from("trips").insert(trip).select().single();

    if (error) {
      console.error("Error creating trip:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ data }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in trips POST:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
