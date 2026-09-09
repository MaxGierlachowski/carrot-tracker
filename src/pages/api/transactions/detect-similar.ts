import type { SupabaseClient } from "@supabase/supabase-js";
import type { APIRoute } from "astro";

import type { Database } from "@/lib/database.types";

interface Transaction {
  id: number;
  type: "expense" | "income";
  amount: number;
  description: string;
  transaction_date: string;
  category: string;
}

/**
 * Find similar transactions by description and amount
 * Uses case-insensitive description matching and exact amount matching
 */
async function findSimilarTransactions(
  supabase: SupabaseClient<Database>,
  userId: string,
  transactionId: number,
  transactionType: "expense" | "income",
): Promise<Transaction[]> {
  // First, get the reference transaction
  const table = transactionType === "expense" ? "expenses" : "incomes";
  const { data: refTransaction, error: refError } = await supabase
    .from(table)
    .select("id, description, amount, category")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .single();

  if (refError || !refTransaction) {
    throw new Error(`Failed to fetch reference transaction: ${refError?.message}`);
  }

  const normalizedDescription = refTransaction.description.toLowerCase().trim();

  // Find all transactions with same description and amount
  // Exclude the reference transaction itself
  const { data: similarExpenses, error: expError } = await supabase
    .from("expenses")
    .select("id, description, amount, expense_date, category")
    .eq("user_id", userId)
    .eq("amount", transactionType === "expense" ? refTransaction.amount : 0)
    .ilike("description", normalizedDescription)
    .neq("id", transactionId)
    .order("expense_date", { ascending: false });

  const { data: similarIncomes, error: incError } = await supabase
    .from("incomes")
    .select("id, description, amount, income_date, category")
    .eq("user_id", userId)
    .eq("amount", transactionType === "income" ? refTransaction.amount : 0)
    .ilike("description", normalizedDescription)
    .neq("id", transactionId)
    .order("income_date", { ascending: false });

  if (expError) {
    console.error("Error fetching similar expenses:", expError);
  }
  if (incError) {
    console.error("Error fetching similar incomes:", incError);
  }

  const results: Transaction[] = [];

  if (transactionType === "expense" && similarExpenses) {
    results.push(
      ...similarExpenses.map((e) => ({
        id: e.id,
        type: "expense" as const,
        amount: e.amount,
        description: e.description,
        transaction_date: e.expense_date,
        category: e.category,
      })),
    );
  }

  if (transactionType === "income" && similarIncomes) {
    results.push(
      ...similarIncomes.map((i) => ({
        id: i.id,
        type: "income" as const,
        amount: i.amount,
        description: i.description,
        transaction_date: i.income_date,
        category: i.category,
      })),
    );
  }

  // Sort by date descending
  return results.sort(
    (a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime(),
  );
}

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

  const { transactionId, transactionType } = body;

  if (!transactionId || typeof transactionId !== "number") {
    return new Response(JSON.stringify({ error: "transactionId is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!transactionType || (transactionType !== "expense" && transactionType !== "income")) {
    return new Response(
      JSON.stringify({ error: "transactionType must be 'expense' or 'income'" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  try {
    const similarTransactions = await findSimilarTransactions(
      supabase,
      user.id,
      transactionId,
      transactionType as "expense" | "income",
    );

    return new Response(JSON.stringify({ data: similarTransactions }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error detecting similar transactions:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
