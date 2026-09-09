import type { APIRoute } from "astro";

interface Transaction {
  id: number;
  type: "expense" | "income";
  amount: number;
  description: string;
  category: string;
  transaction_date: string;
  recurring_id: number | null;
  account_id: number | null;
}

function normalizeForDb(desc: string): string {
  return desc.toLowerCase().trim().replace(/\s+/g, " ");
}

function tokenizeForSearch(desc: string): string[] {
  return normalizeForDb(desc).split(/\s+/).filter(Boolean);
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

  const { transactionId } = body;

  if (!transactionId || typeof transactionId !== "number") {
    return new Response(JSON.stringify({ error: "transactionId is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Find source transaction and its tracker_id
    const sourceRows = await Promise.all([
      supabase.from("expenses").select("*").eq("id", transactionId).single(),
      supabase.from("incomes").select("*").eq("id", transactionId).single(),
    ]);

    let sourceTransaction: Transaction | null = null;
    let trackerId: number | null = null;

    for (const { data } of sourceRows) {
      if (data) {
        const expenseData = data as Record<string, unknown>;
        if ("expense_date" in expenseData) {
          sourceTransaction = {
            id: expenseData.id as number,
            type: "expense",
            amount: Number(expenseData.amount),
            description: expenseData.description as string,
            category: expenseData.category as string,
            transaction_date: expenseData.expense_date as string,
            recurring_id: (expenseData.recurring_expense_id as number | null) ?? null,
            account_id: (expenseData.account_id as number | null) ?? null,
          };
          trackerId = expenseData.tracker_id as number;
        }
      }
    }

    if (!sourceTransaction) {
      return new Response(JSON.stringify({ error: "Transaction not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const tokens = tokenizeForSearch(sourceTransaction.description);

    const similarTransactions: Transaction[] = [];

    if (sourceTransaction.type === "expense") {
      let query = supabase
        .from("expenses")
        .select("*")
        .neq("id", transactionId)
        .eq("amount", Math.abs(sourceTransaction.amount));

      if (trackerId) {
        query = query.eq("tracker_id", trackerId);
      }

      for (const token of tokens) {
        query = query.ilike("description", `%${token}%`);
      }

      const { data: expenses } = await query;

      if (expenses) {
        for (const exp of expenses) {
          if (exp.recurring_expense_id) continue;
          similarTransactions.push({
            id: exp.id,
            type: "expense",
            amount: Number(exp.amount),
            description: exp.description,
            category: exp.category,
            transaction_date: exp.expense_date,
            recurring_id: exp.recurring_expense_id,
            account_id: exp.account_id,
          });
        }
      }
    } else {
      let query = supabase
        .from("incomes")
        .select("*")
        .neq("id", transactionId)
        .eq("amount", Math.abs(sourceTransaction.amount));

      if (trackerId) {
        query = query.eq("tracker_id", trackerId);
      }

      for (const token of tokens) {
        query = query.ilike("description", `%${token}%`);
      }

      const { data: incomes } = await query;

      if (incomes) {
        for (const inc of incomes) {
          if (inc.recurring_income_id) continue;
          similarTransactions.push({
            id: inc.id,
            type: "income",
            amount: Number(inc.amount),
            description: inc.description,
            category: inc.category,
            transaction_date: inc.income_date,
            recurring_id: inc.recurring_income_id,
            account_id: inc.account_id,
          });
        }
      }
    }

    similarTransactions.sort(
      (a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime(),
    );

    return new Response(
      JSON.stringify({
        data: {
          source: sourceTransaction,
          similar: similarTransactions,
          totalFound: similarTransactions.length,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error detecting similar transactions:", error);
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
