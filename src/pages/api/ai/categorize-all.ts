import type { APIRoute } from "astro";
import { categorizeTransactions } from "@/lib/ai/categorize";

const BATCH_SIZE = 100;

export const POST: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie
    ? parseInt(currentTrackerIdCookie.value, 10)
    : null;

  if (!trackerId || isNaN(trackerId)) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const [{ data: expenseIds }, { data: incomeIds }, { data: transferLinks }] =
      await Promise.all([
        supabase
          .from("expenses")
          .select("id")
          .eq("user_id", user.id)
          .eq("tracker_id", trackerId),
        supabase
          .from("incomes")
          .select("id")
          .eq("user_id", user.id)
          .eq("tracker_id", trackerId),
        supabase
          .from("transfer_links")
          .select("expense_transaction_id, income_transaction_id")
          .eq("tracker_id", trackerId),
      ]);

    const transferIds = new Set<number>();
    if (transferLinks) {
      for (const link of transferLinks) {
        if (link.expense_transaction_id)
          transferIds.add(link.expense_transaction_id);
        if (link.income_transaction_id)
          transferIds.add(link.income_transaction_id);
      }
    }

    const allIds: number[] = [
      ...(expenseIds ?? []).map((e) => e.id),
      ...(incomeIds ?? []).map((i) => i.id),
    ].filter((id) => !transferIds.has(id));

    if (allIds.length === 0) {
      return new Response(
        JSON.stringify({
          data: [],
          meta: {
            total: 0,
            batches: 0,
            ai_categorized: 0,
            fallback: 0,
          },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const batches: number[][] = [];
    for (let i = 0; i < allIds.length; i += BATCH_SIZE) {
      batches.push(allIds.slice(i, i + BATCH_SIZE));
    }

    const allResults: Awaited<ReturnType<typeof categorizeTransactions>> = [];
    const errors: { batch: number; message: string }[] = [];

    for (let i = 0; i < batches.length; i++) {
      try {
        const results = await categorizeTransactions(
          supabase,
          user.id,
          trackerId,
          batches[i]
        );
        allResults.push(...results);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        errors.push({ batch: i + 1, message });
        console.error(
          `Batch ${i + 1}/${batches.length} failed:`,
          message
        );
      }
    }

    const aiCount = allResults.filter((r) => r.source === "ai").length;
    const fallbackCount = allResults.filter(
      (r) => r.source === "fallback"
    ).length;

    return new Response(
      JSON.stringify({
        data: allResults,
        meta: {
          total: allIds.length,
          batches: batches.length,
          batch_errors: errors.length > 0 ? errors : undefined,
          ai_categorized: aiCount,
          fallback: fallbackCount,
        },
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Error in categorize-all endpoint:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
