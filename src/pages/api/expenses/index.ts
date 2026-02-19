/**
 * Expenses API Endpoint
 *
 * GET  /api/expenses - List all expenses for the authenticated user
 * POST /api/expenses - Create a new expense (one-time or recurring)
 *
 * All Supabase calls are made server-side using the verified authenticated user.
 * RLS policies enforce data isolation at the database level.
 */

import type { APIRoute } from "astro";
import type { TablesInsert } from "@/lib/database.types";

export const GET: APIRoute = async ({ locals, url }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");

  let query = supabase.from("expenses").select("*");

  if (startDate || endDate) {
    // One-time expenses: filter by expense_date
    // Recurring expenses: active if start_date <= endDate AND (end_date is null OR end_date >= startDate)
    // We fetch both and let the query handle it via OR conditions
    // For simplicity, we apply filters per type: fetch one-time + recurring separately, then merge
    let oneTimeQuery = supabase
      .from("expenses")
      .select("*")
      .eq("is_recurring", false);

    if (startDate) oneTimeQuery = oneTimeQuery.gte("expense_date", startDate);
    if (endDate) oneTimeQuery = oneTimeQuery.lte("expense_date", endDate);

    let recurringQuery = supabase
      .from("expenses")
      .select("*")
      .eq("is_recurring", true);

    if (endDate) recurringQuery = recurringQuery.lte("start_date", endDate);
    if (startDate) recurringQuery = recurringQuery.or(`end_date.is.null,end_date.gte.${startDate}`);

    const [oneTimeResult, recurringResult] = await Promise.all([
      oneTimeQuery,
      recurringQuery,
    ]);

    if (oneTimeResult.error) {
      console.error("Error fetching one-time expenses:", oneTimeResult.error);
      return new Response(JSON.stringify({ error: oneTimeResult.error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (recurringResult.error) {
      console.error("Error fetching recurring expenses:", recurringResult.error);
      return new Response(JSON.stringify({ error: recurringResult.error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const combined = [
      ...(oneTimeResult.data ?? []),
      ...(recurringResult.data ?? []),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return new Response(JSON.stringify({ data: combined }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  query = query.order("created_at", { ascending: false });

  const { data, error } = await query;

  if (error) {
    console.error("Error fetching expenses:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const { supabase, user } = locals;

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

  // Validate required fields
  const { description, amount, category, is_recurring } = body;

  if (!description || typeof description !== "string" || description.trim() === "") {
    return new Response(
      JSON.stringify({ error: "Description is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const parsedAmount = Number(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return new Response(
      JSON.stringify({ error: "Amount must be a positive number" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const validCategories = [
    "food", "transport", "shopping", "bills", "entertainment", "health", "other",
  ];
  if (!category || !validCategories.includes(category as string)) {
    return new Response(
      JSON.stringify({ error: `Category must be one of: ${validCategories.join(", ")}` }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Build the insert payload with the authenticated user's ID
  const expense: TablesInsert<"expenses"> = {
    user_id: user.id,
    description: (description as string).trim(),
    amount: parsedAmount,
    category: category as string,
    is_recurring: Boolean(is_recurring),
  };

  if (is_recurring) {
    // Validate recurring fields
    const { frequency, start_date, end_date } = body;
    const validFrequencies = ["daily", "weekly", "monthly", "yearly"];

    if (!frequency || !validFrequencies.includes(frequency as string)) {
      return new Response(
        JSON.stringify({ error: `Frequency must be one of: ${validFrequencies.join(", ")}` }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (!start_date || typeof start_date !== "string") {
      return new Response(
        JSON.stringify({ error: "Start date is required for recurring expenses" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    expense.frequency = frequency as string;
    expense.start_date = start_date as string;
    expense.end_date = end_date ? (end_date as string) : null;
  } else {
    // Validate one-time fields
    const { expense_date } = body;

    if (!expense_date || typeof expense_date !== "string") {
      return new Response(
        JSON.stringify({ error: "Date is required for one-time expenses" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    expense.expense_date = expense_date as string;
  }

  const { data, error } = await supabase
    .from("expenses")
    .insert(expense)
    .select()
    .single();

  if (error) {
    console.error("Error creating expense:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ data }), {
    status: 201,
    headers: { "Content-Type": "application/json" },
  });
};
