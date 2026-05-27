import type { APIRoute } from "astro";
import { categorizeTransactions } from "@/lib/ai/categorize";

interface CategorizeRequestBody {
  transaction_ids: number[];
}

export const POST: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie
    ? parseInt(currentTrackerIdCookie.value, 10)
    : null;

  if (!trackerId || isNaN(trackerId)) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: CategorizeRequestBody;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { transaction_ids } = body;

  if (!Array.isArray(transaction_ids) || transaction_ids.length === 0) {
    return new Response(
      JSON.stringify({ error: "transaction_ids must be a non-empty array of numbers" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  for (const id of transaction_ids) {
    if (typeof id !== "number" || !Number.isFinite(id) || id < 1) {
      return new Response(
        JSON.stringify({ error: "All transaction_ids must be positive numbers" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  try {
    const results = await categorizeTransactions(
      supabase,
      user.id,
      trackerId,
      transaction_ids
    );

    const aiCount = results.filter((r) => r.source === "ai").length;
    const fallbackCount = results.filter((r) => r.source === "fallback").length;

    return new Response(
      JSON.stringify({
        data: results,
        meta: {
          total: results.length,
          ai_categorized: aiCount,
          fallback: fallbackCount,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Error in AI categorization endpoint:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
