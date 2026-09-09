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

function tokenizeForSearch(desc: string): string[] {
  return desc.toLowerCase().trim().replace(/\s+/g, " ").split(/\s+/).filter(Boolean);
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

  const { query, type, trackerId, excludeIds } = body as {
    query?: string;
    type?: "expense" | "income";
    trackerId?: number;
    excludeIds?: number[];
  };

  if (!query || typeof query !== "string" || query.trim().length === 0) {
    return new Response(JSON.stringify({ error: "Search query is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!trackerId || typeof trackerId !== "number") {
    return new Response(JSON.stringify({ error: "trackerId is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const searchType = type || "expense";

  try {
    const allResults: Transaction[] = [];

    // Try exact amount match first
    const amountMatch = query.trim().match(/^[+-]?\d+(?:[.,]\d{1,2})?$/);
    if (amountMatch) {
      const amount = parseFloat(query.trim().replace(",", "."));
      const exactAmountQuery = supabase
        .from(searchType === "expense" ? "expenses" : "incomes")
        .select("*")
        .eq("tracker_id", trackerId)
        .eq("amount", amount);

      const { data: amountResults } = await exactAmountQuery;
      if (amountResults) {
        for (const row of amountResults) {
          const id = row.id as number;
          if (excludeIds?.includes(id)) continue;
          allResults.push({
            id,
            type: searchType,
            amount: Number(row.amount),
            description: row.description as string,
            category: row.category as string,
            transaction_date:
              searchType === "expense" ? (row.expense_date as string) : (row.income_date as string),
            recurring_id:
              searchType === "expense"
                ? (row.recurring_expense_id as number | null)
                : (row.recurring_income_id as number | null),
            account_id: row.account_id as number | null,
          });
        }
      }
    }

    // Try description match
    const tokens = tokenizeForSearch(query);
    if (tokens.length > 0) {
      let descQuery = supabase
        .from(searchType === "expense" ? "expenses" : "incomes")
        .select("*")
        .eq("tracker_id", trackerId);

      if (excludeIds && excludeIds.length > 0) {
        descQuery = descQuery.not("id", "in", `(${excludeIds.join(",")})`);
      }

      for (const token of tokens) {
        descQuery = descQuery.ilike("description", `%${token}%`);
      }

      const { data: descResults } = await descQuery;
      if (descResults) {
        const seenIds = new Set(allResults.map((t) => t.id));
        for (const row of descResults) {
          const id = row.id as number;
          if (seenIds.has(id)) continue;
          allResults.push({
            id,
            type: searchType,
            amount: Number(row.amount),
            description: row.description as string,
            category: row.category as string,
            transaction_date:
              searchType === "expense" ? (row.expense_date as string) : (row.income_date as string),
            recurring_id:
              searchType === "expense"
                ? (row.recurring_expense_id as number | null)
                : (row.recurring_income_id as number | null),
            account_id: row.account_id as number | null,
          });
        }
      }
    }

    allResults.sort(
      (a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime(),
    );

    return new Response(
      JSON.stringify({
        data: allResults.slice(0, 50),
        totalFound: allResults.length,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error searching transactions:", error);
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
