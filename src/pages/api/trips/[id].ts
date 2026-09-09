import type { APIRoute } from "astro";

import type { TablesUpdate } from "@/lib/database.types";

export const GET: APIRoute = async ({ params, locals }) => {
  const { supabase, user } = locals;
  const tripId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!tripId) {
    return new Response(JSON.stringify({ error: "Trip ID is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Get trip details
    const { data: trip, error: tripError } = await supabase
      .from("trips")
      .select("*")
      .eq("id", tripId)
      .eq("user_id", user.id)
      .single();

    if (tripError) {
      if (tripError.code === "PGRST116") {
        return new Response(JSON.stringify({ error: "Trip not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }
      console.error("Error fetching trip:", tripError);
      return new Response(JSON.stringify({ error: tripError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Get linked transactions
    const { data: transactions, error: transactionsError } = await supabase
      .from("trip_transactions")
      .select("*")
      .eq("trip_id", tripId);

    if (transactionsError) {
      console.error("Error fetching trip transactions:", transactionsError);
      return new Response(JSON.stringify({ error: transactionsError.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Fetch actual expense and income details
    const expenseIds = transactions
      .filter((t) => t.transaction_type === "expense")
      .map((t) => t.transaction_id);
    const incomeIds = transactions
      .filter((t) => t.transaction_type === "income")
      .map((t) => t.transaction_id);

    let expenses = [];
    let incomes = [];

    if (expenseIds.length > 0) {
      const { data: expenseData } = await supabase
        .from("expenses")
        .select("*")
        .in("id", expenseIds);
      expenses = expenseData || [];
    }

    if (incomeIds.length > 0) {
      const { data: incomeData } = await supabase.from("incomes").select("*").in("id", incomeIds);
      incomes = incomeData || [];
    }

    return new Response(
      JSON.stringify({
        trip,
        transactions,
        expenses,
        incomes,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error in trip GET:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  const { supabase, user } = locals;
  const tripId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!tripId) {
    return new Response(JSON.stringify({ error: "Trip ID is required" }), {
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

  try {
    const update: TablesUpdate<"trips"> = {};

    if (title !== undefined) {
      if (typeof title !== "string" || title.trim() === "") {
        return new Response(JSON.stringify({ error: "Title cannot be empty" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      update.title = title.trim();
    }

    if (description !== undefined) {
      update.description = description ? (description as string).trim() : null;
    }

    if (cover_photo_url !== undefined) {
      update.cover_photo_url = cover_photo_url ? (cover_photo_url as string).trim() : null;
    }

    if (start_date !== undefined) {
      update.start_date = start_date ? (start_date as string) : null;
    }

    if (end_date !== undefined) {
      update.end_date = end_date ? (end_date as string) : null;
    }

    const { data, error } = await supabase
      .from("trips")
      .update(update)
      .eq("id", tripId)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) {
      if (error.code === "PGRST116") {
        return new Response(JSON.stringify({ error: "Trip not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }
      console.error("Error updating trip:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in trip PATCH:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  const { supabase, user } = locals;
  const tripId = params.id;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!tripId) {
    return new Response(JSON.stringify({ error: "Trip ID is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { error } = await supabase.from("trips").delete().eq("id", tripId).eq("user_id", user.id);

    if (error) {
      console.error("Error deleting trip:", error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in trip DELETE:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
