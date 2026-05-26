import type { APIRoute } from "astro";
import { materializeExpenses } from "@/lib/recurring";
import { detectTransfers } from "@/lib/transfer-detection";

interface CostDataPoint {
  date: string;
  amount: number;
}

interface CostCategoryData {
  expenses: CostDataPoint[];
  income: CostDataPoint[];
}

interface StatisticsResponse {
  data: {
    static: CostCategoryData;
    dynamic: CostCategoryData;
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
  const granularity = url.searchParams.get("granularity");

  if (!granularity || (granularity !== "days" && granularity !== "months")) {
    return new Response(
      JSON.stringify({
        error: "granularity is required and must be 'days' or 'months'",
      }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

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

    let staticExpensesQuery = supabase
      .from("expenses")
      .select("amount, expense_date, description, account_id, category, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId)
      .not("recurring_expense_id", "is", null);

    let dynamicExpensesQuery = supabase
      .from("expenses")
      .select("amount, expense_date, description, account_id, category, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId)
      .is("recurring_expense_id", null);

    let staticIncomeQuery = supabase
      .from("incomes")
      .select("amount, income_date, description, account_id, category, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId)
      .not("recurring_income_id", "is", null);

    let dynamicIncomeQuery = supabase
      .from("incomes")
      .select("amount, income_date, description, account_id, category, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId)
      .is("recurring_income_id", null);

    if (hasDateFilter) {
      staticExpensesQuery = staticExpensesQuery
        .gte("expense_date", startDateParam)
        .lte("expense_date", endDateParam);
      dynamicExpensesQuery = dynamicExpensesQuery
        .gte("expense_date", startDateParam)
        .lte("expense_date", endDateParam);
      staticIncomeQuery = staticIncomeQuery
        .gte("income_date", startDateParam)
        .lte("income_date", endDateParam);
      dynamicIncomeQuery = dynamicIncomeQuery
        .gte("income_date", startDateParam)
        .lte("income_date", endDateParam);
    }

    if (hasAccountFilter) {
      const accountId = parseInt(accountIdParam, 10);
      staticExpensesQuery = staticExpensesQuery.eq("account_id", accountId);
      dynamicExpensesQuery = dynamicExpensesQuery.eq("account_id", accountId);
      staticIncomeQuery = staticIncomeQuery.eq("account_id", accountId);
      dynamicIncomeQuery = dynamicIncomeQuery.eq("account_id", accountId);
    }

    const [
      staticExpensesResult,
      dynamicExpensesResult,
      staticIncomeResult,
      dynamicIncomeResult,
    ] = await Promise.all([
      staticExpensesQuery,
      dynamicExpensesQuery,
      staticIncomeQuery,
      dynamicIncomeQuery,
    ]);

    if (staticExpensesResult.error) throw staticExpensesResult.error;
    if (dynamicExpensesResult.error) throw dynamicExpensesResult.error;
    if (staticIncomeResult.error) throw staticIncomeResult.error;
    if (dynamicIncomeResult.error) throw dynamicIncomeResult.error;

    let removedExpenseIds = new Set<number>();
    let removedIncomeIds = new Set<number>();

    if (!hasAccountFilter) {
      const { data: accounts } = await supabase
        .from("accounts")
        .select("id, name")
        .eq("tracker_id", trackerId);

      if (accounts && accounts.length > 1) {
        const allExpenses = [
          ...(staticExpensesResult.data ?? []),
          ...(dynamicExpensesResult.data ?? []),
        ].map((e) => ({
          id: e.id,
          amount: e.amount,
          date: e.expense_date,
          description: e.description,
          account_id: e.account_id,
          category: e.category,
        }));

        const allIncomes = [
          ...(staticIncomeResult.data ?? []),
          ...(dynamicIncomeResult.data ?? []),
        ].map((i) => ({
          id: i.id,
          amount: i.amount,
          date: i.income_date,
          description: i.description,
          account_id: i.account_id,
          category: i.category,
        }));

        const result = await detectTransfers(
          supabase,
          trackerId,
          allExpenses,
          allIncomes,
          accounts as { id: number; name: string }[],
        );

        removedExpenseIds = result.removedExpenseIds;
        removedIncomeIds = result.removedIncomeIds;
      }
    }

    const groupExpensesByPeriod = (
      data: { amount: number; expense_date: string; id: number }[],
    ): CostDataPoint[] => {
      const grouped = new Map<string, number>();

      for (const item of data) {
        if (removedExpenseIds.has(item.id)) continue;

        const dateKey =
          granularity === "months"
            ? item.expense_date.slice(0, 7)
            : item.expense_date;

        const current = grouped.get(dateKey) ?? 0;
        grouped.set(dateKey, current + Number(item.amount));
      }

      return Array.from(grouped.entries())
        .map(([date, amount]) => ({ date, amount }))
        .sort((a, b) => a.date.localeCompare(b.date));
    };

    const groupIncomeByPeriod = (
      data: { amount: number; income_date: string; id: number }[],
    ): CostDataPoint[] => {
      const grouped = new Map<string, number>();

      for (const item of data) {
        if (removedIncomeIds.has(item.id)) continue;

        const dateKey =
          granularity === "months"
            ? item.income_date.slice(0, 7)
            : item.income_date;

        const current = grouped.get(dateKey) ?? 0;
        grouped.set(dateKey, current + Number(item.amount));
      }

      return Array.from(grouped.entries())
        .map(([date, amount]) => ({ date, amount }))
        .sort((a, b) => a.date.localeCompare(b.date));
    };

    const response: StatisticsResponse = {
      data: {
        static: {
          expenses: groupExpensesByPeriod(staticExpensesResult.data ?? []),
          income: groupIncomeByPeriod(staticIncomeResult.data ?? []),
        },
        dynamic: {
          expenses: groupExpensesByPeriod(dynamicExpensesResult.data ?? []),
          income: groupIncomeByPeriod(dynamicIncomeResult.data ?? []),
        },
      },
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching statistics:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
