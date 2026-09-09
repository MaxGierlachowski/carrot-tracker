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
    // Get all trackers the user has access to via memberships
    const { data: memberships, error: membershipsError } = await supabase
      .from("tracker_memberships")
      .select(
        `
        role,
        trackers:tracker_id (
          id,
          name
        )
      `,
      )
      .eq("user_id", user.id);

    if (membershipsError) {
      console.error("Error fetching memberships:", membershipsError);
      return new Response(JSON.stringify({ error: membershipsError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Format trackers with role info
    const trackers =
      memberships?.map((m) => ({
        id: m.trackers.id,
        name: m.trackers.name,
        role: m.role,
      })) || [];

    // Get current tracker from cookie
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    let currentTrackerId: number | null = currentTrackerIdCookie
      ? parseInt(currentTrackerIdCookie.value, 10)
      : null;

    // Validate current tracker is in user's list
    if (currentTrackerId && !trackers.some((t) => t.id === currentTrackerId)) {
      currentTrackerId = null;
    }

    // Default to first tracker if none set
    if (!currentTrackerId && trackers.length > 0) {
      currentTrackerId = trackers[0].id;
      cookies.set("current_tracker_id", String(currentTrackerId), {
        path: "/",
        httpOnly: true,
        secure: import.meta.env.PROD,
        sameSite: "strict",
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });
    }

    return new Response(
      JSON.stringify({
        trackers,
        currentTrackerId,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error in trackers GET:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
