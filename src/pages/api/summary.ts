/**
 * Summary API Endpoint
 *
 * GET /api/summary - Returns aggregated totals for the current month:
 *   - totalSpent: sum of all expenses in the current month
 *   - totalIncome: sum of all incomes in the current month
 *   - remaining: totalIncome - totalSpent
 *
 * Considers both one-time and recurring entries that fall within the current month.
 * All Supabase calls are made server-side using the verified authenticated user.
 * RLS policies enforce data isolation at the database level.
 */

import type { APIRoute } from "astro";

/**
 * Get the first and last day of the current month in YYYY-MM-DD format.
 */
function getCurrentMonthRange(): { startOfMonth: string; endOfMonth: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed

  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0); // last day of current month

  const startOfMonth = start.toISOString().split("T")[0];
  const endOfMonth = end.toISOString().split("T")[0];

  return { startOfMonth, endOfMonth };
}

export const GET: APIRoute = async ({ locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { startOfMonth, endOfMonth } = getCurrentMonthRange();

  try {
    // Fetch one-time expenses for the current month
    const { data: oneTimeExpenses, error: otExpErr } = await supabase
      .from("expenses")
      .select("amount")
      .eq("is_recurring", false)
      .gte("expense_date", startOfMonth)
      .lte("expense_date", endOfMonth);

    if (otExpErr) throw otExpErr;

    // Fetch recurring expenses active during the current month
    // A recurring expense is active if start_date <= endOfMonth AND (end_date is null OR end_date >= startOfMonth)
    const { data: recurringExpenses, error: recExpErr } = await supabase
      .from("expenses")
      .select("amount")
      .eq("is_recurring", true)
      .lte("start_date", endOfMonth)
      .or(`end_date.is.null,end_date.gte.${startOfMonth}`);

    if (recExpErr) throw recExpErr;

    // Fetch one-time incomes for the current month
    const { data: oneTimeIncomes, error: otIncErr } = await supabase
      .from("incomes")
      .select("amount")
      .eq("is_recurring", false)
      .gte("income_date", startOfMonth)
      .lte("income_date", endOfMonth);

    if (otIncErr) throw otIncErr;

    // Fetch recurring incomes active during the current month
    const { data: recurringIncomes, error: recIncErr } = await supabase
      .from("incomes")
      .select("amount")
      .eq("is_recurring", true)
      .lte("start_date", endOfMonth)
      .or(`end_date.is.null,end_date.gte.${startOfMonth}`);

    if (recIncErr) throw recIncErr;

    // Sum up amounts
    const totalSpent = [
      ...(oneTimeExpenses ?? []),
      ...(recurringExpenses ?? []),
    ].reduce((sum, row) => sum + Number(row.amount), 0);

    const totalIncome = [
      ...(oneTimeIncomes ?? []),
      ...(recurringIncomes ?? []),
    ].reduce((sum, row) => sum + Number(row.amount), 0);

    const remaining = totalIncome - totalSpent;

    return new Response(
      JSON.stringify({
        data: {
          totalSpent,
          totalIncome,
          remaining,
          month: startOfMonth.slice(0, 7), // e.g. "2026-02"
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
