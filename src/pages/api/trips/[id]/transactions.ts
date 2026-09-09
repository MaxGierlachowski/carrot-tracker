import type { APIRoute } from "astro";

import type { TablesInsert } from "@/lib/database.types";

export const POST: APIRoute = async ({ params, request, locals }) => {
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

  const { transaction_type, transaction_id } = body;

  if (!transaction_type || !["expense", "income"].includes(transaction_type as string)) {
    return new Response(
      JSON.stringify({ error: "Transaction type must be 'expense' or 'income'" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  if (!transaction_id || typeof transaction_id !== "number") {
    return new Response(
      JSON.stringify({ error: "Transaction ID is required and must be a number" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  try {
    // Verify the trip belongs to the user
    const { data: trip, error: tripError } = await supabase
      .from("trips")
      .select("id")
      .eq("id", tripId)
      .eq("user_id", user.id)
      .single();

    if (tripError || !trip) {
      return new Response(JSON.stringify({ error: "Trip not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Link the transaction
    const link: TablesInsert<"trip_transactions"> = {
      trip_id: parseInt(tripId, 10),
      transaction_type: transaction_type as string,
      transaction_id: transaction_id as number,
    };

    const { data, error } = await supabase.from("trip_transactions").insert(link).select().single();

    if (error) {
      if (error.code === "23505") {
        return new Response(
          JSON.stringify({ error: "Transaction is already linked to this trip" }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      console.error("Error linking transaction:", error);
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
    console.error("Error in trip transactions POST:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params, request, locals }) => {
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

  const { transaction_type, transaction_id } = body;

  if (!transaction_type || !["expense", "income"].includes(transaction_type as string)) {
    return new Response(
      JSON.stringify({ error: "Transaction type must be 'expense' or 'income'" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  if (!transaction_id || typeof transaction_id !== "number") {
    return new Response(
      JSON.stringify({ error: "Transaction ID is required and must be a number" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  try {
    // Verify the trip belongs to the user
    const { data: trip, error: tripError } = await supabase
      .from("trips")
      .select("id")
      .eq("id", tripId)
      .eq("user_id", user.id)
      .single();

    if (tripError || !trip) {
      return new Response(JSON.stringify({ error: "Trip not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Unlink the transaction
    const { error } = await supabase
      .from("trip_transactions")
      .delete()
      .eq("trip_id", parseInt(tripId, 10))
      .eq("transaction_type", transaction_type as string)
      .eq("transaction_id", transaction_id as number);

    if (error) {
      console.error("Error unlinking transaction:", error);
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
    console.error("Error in trip transactions DELETE:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
