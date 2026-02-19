/**
 * Summary API Endpoint
 *
 * GET /api/summary - Returns aggregated totals for a date range:
 *   - totalSpent: sum of all expenses in the range
 *   - totalIncome: sum of all incomes in the range
 *   - remaining: totalIncome - totalSpent
 *
 * Query params:
 *   - startDate (YYYY-MM-DD) - defaults to first of current month
 *   - endDate (YYYY-MM-DD)   - defaults to today
 *
 * Considers both one-time and recurring entries that fall within the range.
 * All Supabase calls are made server-side using the verified authenticated user.
 * RLS policies enforce data isolation at the database level.
 */

import type { APIRoute } from "astro";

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
    const { data: oneTimeExpenses, error: otExpErr } = await supabase
      .from("expenses")
      .select("amount")
      .eq("is_recurring", false)
      .gte("expense_date", startOfRange)
      .lte("expense_date", endOfRange);

    if (otExpErr) throw otExpErr;

    const { data: recurringExpenses, error: recExpErr } = await supabase
      .from("expenses")
      .select("amount")
      .eq("is_recurring", true)
      .lte("start_date", endOfRange)
      .or(`end_date.is.null,end_date.gte.${startOfRange}`);

    if (recExpErr) throw recExpErr;

    const { data: oneTimeIncomes, error: otIncErr } = await supabase
      .from("incomes")
      .select("amount")
      .eq("is_recurring", false)
      .gte("income_date", startOfRange)
      .lte("income_date", endOfRange);

    if (otIncErr) throw otIncErr;

    const { data: recurringIncomes, error: recIncErr } = await supabase
      .from("incomes")
      .select("amount")
      .eq("is_recurring", true)
      .lte("start_date", endOfRange)
      .or(`end_date.is.null,end_date.gte.${startOfRange}`);

    if (recIncErr) throw recIncErr;

    const totalSpent = [
      ...(oneTimeExpenses ?? []),
      ...(recurringExpenses ?? []),
    ].reduce((sum, row) => sum + Number(row.amount), 0);

    const totalIncome = [
      ...(oneTimeIncomes ?? []),
      ...(recurringIncomes ?? []),
    ].reduce((sum, row) => sum + Number(row.amount), 0);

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
        data: {
          totalSpent,
          totalIncome,
          remaining,
          label,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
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
