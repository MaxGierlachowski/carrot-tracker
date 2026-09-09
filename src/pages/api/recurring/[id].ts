import type { APIRoute } from "astro";

import type { TablesUpdate } from "@/lib/database.types";

// GET /api/recurring/:id - Get series with linked transactions
export const GET: APIRoute = async ({ params, locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const id = Number(params.id);
  if (isNaN(id)) {
    return new Response(JSON.stringify({ error: "Invalid series ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Try to fetch as recurring expense first
    const { data: expenseSeries, error: expenseError } = await supabase
      .from("recurring_expenses")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (expenseSeries && !expenseError) {
      // Fetch linked transactions
      const { data: transactions } = await supabase
        .from("expenses")
        .select(
          "id, description, amount, expense_date, category, account_id, created_at, updated_at",
        )
        .eq("recurring_expense_id", id)
        .order("expense_date", { ascending: false });

      return new Response(
        JSON.stringify({
          data: {
            ...expenseSeries,
            type: "expense",
            transactions: transactions || [],
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    // Try to fetch as recurring income
    const { data: incomeSeries, error: incomeError } = await supabase
      .from("recurring_incomes")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (incomeSeries && !incomeError) {
      // Fetch linked transactions
      const { data: transactions } = await supabase
        .from("incomes")
        .select(
          "id, description, amount, income_date, category, account_id, created_at, updated_at",
        )
        .eq("recurring_income_id", id)
        .order("income_date", { ascending: false });

      return new Response(
        JSON.stringify({
          data: {
            ...incomeSeries,
            type: "income",
            transactions: transactions || [],
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    }

    return new Response(JSON.stringify({ error: "Series not found" }), {
      status: 404,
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

// PUT /api/recurring/:id - Update series
export const PUT: APIRoute = async ({ params, locals, request }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const id = Number(params.id);
  if (isNaN(id)) {
    return new Response(JSON.stringify({ error: "Invalid series ID" }), {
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

  const { name, frequency, end_date, type } = body;

  try {
    if (type === "expense") {
      // Check if series exists and belongs to user
      const { data: existing } = await supabase
        .from("recurring_expenses")
        .select("id")
        .eq("id", id)
        .eq("user_id", user.id)
        .single();

      if (!existing) {
        return new Response(JSON.stringify({ error: "Series not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const updateData: TablesUpdate<"recurring_expenses"> = {};
      if (name !== undefined) updateData.description = (name as string).trim();
      if (frequency !== undefined) updateData.frequency = frequency as string;
      if (end_date !== undefined) updateData.end_date = end_date as string | null;

      const { data, error } = await supabase
        .from("recurring_expenses")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ data: { ...data, type: "expense" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } else if (type === "income") {
      // Check if series exists and belongs to user
      const { data: existing } = await supabase
        .from("recurring_incomes")
        .select("id")
        .eq("id", id)
        .eq("user_id", user.id)
        .single();

      if (!existing) {
        return new Response(JSON.stringify({ error: "Series not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const updateData: TablesUpdate<"recurring_incomes"> = {};
      if (name !== undefined) updateData.description = (name as string).trim();
      if (frequency !== undefined) updateData.frequency = frequency as string;
      if (end_date !== undefined) updateData.end_date = end_date as string | null;

      const { data, error } = await supabase
        .from("recurring_incomes")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ data: { ...data, type: "income" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } else {
      return new Response(JSON.stringify({ error: "Type must be 'expense' or 'income'" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    console.error("Error updating recurring series:", error);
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

// DELETE /api/recurring/:id - Delete series and unlink transactions
export const DELETE: APIRoute = async ({ params, locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const id = Number(params.id);
  if (isNaN(id)) {
    return new Response(JSON.stringify({ error: "Invalid series ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Try to delete as recurring expense first
    const { data: expenseSeries } = await supabase
      .from("recurring_expenses")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (expenseSeries) {
      // Unlink all transactions first
      await supabase
        .from("expenses")
        .update({ recurring_expense_id: null })
        .eq("recurring_expense_id", id);

      // Delete the series
      const { error } = await supabase.from("recurring_expenses").delete().eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Try to delete as recurring income
    const { data: incomeSeries } = await supabase
      .from("recurring_incomes")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (incomeSeries) {
      // Unlink all transactions first
      await supabase
        .from("incomes")
        .update({ recurring_income_id: null })
        .eq("recurring_income_id", id);

      // Delete the series
      const { error } = await supabase.from("recurring_incomes").delete().eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Series not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error deleting recurring series:", error);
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
