import type { APIRoute } from "astro";

import { recordUserCorrection } from "@/lib/ai/categorize";

const VALID_TRANSACTION_TYPES = new Set(["expense", "income"]);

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

  const { transaction_type, transaction_id, corrected_category } = body;

  if (typeof transaction_type !== "string" || !VALID_TRANSACTION_TYPES.has(transaction_type)) {
    return new Response(
      JSON.stringify({ error: "transaction_type must be 'expense' or 'income'" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const txId = Number(transaction_id);
  if (!Number.isFinite(txId) || txId < 1) {
    return new Response(JSON.stringify({ error: "Valid transaction_id is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (typeof corrected_category !== "string" || corrected_category.trim() === "") {
    return new Response(JSON.stringify({ error: "corrected_category is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const txType = transaction_type as "expense" | "income";
  const table = txType === "expense" ? "expenses" : "incomes";

  const { data: transaction, error: fetchErr } = await supabase
    .from(table as never)
    .select("tracker_id")
    .eq("id", txId)
    .eq("user_id", user.id)
    .single();

  if (fetchErr || !transaction) {
    return new Response(JSON.stringify({ error: `${txType} not found` }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const txData = transaction as { tracker_id: number };

  try {
    const { recorded } = await recordUserCorrection(
      supabase,
      txData.tracker_id,
      txType,
      txId,
      corrected_category.trim(),
    );
    if (!recorded) {
      return new Response(
        JSON.stringify({
          error: "No categorization log entry found for this transaction or invalid category",
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );
    }
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Failed to record correction",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
