import type { APIRoute } from "astro";

import type { TablesInsert } from "@/lib/database.types";

type Frequency = "daily" | "weekly" | "monthly" | "yearly";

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

  const { name, amount, type, frequency, startDate, endDate, transactionIds, accountId, category } =
    body;

  // Validation
  if (!name || typeof name !== "string" || name.trim() === "") {
    return new Response(JSON.stringify({ error: "Name is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsedAmount = Number(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return new Response(JSON.stringify({ error: "Amount must be a positive number" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!type || (type !== "expense" && type !== "income")) {
    return new Response(JSON.stringify({ error: "Type must be 'expense' or 'income'" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const validFrequencies = ["daily", "weekly", "monthly", "yearly"];
  if (!frequency || !validFrequencies.includes(frequency as string)) {
    return new Response(
      JSON.stringify({ error: `Frequency must be one of: ${validFrequencies.join(", ")}` }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  if (!startDate || typeof startDate !== "string") {
    return new Response(JSON.stringify({ error: "Start date is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!Array.isArray(transactionIds) || transactionIds.length === 0) {
    return new Response(JSON.stringify({ error: "At least one transaction must be selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Validate all transactionIds are numbers
  if (!transactionIds.every((id) => typeof id === "number")) {
    return new Response(JSON.stringify({ error: "All transactionIds must be numbers" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Create the recurring series
    const recurringTable = type === "expense" ? "recurring_expenses" : "recurring_incomes";
    const recurring: TablesInsert<typeof recurringTable> = {
      user_id: user.id,
      tracker_id: trackerId,
      description: name.trim(),
      amount: parsedAmount,
      category: category || "other",
      frequency: frequency as Frequency,
      start_date: startDate,
      end_date: endDate || null,
      account_id: accountId || null,
    };

    const { data: seriesData, error: seriesError } = await supabase
      .from(recurringTable)
      .insert(recurring)
      .select()
      .single();

    if (seriesError || !seriesData) {
      console.error("Error creating recurring series:", seriesError);
      return new Response(
        JSON.stringify({ error: seriesError?.message || "Failed to create series" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    // Link transactions to the series
    const transactionTable = type === "expense" ? "expenses" : "incomes";
    const recurringIdField = type === "expense" ? "recurring_expense_id" : "recurring_income_id";

    const { error: updateError } = await supabase
      .from(transactionTable)
      .update({ [recurringIdField]: seriesData.id })
      .in("id", transactionIds)
      .eq("user_id", user.id);

    if (updateError) {
      console.error("Error linking transactions:", updateError);
      // Don't fail the whole operation, but log the error
    }

    return new Response(
      JSON.stringify({
        data: {
          series: seriesData,
          linkedCount: transactionIds.length,
        },
      }),
      {
        status: 201,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error converting to recurring:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
