import type { APIRoute } from "astro";

import type { TablesUpdate } from "@/lib/database.types";
import { fetchAndUpdateMerchantLogo } from "@/lib/merchants/logos";
import type { MerchantResult } from "@/lib/merchants/resolution";
import { batchLookupOrCreateMerchants } from "@/lib/merchants/resolution";

interface MatchAcceptance {
  expenseMatches: {
    expenseId: number;
    csvTransaction: {
      date: string;
      description: string;
      amount: number;
    };
    updateAmount?: boolean;
  }[];
  incomeMatches: {
    incomeId: number;
    csvTransaction: {
      date: string;
      description: string;
      amount: number;
    };
    updateAmount?: boolean;
  }[];
}

export const POST: APIRoute = async ({ request, locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = await request.json();
    const { expenseMatches = [], incomeMatches = [] } = body as MatchAcceptance;

    if (expenseMatches.length === 0 && incomeMatches.length === 0) {
      return new Response(JSON.stringify({ error: "No matches provided" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const results = {
      expensesUpdated: 0,
      incomesUpdated: 0,
      failed: 0,
      errors: [] as string[],
    };

    // Resolve merchants for all matched transactions
    const allDescriptions = [
      ...expenseMatches.map((m) => m.csvTransaction.description),
      ...incomeMatches.map((m) => m.csvTransaction.description),
    ];
    const merchantMap = await batchLookupOrCreateMerchants(supabase, allDescriptions);
    const newMerchants: MerchantResult[] = [];

    // Process expense matches
    for (const match of expenseMatches) {
      try {
        const merchant = merchantMap.get(match.csvTransaction.description);
        if (merchant?.isNew) {
          newMerchants.push(merchant);
        }

        const updateData: TablesUpdate<"expenses"> = {
          reconciled: true,
          updated_at: new Date().toISOString(),
          merchant_id: merchant?.id ?? null,
        };

        if (match.updateAmount) {
          updateData.amount = Math.abs(match.csvTransaction.amount);
        }

        const { error } = await supabase
          .from("expenses")
          .update(updateData)
          .eq("id", match.expenseId)
          .eq("user_id", user.id);

        if (error) {
          results.failed++;
          results.errors.push(`Failed to update expense ${match.expenseId}: ${error.message}`);
        } else {
          results.expensesUpdated++;
        }
      } catch (err) {
        results.failed++;
        results.errors.push(
          `Error processing expense ${match.expenseId}: ${err instanceof Error ? err.message : "Unknown error"}`,
        );
      }
    }

    // Process income matches
    for (const match of incomeMatches) {
      try {
        const merchant = merchantMap.get(match.csvTransaction.description);
        if (merchant?.isNew) {
          newMerchants.push(merchant);
        }

        const updateData: TablesUpdate<"incomes"> = {
          reconciled: true,
          updated_at: new Date().toISOString(),
          merchant_id: merchant?.id ?? null,
        };

        if (match.updateAmount) {
          updateData.amount = Math.abs(match.csvTransaction.amount);
        }

        const { error } = await supabase
          .from("incomes")
          .update(updateData)
          .eq("id", match.incomeId)
          .eq("user_id", user.id);

        if (error) {
          results.failed++;
          results.errors.push(`Failed to update income ${match.incomeId}: ${error.message}`);
        } else {
          results.incomesUpdated++;
        }
      } catch (err) {
        results.failed++;
        results.errors.push(
          `Error processing income ${match.incomeId}: ${err instanceof Error ? err.message : "Unknown error"}`,
        );
      }
    }

    // Fetch logos for new merchants in the background (don't block response)
    if (newMerchants.length > 0) {
      const uniqueNewMerchants = [...new Map(newMerchants.map((m) => [m.id, m])).values()];
      // Fire and forget - don't await, let it complete in background
      Promise.all(
        uniqueNewMerchants.map((merchant) =>
          fetchAndUpdateMerchantLogo(supabase, merchant.id, merchant.name, merchant.domain).catch(
            (err) => {
              console.error(`Failed to fetch logo for merchant ${merchant.name}:`, err);
            },
          ),
        ),
      ).catch((err) => {
        console.error("Background logo fetching error:", err);
      });
    }

    return new Response(
      JSON.stringify({
        data: {
          ...results,
          merchantsResolved: merchantMap.size,
          newMerchantsCreated: newMerchants.length,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Error accepting matches:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
