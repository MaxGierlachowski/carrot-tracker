/**
 * Incomes API Endpoint
 *
 * GET  /api/incomes - List all incomes for the authenticated user
 * POST /api/incomes - Create a new income (one-time or recurring)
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

  if (startDate || endDate) {
    let oneTimeQuery = supabase
      .from("incomes")
      .select("*")
      .eq("is_recurring", false);

    if (startDate) oneTimeQuery = oneTimeQuery.gte("income_date", startDate);
    if (endDate) oneTimeQuery = oneTimeQuery.lte("income_date", endDate);

    let recurringQuery = supabase
      .from("incomes")
      .select("*")
      .eq("is_recurring", true);

    if (endDate) recurringQuery = recurringQuery.lte("start_date", endDate);
    if (startDate) recurringQuery = recurringQuery.or(`end_date.is.null,end_date.gte.${startDate}`);

    const [oneTimeResult, recurringResult] = await Promise.all([
      oneTimeQuery,
      recurringQuery,
    ]);

    if (oneTimeResult.error) {
      console.error("Error fetching one-time incomes:", oneTimeResult.error);
      return new Response(JSON.stringify({ error: oneTimeResult.error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (recurringResult.error) {
      console.error("Error fetching recurring incomes:", recurringResult.error);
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

  const { data, error } = await supabase
    .from("incomes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching incomes:", error);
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
    "salary", "freelance", "investment", "rental", "business", "gift", "refund", "other",
  ];
  if (!category || !validCategories.includes(category as string)) {
    return new Response(
      JSON.stringify({ error: `Category must be one of: ${validCategories.join(", ")}` }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Build the insert payload with the authenticated user's ID
  const income: TablesInsert<"incomes"> = {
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
        JSON.stringify({ error: "Start date is required for recurring incomes" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    income.frequency = frequency as string;
    income.start_date = start_date as string;
    income.end_date = end_date ? (end_date as string) : null;
  } else {
    // Validate one-time fields
    const { income_date } = body;

    if (!income_date || typeof income_date !== "string") {
      return new Response(
        JSON.stringify({ error: "Date is required for one-time incomes" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    income.income_date = income_date as string;
  }

  const { data, error } = await supabase
    .from("incomes")
    .insert(income)
    .select()
    .single();

  if (error) {
    console.error("Error creating income:", error);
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
