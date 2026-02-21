import type { APIRoute } from "astro";
import { materializeExpenses, materializeIncomes } from "@/lib/recurring";

function getDefaultRange(): { start: string; end: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const startDate = new Date(year, month, 1);
  return {
    start: startDate.toISOString().split("T")[0],
    end: now.toISOString().split("T")[0],
  };
}

export const GET: APIRoute = async ({ locals, url }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const defaults = getDefaultRange();
  const startOfRange = url.searchParams.get("startDate") || defaults.start;
  const endOfRange = url.searchParams.get("endDate") || defaults.end;

  try {
    await Promise.all([
      materializeExpenses(supabase, user.id, startOfRange, endOfRange),
      materializeIncomes(supabase, user.id, startOfRange, endOfRange),
    ]);

    const [expenseResult, incomeResult] = await Promise.all([
      supabase
        .from("expenses")
        .select("amount")
        .gte("expense_date", startOfRange)
        .lte("expense_date", endOfRange),
      supabase
        .from("incomes")
        .select("amount")
        .gte("income_date", startOfRange)
        .lte("income_date", endOfRange),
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
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    };
    const label = `${formatDate(startOfRange)} – ${formatDate(endOfRange)}`;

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
