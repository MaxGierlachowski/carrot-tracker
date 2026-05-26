import type { APIRoute } from "astro";
import { materializeExpenses } from "@/lib/recurring";
import { detectTransfers } from "@/lib/transfer-detection";

const CATEGORY_LABELS: Record<string, string> = {
  food: "Food & Dining",
  transport: "Transportation",
  shopping: "Shopping",
  bills: "Bills & Utilities",
  entertainment: "Entertainment",
  health: "Health & Fitness",
  other: "Other",
};

interface CategoryBreakdownItem {
  category: string;
  label: string;
  amount: number;
  percentage: number;
}

interface CategoryBreakdownResponse {
  data: {
    items: CategoryBreakdownItem[];
    totalSpent: number;
  };
}

export const GET: APIRoute = async ({ locals, url, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const startDateParam = url.searchParams.get("startDate");
  const endDateParam = url.searchParams.get("endDate");
  const accountIdParam = url.searchParams.get("accountId");

  const hasDateFilter = startDateParam && endDateParam;
  const hasAccountFilter = accountIdParam && accountIdParam !== "null";

  try {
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

    if (hasDateFilter) {
      await materializeExpenses(supabase, user.id, startDateParam, endDateParam);
    }

    let query = supabase
      .from("expenses")
      .select("category, amount, expense_date, description, account_id, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId);

    if (hasDateFilter) {
      query = query
        .gte("expense_date", startDateParam)
        .lte("expense_date", endDateParam);
    }

    if (hasAccountFilter) {
      query = query.eq("account_id", parseInt(accountIdParam, 10));
    }

    const { data, error } = await query;

    if (error) throw error;

    let removedExpenseIds = new Set<number>();

    if (!hasAccountFilter) {
      const { data: accounts } = await supabase
        .from("accounts")
        .select("id, name")
        .eq("tracker_id", trackerId);

      if (accounts && accounts.length > 1) {
        const leanExpenses = (data ?? []).map((e) => ({
          id: e.id,
          amount: e.amount,
          date: e.expense_date,
          description: e.description,
          account_id: e.account_id,
          category: e.category,
        }));

        const leanIncomes = [] as {
          id: number;
          amount: number;
          date: string;
          description: string;
          account_id: number | null;
          category: string;
        }[];

        const result = await detectTransfers(
          supabase,
          trackerId,
          leanExpenses,
          leanIncomes,
          accounts as { id: number; name: string }[],
        );

        removedExpenseIds = result.removedExpenseIds;
      }
    }

    const categoryTotals = new Map<string, number>();
    for (const row of data ?? []) {
      if (removedExpenseIds.has(row.id)) continue;
      const current = categoryTotals.get(row.category) ?? 0;
      categoryTotals.set(row.category, current + Number(row.amount));
    }

    const totalSpent = Array.from(categoryTotals.values()).reduce(
      (sum, amount) => sum + amount, 0,
    );

    const items: CategoryBreakdownItem[] = Array.from(categoryTotals.entries())
      .map(([category, amount]) => ({
        category,
        label: CATEGORY_LABELS[category] ?? category,
        amount,
        percentage: totalSpent > 0
          ? Math.round((amount / totalSpent) * 1000) / 10
          : 0,
      }))
      .sort((a, b) => {
        if (a.category === "other") return 1;
        if (b.category === "other") return -1;
        return b.amount - a.amount;
      });

    const response: CategoryBreakdownResponse = {
      data: { items, totalSpent },
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching category breakdown:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
