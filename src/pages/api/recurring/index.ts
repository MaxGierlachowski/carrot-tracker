import type { APIRoute } from "astro";

import type { TablesInsert } from "@/lib/database.types";

// GET /api/recurring - List all series
export const GET: APIRoute = async ({ locals, url }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const type = url.searchParams.get("type"); // 'expense' or 'income'

  try {
    const result: {
      expenses: unknown[];
      incomes: unknown[];
    } = { expenses: [], incomes: [] };

    if (!type || type === "expense") {
      const { data: expenseSeries, error: expenseError } = await supabase
        .from("recurring_expenses")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (expenseError) throw expenseError;

      result.expenses = (expenseSeries || []).map((series) => ({
        ...series,
        type: "expense",
      }));
    }

    if (!type || type === "income") {
      const { data: incomeSeries, error: incomeError } = await supabase
        .from("recurring_incomes")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (incomeError) throw incomeError;

      result.incomes = (incomeSeries || []).map((series) => ({
        ...series,
        type: "income",
      }));
    }

    return new Response(JSON.stringify({ data: result }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching recurring series:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
};

// POST /api/recurring - Create series
export const POST: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  // Get current tracker from cookie as fallback
  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerIdFromCookie = currentTrackerIdCookie
    ? parseInt(currentTrackerIdCookie.value, 10)
    : null;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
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

  const {
    name,
    amount,
    type,
    frequency,
    start_date,
    end_date,
    transaction_ids,
    category,
    tracker_id,
    account_id,
  } = body;

  // Use tracker_id from body if valid, otherwise fall back to cookie
  const effectiveTrackerId =
    typeof tracker_id === "number" && tracker_id > 0 ? tracker_id : trackerIdFromCookie;

  // Validation
  if (!name || typeof name !== "string" || name.trim() === "") {
    return new Response(JSON.stringify({ error: "Name is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsedAmount = Number(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return new Response(JSON.stringify({ error: "Valid positive amount is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!type || !["expense", "income"].includes(type as string)) {
    return new Response(JSON.stringify({ error: "Type must be 'expense' or 'income'" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const validFrequencies = ["daily", "weekly", "monthly", "yearly"];
  if (!frequency || !validFrequencies.includes(frequency as string)) {
    return new Response(
      JSON.stringify({ error: `Frequency must be one of: ${validFrequencies.join(", ")}` }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  if (!start_date || typeof start_date !== "string") {
    return new Response(JSON.stringify({ error: "Start date is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!effectiveTrackerId || typeof effectiveTrackerId !== "number") {
    return new Response(JSON.stringify({ error: "Tracker ID is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    if (type === "expense") {
      // Create recurring expense series
      const recurringData: TablesInsert<"recurring_expenses"> = {
        user_id: user.id,
        tracker_id: effectiveTrackerId,
        description: (name as string).trim(),
        amount: parsedAmount,
        category: (category as string) || "other",
        frequency: frequency as string,
        start_date: start_date as string,
        end_date: end_date ? (end_date as string) : null,
        account_id: account_id ? Number(account_id) : null,
        excluded_dates: [],
      };

      const { data: series, error: seriesError } = await supabase
        .from("recurring_expenses")
        .insert(recurringData)
        .select()
        .single();

      if (seriesError) throw seriesError;

      // Link transactions if provided
      if (transaction_ids && Array.isArray(transaction_ids) && transaction_ids.length > 0) {
        await supabase
          .from("expenses")
          .update({ recurring_expense_id: series.id })
          .in("id", transaction_ids)
          .eq("user_id", user.id);
      }

      return new Response(JSON.stringify({ data: { ...series, type: "expense" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    } else {
      // Create recurring income series
      const recurringData: TablesInsert<"recurring_incomes"> = {
        user_id: user.id,
        tracker_id: effectiveTrackerId,
        description: (name as string).trim(),
        amount: parsedAmount,
        category: (category as string) || "other",
        frequency: frequency as string,
        start_date: start_date as string,
        end_date: end_date ? (end_date as string) : null,
        account_id: account_id ? Number(account_id) : null,
        excluded_dates: [],
      };

      const { data: series, error: seriesError } = await supabase
        .from("recurring_incomes")
        .insert(recurringData)
        .select()
        .single();

      if (seriesError) throw seriesError;

      // Link transactions if provided
      if (transaction_ids && Array.isArray(transaction_ids) && transaction_ids.length > 0) {
        await supabase
          .from("incomes")
          .update({ recurring_income_id: series.id })
          .in("id", transaction_ids)
          .eq("user_id", user.id);
      }

      return new Response(JSON.stringify({ data: { ...series, type: "income" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    console.error("Error creating recurring series:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
};
