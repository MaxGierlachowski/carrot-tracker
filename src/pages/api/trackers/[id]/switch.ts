import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ params, locals, cookies }) => {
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
    // Verify user has access to this tracker
    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("tracker_id")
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

    // Set the current tracker cookie
    cookies.set("current_tracker_id", String(trackerIdNum), {
      path: "/",
      httpOnly: true,
      secure: import.meta.env.PROD,
      sameSite: "strict",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return new Response(
      JSON.stringify({
        success: true,
        trackerId: trackerIdNum,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error switching tracker:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
