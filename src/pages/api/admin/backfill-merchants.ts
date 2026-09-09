import type { APIRoute } from "astro";

import { batchFetchMerchantLogos } from "@/lib/merchants/logos";
import type { MerchantResult } from "@/lib/merchants/resolution";
import { batchLookupOrCreateMerchants, clearMerchantCache } from "@/lib/merchants/resolution";

/**
 * Admin API for backfilling merchant data on existing transactions.
 *
 * GET /api/admin/backfill-merchants - Get status (counts of transactions without merchants)
 * POST /api/admin/backfill-merchants - Run backfill batch
 *
 * Query parameters for POST:
 * - batchSize: number (default: 50, max: 100)
 * - offset: number (default: 0) - for resumability
 * - fetchLogos: boolean (default: true) - whether to fetch logos for new merchants
 */

interface BackfillStatus {
  totalExpenses: number;
  totalIncomes: number;
  expensesWithoutMerchant: number;
  incomesWithoutMerchant: number;
  processedCount: number;
  newMerchantsCreated: number;
  isComplete: boolean;
}

interface BackfillResult {
  processed: number;
  updated: number;
  failed: number;
  newMerchants: number;
  logosFetched: number;
  nextOffset: number;
  isComplete: boolean;
  errors: string[];
}

// In-memory progress tracking (resets on server restart)
// For production, this should be persisted to database
const backfillProgress = new Map<
  string,
  {
    totalProcessed: number;
    newMerchants: number;
    logosFetched: number;
    startedAt: string;
    lastUpdatedAt: string;
  }
>();

/**
 * GET handler - Get backfill status
 */
