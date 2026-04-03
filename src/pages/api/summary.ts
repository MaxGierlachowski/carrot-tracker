import type { APIRoute } from "astro";
import { materializeExpenses, materializeIncomes } from "@/lib/recurring";

export const GET: APIRoute = async ({ locals, url }) => {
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
  
  // If no dates provided, query ALL data (no date filtering)
  const hasDateFilter = startDateParam && endDateParam;
  const hasAccountFilter = accountIdParam && accountIdParam !== "null";
  
  console.log(`Summary API called with range: ${startDateParam || 'ALL'} to ${endDateParam || 'ALL'}, account: ${accountIdParam || 'ALL'}`);

  try {
    // Only materialize recurring items if we have a date filter
    if (hasDateFilter) {
      await Promise.all([
        materializeExpenses(supabase, user.id, startDateParam!, endDateParam!),
        materializeIncomes(supabase, user.id, startDateParam!, endDateParam!),
      ]);
    }

    // Build queries - only apply date filters if dates are provided
    let expenseQuery = supabase.from("expenses").select("amount");
    let incomeQuery = supabase.from("incomes").select("amount");
    
    if (hasDateFilter) {
      expenseQuery = expenseQuery.gte("expense_date", startDateParam!).lte("expense_date", endDateParam!);
      incomeQuery = incomeQuery.gte("income_date", startDateParam!).lte("income_date", endDateParam!);
    }

    // Apply account filter if specified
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

    const totalSpent = (expenseResult.data ?? []).reduce(
      (sum, row) => sum + Number(row.amount),
      0,
    );

    const totalIncome = (incomeResult.data ?? []).reduce(
      (sum, row) => sum + Number(row.amount),
      0,
    );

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
        data: { totalSpent, totalIncome, remaining, label },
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
