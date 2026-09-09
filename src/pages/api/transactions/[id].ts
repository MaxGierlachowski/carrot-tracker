import type { APIRoute } from "astro";

import { recordUserCorrection } from "@/lib/ai/categorize";
import type { TablesUpdate } from "@/lib/database.types";

interface Transaction {
  id: number;
  type: "expense" | "income";
  amount: number;
  description: string;
  category: string;
  transaction_date: string;
  recurring_id: number | null;
  account_id: number | null;
  created_at: string;
  updated_at: string;
}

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
    return new Response(JSON.stringify({ error: "Invalid transaction ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Try to fetch as expense first
    const { data: expense, error: expenseError } = await supabase
      .from("expenses")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (expense && !expenseError) {
      const transaction: Transaction = {
        id: expense.id,
        type: "expense" as const,
        amount: -expense.amount,
        description: expense.description,
        category: expense.category,
        transaction_date: expense.expense_date,
        recurring_id: expense.recurring_expense_id,
        account_id: expense.account_id,
        created_at: expense.created_at,
        updated_at: expense.updated_at,
      };
      return new Response(JSON.stringify({ data: transaction }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Try to fetch as income
    const { data: income, error: incomeError } = await supabase
      .from("incomes")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (income && !incomeError) {
      const transaction: Transaction = {
        id: income.id,
        type: "income" as const,
        amount: income.amount,
        description: income.description,
        category: income.category,
        transaction_date: income.income_date,
        recurring_id: income.recurring_income_id,
        account_id: income.account_id,
        created_at: income.created_at,
        updated_at: income.updated_at,
      };
      return new Response(JSON.stringify({ data: transaction }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Transaction not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching transaction:", error);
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

// PATCH - Partial update (preferred method)
export const PATCH: APIRoute = async ({ params, locals, request }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const id = Number(params.id);
  if (isNaN(id)) {
    return new Response(JSON.stringify({ error: "Invalid transaction ID" }), {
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

  const { description, amount, transaction_date, category, account_id } = body;

  try {
    // Try to find as expense first
    const { data: existingExpense } = await supabase
      .from("expenses")
      .select("id, tracker_id, amount, description, expense_date, category, account_id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (existingExpense) {
      // Build update object with only provided fields
      const updateData: TablesUpdate<"expenses"> = {};

      if (description !== undefined) {
        if (typeof description !== "string" || description.trim() === "") {
          return new Response(JSON.stringify({ error: "Description cannot be empty" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.description = description.trim();
      }

      if (amount !== undefined) {
        const parsedAmount = Number(amount);
        if (isNaN(parsedAmount) || parsedAmount === 0) {
          return new Response(JSON.stringify({ error: "Valid non-zero amount is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.amount = Math.abs(parsedAmount);
      }

      if (transaction_date !== undefined) {
        if (typeof transaction_date !== "string" || transaction_date === "") {
          return new Response(JSON.stringify({ error: "Transaction date is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.expense_date = transaction_date;
      }

      if (category !== undefined) {
        if (typeof category !== "string" || category === "") {
          return new Response(JSON.stringify({ error: "Category is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.category = category;
        updateData.category_source = "manual";
      }

      if (account_id !== undefined) {
        updateData.account_id = account_id === null ? null : Number(account_id);
      }

      const { data, error } = await supabase
        .from("expenses")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      if (category !== undefined && category !== existingExpense.category) {
        try {
          await recordUserCorrection(
            supabase,
            existingExpense.tracker_id,
            "expense",
            existingExpense.id,
            category,
          );
        } catch (err) {
          console.warn(
            "Failed to record user correction for expense:",
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      const transaction: Transaction = {
        id: data.id,
        type: "expense" as const,
        amount: -data.amount,
        description: data.description,
        category: data.category,
        transaction_date: data.expense_date,
        recurring_id: data.recurring_expense_id,
        account_id: data.account_id,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      return new Response(JSON.stringify({ data: transaction }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Try to find as income
    const { data: existingIncome } = await supabase
      .from("incomes")
      .select("id, tracker_id, amount, description, income_date, category, account_id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (existingIncome) {
      // Build update object with only provided fields
      const updateData: TablesUpdate<"incomes"> = {};

      if (description !== undefined) {
        if (typeof description !== "string" || description.trim() === "") {
          return new Response(JSON.stringify({ error: "Description cannot be empty" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.description = description.trim();
      }

      if (amount !== undefined) {
        const parsedAmount = Number(amount);
        if (isNaN(parsedAmount) || parsedAmount === 0) {
          return new Response(JSON.stringify({ error: "Valid non-zero amount is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.amount = Math.abs(parsedAmount);
      }

      if (transaction_date !== undefined) {
        if (typeof transaction_date !== "string" || transaction_date === "") {
          return new Response(JSON.stringify({ error: "Transaction date is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.income_date = transaction_date;
      }

      if (category !== undefined) {
        if (typeof category !== "string" || category === "") {
          return new Response(JSON.stringify({ error: "Category is required" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        updateData.category = category;
        updateData.category_source = "manual";
      }

      if (account_id !== undefined) {
        updateData.account_id = account_id === null ? null : Number(account_id);
      }

      const { data, error } = await supabase
        .from("incomes")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      if (category !== undefined && category !== existingIncome.category) {
        try {
          await recordUserCorrection(
            supabase,
            existingIncome.tracker_id,
            "income",
            existingIncome.id,
            category,
          );
        } catch (err) {
          console.warn(
            "Failed to record user correction for income:",
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      const transaction: Transaction = {
        id: data.id,
        type: "income" as const,
        amount: data.amount,
        description: data.description,
        category: data.category,
        transaction_date: data.income_date,
        recurring_id: data.recurring_income_id,
        account_id: data.account_id,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      return new Response(JSON.stringify({ data: transaction }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Transaction not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error updating transaction:", error);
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

// PUT - Full update (backward compatibility)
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
    return new Response(JSON.stringify({ error: "Invalid transaction ID" }), {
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

  const { description, amount, transaction_date, type, account_id, category } = body;

  // Validation
  if (!description || typeof description !== "string" || description.trim() === "") {
    return new Response(JSON.stringify({ error: "Description is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsedAmount = Number(amount);
  if (isNaN(parsedAmount) || parsedAmount === 0) {
    return new Response(JSON.stringify({ error: "Valid non-zero amount is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!transaction_date || typeof transaction_date !== "string") {
    return new Response(JSON.stringify({ error: "Transaction date is required" }), {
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

  if (!category || typeof category !== "string" || category === "") {
    return new Response(JSON.stringify({ error: "Category is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    if (type === "expense") {
      // Check if expense exists and belongs to user
      const { data: existing } = await supabase
        .from("expenses")
        .select("id, tracker_id, category")
        .eq("id", id)
        .eq("user_id", user.id)
        .single();

      if (!existing) {
        return new Response(JSON.stringify({ error: "Expense not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const updateData: TablesUpdate<"expenses"> = {
        description: description.trim(),
        amount: Math.abs(parsedAmount),
        expense_date: transaction_date,
        category,
        account_id: account_id ? Number(account_id) : null,
      };

      if (category !== existing.category) {
        updateData.category_source = "manual";
      }

      const { data, error } = await supabase
        .from("expenses")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      if (category !== undefined && category !== existing.category) {
        try {
          await recordUserCorrection(
            supabase,
            existing.tracker_id,
            "expense",
            existing.id,
            category,
          );
        } catch {
          // Correction logging is best-effort; don't fail the transaction update
        }
      }

      const transaction: Transaction = {
        id: data.id,
        type: "expense" as const,
        amount: -data.amount,
        description: data.description,
        category: data.category,
        transaction_date: data.expense_date,
        recurring_id: data.recurring_expense_id,
        account_id: data.account_id,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      return new Response(JSON.stringify({ data: transaction }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } else {
      // Check if income exists and belongs to user
      const { data: existing } = await supabase
        .from("incomes")
        .select("id, tracker_id, category")
        .eq("id", id)
        .eq("user_id", user.id)
        .single();

      if (!existing) {
        return new Response(JSON.stringify({ error: "Income not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      const updateData: TablesUpdate<"incomes"> = {
        description: description.trim(),
        amount: Math.abs(parsedAmount),
        income_date: transaction_date,
        category,
        account_id: account_id ? Number(account_id) : null,
      };

      if (category !== existing.category) {
        updateData.category_source = "manual";
      }

      const { data, error } = await supabase
        .from("incomes")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;

      if (category !== undefined && category !== existing.category) {
        try {
          await recordUserCorrection(
            supabase,
            existing.tracker_id,
            "income",
            existing.id,
            category,
          );
        } catch {
          // Correction logging is best-effort; don't fail the transaction update
        }
      }

      const transaction: Transaction = {
        id: data.id,
        type: "income" as const,
        amount: data.amount,
        description: data.description,
        category: data.category,
        transaction_date: data.income_date,
        recurring_id: data.recurring_income_id,
        account_id: data.account_id,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      return new Response(JSON.stringify({ data: transaction }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch (error) {
    console.error("Error updating transaction:", error);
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
    return new Response(JSON.stringify({ error: "Invalid transaction ID" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Try to delete as expense first
    const { data: expense } = await supabase
      .from("expenses")
      .select("id, recurring_expense_id, expense_date")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (expense) {
      // If it's part of a recurring series, add to excluded dates
      if (expense.recurring_expense_id) {
        const { data: tmpl } = await supabase
          .from("recurring_expenses")
          .select("excluded_dates")
          .eq("id", expense.recurring_expense_id)
          .single();

        if (tmpl) {
          const excluded = Array.isArray(tmpl.excluded_dates)
            ? (tmpl.excluded_dates as string[])
            : [];
          excluded.push(expense.expense_date);

          await supabase
            .from("recurring_expenses")
            .update({ excluded_dates: excluded })
            .eq("id", expense.recurring_expense_id);
        }
      }

      const { error } = await supabase.from("expenses").delete().eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Try to delete as income
    const { data: income } = await supabase
      .from("incomes")
      .select("id, recurring_income_id, income_date")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (income) {
      // If it's part of a recurring series, add to excluded dates
      if (income.recurring_income_id) {
        const { data: tmpl } = await supabase
          .from("recurring_incomes")
          .select("excluded_dates")
          .eq("id", income.recurring_income_id)
          .single();

        if (tmpl) {
          const excluded = Array.isArray(tmpl.excluded_dates)
            ? (tmpl.excluded_dates as string[])
            : [];
          excluded.push(income.income_date);

          await supabase
            .from("recurring_incomes")
            .update({ excluded_dates: excluded })
            .eq("id", income.recurring_income_id);
        }
      }

      const { error } = await supabase.from("incomes").delete().eq("id", id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Transaction not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error deleting transaction:", error);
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
