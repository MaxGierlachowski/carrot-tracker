import type { APIRoute } from "astro";
import { materializeExpenses, materializeIncomes } from "@/lib/recurring";
import { detectTransfers } from "@/lib/transfer-detection";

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

  console.log(`Summary API called with range: ${startDateParam || 'ALL'} to ${endDateParam || 'ALL'}, account: ${accountIdParam || 'ALL'}`);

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
      await Promise.all([
        materializeExpenses(supabase, user.id, startDateParam!, endDateParam!),
        materializeIncomes(supabase, user.id, startDateParam!, endDateParam!),
      ]);
    }

    let expenseQuery = supabase
      .from("expenses")
      .select("amount, expense_date, description, account_id, category, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId);

    let incomeQuery = supabase
      .from("incomes")
      .select("amount, income_date, description, account_id, category, id")
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId);

    if (hasDateFilter) {
      expenseQuery = expenseQuery.gte("expense_date", startDateParam!).lte("expense_date", endDateParam!);
      incomeQuery = incomeQuery.gte("income_date", startDateParam!).lte("income_date", endDateParam!);
    }

    if (hasAccountFilter) {
      expenseQuery = expenseQuery.eq("account_id", parseInt(accountIdParam!, 10));
      incomeQuery = incomeQuery.eq("account_id", parseInt(accountIdParam!, 10));
    }

    const [expenseResult, incomeResult] = await Promise.all([
      expenseQuery,
      incomeQuery,
    ]);

    if (expenseResult.error) throw expenseResult.error;
    if (incomeResult.error) throw incomeResult.error;

    let totalSpent = (expenseResult.data ?? []).reduce(
      (sum, row) => sum + Number(row.amount),
      0,
    );

    let totalIncome = (incomeResult.data ?? []).reduce(
      (sum, row) => sum + Number(row.amount),
      0,
    );

    let transferAmount = 0;

    if (!hasAccountFilter) {
      const { data: accounts } = await supabase
        .from("accounts")
        .select("id, name")
        .eq("tracker_id", trackerId);

      if (accounts && accounts.length > 1) {
        const leanExpenses = (expenseResult.data ?? []).map((e) => ({
          id: e.id,
          amount: e.amount,
          date: e.expense_date,
          description: e.description,
          account_id: e.account_id,
          category: e.category,
        }));

        const leanIncomes = (incomeResult.data ?? []).map((i) => ({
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
          leanExpenses,
          leanIncomes,
          accounts as { id: number; name: string }[],
        );

        const removedExpenseIds = result.removedExpenseIds;
        const removedIncomeIds = result.removedIncomeIds;

        const removedExpenseAmount = (expenseResult.data ?? [])
          .filter((e) => removedExpenseIds.has(e.id))
          .reduce((sum, row) => sum + Number(row.amount), 0);

        const removedIncomeAmount = (incomeResult.data ?? [])
          .filter((i) => removedIncomeIds.has(i.id))
          .reduce((sum, row) => sum + Number(row.amount), 0);

        totalSpent -= removedExpenseAmount;
        totalIncome -= removedIncomeAmount;
        transferAmount = removedExpenseAmount;
      }
    }

    const remaining = totalIncome - totalSpent;

    const formatDate = (d: string) => {
      const date = new Date(d + "T00:00:00");
      return date.toLocaleDateString("de-DE", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    };
    const label = hasDateFilter
      ? `${formatDate(startDateParam!)} – ${formatDate(endDateParam!)}`
      : "All time";

    return new Response(
      JSON.stringify({
        data: { totalSpent, totalIncome, remaining, label, transferAmount },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error) {
    console.error("Error fetching summary:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