export const GET: APIRoute = async ({ locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    // Get total counts
    const { count: totalExpenses, error: totalExpError } = await supabase
      .from("expenses")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);

    const { count: totalIncomes, error: totalIncError } = await supabase
      .from("incomes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id);

    // Get counts without merchant_id
    const { count: expensesWithoutMerchant, error: expError } = await supabase
      .from("expenses")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("merchant_id", null);

    const { count: incomesWithoutMerchant, error: incError } = await supabase
      .from("incomes")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .is("merchant_id", null);

    if (expError || incError || totalExpError || totalIncError) {
      console.error("Error fetching counts:", { expError, incError, totalExpError, totalIncError });
      return new Response(JSON.stringify({ error: "Failed to fetch backfill status" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Get progress for this user
    const progress = backfillProgress.get(user.id);

    const status: BackfillStatus = {
      totalExpenses: totalExpenses || 0,
      totalIncomes: totalIncomes || 0,
      expensesWithoutMerchant: expensesWithoutMerchant || 0,
      incomesWithoutMerchant: incomesWithoutMerchant || 0,
      processedCount: progress?.totalProcessed || 0,
      newMerchantsCreated: progress?.newMerchants || 0,
      isComplete: (expensesWithoutMerchant || 0) === 0 && (incomesWithoutMerchant || 0) === 0,
    };

    return new Response(JSON.stringify({ data: status }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error getting backfill status:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

/**
 * POST handler - Run backfill batch
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const url = new URL(request.url);
    const batchSize = Math.min(parseInt(url.searchParams.get("batchSize") || "50", 10), 100);
    const offset = parseInt(url.searchParams.get("offset") || "0", 10);
    const fetchLogos = url.searchParams.get("fetchLogos") !== "false";

    // Clear cache before starting batch to ensure fresh lookups
    clearMerchantCache();

    // Fetch expenses without merchants
    const { data: expenses, error: expError } = await supabase
      .from("expenses")
      .select("id, description")
      .eq("user_id", user.id)
      .is("merchant_id", null)
      .order("id")
      .range(offset, offset + Math.floor(batchSize / 2) - 1);

    // Fetch incomes without merchants
    const { data: incomes, error: incError } = await supabase
      .from("incomes")
      .select("id, description")
      .eq("user_id", user.id)
      .is("merchant_id", null)
      .order("id")
      .range(offset, offset + Math.ceil(batchSize / 2) - 1);

    if (expError || incError) {
      console.error("Error fetching transactions:", { expError, incError });
      return new Response(JSON.stringify({ error: "Failed to fetch transactions" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const expenseList = expenses || [];
    const incomeList = incomes || [];

    // If nothing to process, we're done
    if (expenseList.length === 0 && incomeList.length === 0) {
      return new Response(
        JSON.stringify({
          data: {
            processed: 0,
            updated: 0,
            failed: 0,
            newMerchants: 0,
            logosFetched: 0,
            nextOffset: offset,
            isComplete: true,
            errors: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    // Collect all unique descriptions
    const allDescriptions = [
      ...expenseList.map((e) => e.description),
      ...incomeList.map((i) => i.description),
    ];

    // Resolve merchants with throttling
    const merchantMap = await batchLookupOrCreateMerchants(supabase, allDescriptions);

    // Track new merchants for logo fetching
    const newMerchants: MerchantResult[] = [];
    const errors: string[] = [];
    let updated = 0;
    let failed = 0;

    // Update expenses
    for (const expense of expenseList) {
      try {
        const merchant = merchantMap.get(expense.description);
        if (merchant) {
          if (merchant.isNew) {
            newMerchants.push(merchant);
          }

          const { error: updateError } = await supabase
            .from("expenses")
            .update({
              merchant_id: merchant.id,
              updated_at: new Date().toISOString(),
            })
            .eq("id", expense.id)
            .eq("user_id", user.id);

          if (updateError) {
            failed++;
            errors.push(`Failed to update expense ${expense.id}: ${updateError.message}`);
          } else {
            updated++;
          }
        } else {
          // Merchant resolution returned null
          failed++;
          errors.push(
            `Failed to resolve merchant for expense ${expense.id}: ${expense.description}`,
          );
        }
      } catch (err) {
        failed++;
        errors.push(
          `Error processing expense ${expense.id}: ${err instanceof Error ? err.message : "Unknown error"}`,
        );
      }

      // Throttle between updates
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Update incomes
    for (const income of incomeList) {
      try {
        const merchant = merchantMap.get(income.description);
        if (merchant) {
          if (merchant.isNew) {
            newMerchants.push(merchant);
          }

          const { error: updateError } = await supabase
            .from("incomes")
            .update({
              merchant_id: merchant.id,
              updated_at: new Date().toISOString(),
            })
            .eq("id", income.id)
            .eq("user_id", user.id);

          if (updateError) {
            failed++;
            errors.push(`Failed to update income ${income.id}: ${updateError.message}`);
          } else {
            updated++;
          }
        } else {
          // Merchant resolution returned null
          failed++;
          errors.push(`Failed to resolve merchant for income ${income.id}: ${income.description}`);
        }
      } catch (err) {
        failed++;
        errors.push(
          `Error processing income ${income.id}: ${err instanceof Error ? err.message : "Unknown error"}`,
        );
      }

      // Throttle between updates
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Get unique new merchants
    const uniqueNewMerchants = [...new Map(newMerchants.map((m) => [m.id, m])).values()];

    // Fetch logos for new merchants
    let logosFetched = 0;
    if (fetchLogos && uniqueNewMerchants.length > 0) {
      const logoResults = await batchFetchMerchantLogos(
        supabase,
        uniqueNewMerchants.map((m) => ({
          id: m.id,
          name: m.name,
          domain: m.domain,
        })),
      );
      logosFetched = logoResults.filter((r) => r.success).length;
    }

    // Update progress tracking
    const processed = expenseList.length + incomeList.length;
    const currentProgress = backfillProgress.get(user.id);
    backfillProgress.set(user.id, {
      totalProcessed: (currentProgress?.totalProcessed || 0) + processed,
      newMerchants: (currentProgress?.newMerchants || 0) + uniqueNewMerchants.length,
      logosFetched: (currentProgress?.logosFetched || 0) + logosFetched,
      startedAt: currentProgress?.startedAt || new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
    });

    const result: BackfillResult = {
      processed,
      updated,
      failed,
      newMerchants: uniqueNewMerchants.length,
      logosFetched,
      nextOffset: offset + processed,
      isComplete: processed < batchSize,
      errors: errors.slice(0, 10), // Limit errors in response
    };

    return new Response(JSON.stringify({ data: result }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error running backfill:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
