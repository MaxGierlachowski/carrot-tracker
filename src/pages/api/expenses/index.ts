import type { APIRoute } from "astro";
import type { TablesInsert } from "@/lib/database.types";
import { materializeExpenses } from "@/lib/recurring";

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

  try {
    if (startDate && endDate) {
      await materializeExpenses(supabase, user.id, startDate, endDate);
    }

    let query = supabase.from("expenses").select(`
      *,
      merchant:merchants(id, name, domain, logo_url)
    `);

    if (startDate) query = query.gte("expense_date", startDate);
    if (endDate) query = query.lte("expense_date", endDate);

    query = query.order("expense_date", { ascending: false });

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
  } catch (error) {
    console.error("Error in expenses GET:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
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

  // Get current tracker from cookie
  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie
    ? parseInt(currentTrackerIdCookie.value, 10)
    : null;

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

  const { description, amount, category, is_recurring, account_id } = body;

  if (!description || typeof description !== "string" || description.trim() === "") {
    return new Response(
      JSON.stringify({ error: "Description is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const parsedAmount = Number(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return new Response(
      JSON.stringify({ error: "Amount must be a positive number" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const validCategories = [
    "food", "transport", "shopping", "bills", "entertainment", "health", "other",
  ];
  if (!category || !validCategories.includes(category as string)) {
    return new Response(
      JSON.stringify({ error: `Category must be one of: ${validCategories.join(", ")}` }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  try {
    if (is_recurring) {
      const { frequency, start_date, end_date } = body;
      const validFrequencies = ["daily", "weekly", "monthly", "yearly"];

      if (!frequency || !validFrequencies.includes(frequency as string)) {
        return new Response(
          JSON.stringify({ error: `Frequency must be one of: ${validFrequencies.join(", ")}` }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }

      if (!start_date || typeof start_date !== "string") {
        return new Response(
          JSON.stringify({ error: "Start date is required for recurring expenses" }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }

      const recurring: TablesInsert<"recurring_expenses"> = {
        user_id: user.id,
        tracker_id: trackerId,
        description: (description as string).trim(),
        amount: parsedAmount,
        category: category as string,
        frequency: frequency as string,
        start_date: start_date as string,
        end_date: end_date ? (end_date as string) : null,
        account_id: account_id ? (account_id as number) : null,
      };

      const { data, error } = await supabase
        .from("recurring_expenses")
        .insert(recurring)
        .select()
        .single();

      if (error) {
        console.error("Error creating recurring expense:", error);
        return new Response(JSON.stringify({ error: error.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ data }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { expense_date } = body;

    if (!expense_date || typeof expense_date !== "string") {
      return new Response(
        JSON.stringify({ error: "Date is required for one-time expenses" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const expense: TablesInsert<"expenses"> = {
      user_id: user.id,
      tracker_id: trackerId,
      description: (description as string).trim(),
      amount: parsedAmount,
      category: category as string,
      expense_date: expense_date as string,
      account_id: account_id ? (account_id as number) : null,
    };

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
  } catch (error) {
    console.error("Error in expenses POST:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
