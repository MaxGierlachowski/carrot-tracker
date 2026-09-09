import type { APIRoute } from "astro";

import { addCategoryTypeIfNeeded, defaultCategoryEmojis } from "../../lib/category-types";

const defaultExpenseCategories = [
  "food",
  "transport",
  "shopping",
  "bills",
  "entertainment",
  "health",
  "other",
];
const defaultIncomeCategories = [
  "salary",
  "freelance",
  "investment",
  "rental",
  "business",
  "gift",
  "refund",
  "other",
];

function getDefaultCategories(trackerId: number, type?: string | null) {
  const now = new Date().toISOString();
  const all = [
    ...defaultExpenseCategories.map((name) => ({
      id: 0,
      tracker_id: trackerId,
      name,
      type: "expense" as const,
      emoji: defaultCategoryEmojis[name] || "📌",
      created_at: now,
      updated_at: now,
    })),
    ...defaultIncomeCategories.map((name) => ({
      id: 0,
      tracker_id: trackerId,
      name,
      type: "income" as const,
      emoji: defaultCategoryEmojis[name] || "📌",
      created_at: now,
      updated_at: now,
    })),
  ];
  if (type === "expense" || type === "income") {
    return all.filter((c) => c.type === type);
  }
  return all;
}

export const GET: APIRoute = async ({ locals, url, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

  if (!trackerId) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const type = url.searchParams.get("type");

  try {
    let query = supabase.from("categories").select("*").eq("tracker_id", trackerId).order("name");

    if (type && (type === "expense" || type === "income")) {
      query = query.eq("type", type);
    }

    const { data, error } = await query;

    if (error) {
      console.warn("Error fetching categories, using defaults:", error.message);
      const defaults = addCategoryTypeIfNeeded(
        getDefaultCategories(trackerId, type),
        type,
        trackerId,
      );
      return new Response(JSON.stringify({ data: defaults }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    let categories = data ?? [];
    if (categories.length === 0) {
      categories = getDefaultCategories(trackerId, type);
    }
    categories = addCategoryTypeIfNeeded(categories, type, trackerId);

    return new Response(JSON.stringify({ data: categories }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.warn("Exception fetching categories, using defaults:", error);
    const defaults = addCategoryTypeIfNeeded(
      getDefaultCategories(trackerId, type),
      type,
      trackerId,
    );
    return new Response(JSON.stringify({ data: defaults }), {
      status: 200,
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

  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

  if (!trackerId) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { name: string; type: string; emoji?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!body.name || typeof body.name !== "string" || body.name.trim() === "") {
    return new Response(JSON.stringify({ error: "Category name is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!body.type || !["expense", "income"].includes(body.type)) {
    return new Response(JSON.stringify({ error: "Type must be 'expense' or 'income'" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const name = body.name.trim();

  try {
    const { data: existing } = await supabase
      .from("categories")
      .select("*")
      .eq("tracker_id", trackerId)
      .eq("type", body.type)
      .ilike("name", name)
      .limit(1);

    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ data: existing[0] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data, error } = await supabase
      .from("categories")
      .insert({
        tracker_id: trackerId,
        name,
        type: body.type,
        emoji: body.emoji || "📌",
      })
      .select()
      .single();

    if (error) {
      console.error("Error creating category:", error);
      if (error.code === "23505") {
        return new Response(JSON.stringify({ error: "A category with that name already exists" }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        });
      }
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
    console.error("Error in categories POST:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
