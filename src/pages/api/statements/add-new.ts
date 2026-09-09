import type { APIRoute } from "astro";

import type { TablesInsert } from "@/lib/database.types";
import { fetchAndUpdateMerchantLogo } from "@/lib/merchants/logos";
import type { MerchantResult } from "@/lib/merchants/resolution";
import { batchLookupOrCreateMerchants } from "@/lib/merchants/resolution";

interface NewTransaction {
  date: string;
  description: string;
  amount: number;
  category?: string;
  category_source?: string;
}

interface AddNewRequest {
  expenses: NewTransaction[];
  incomes: NewTransaction[];
  account_id?: number | null;
}

const validExpenseCategories = [
  "food",
  "transport",
  "shopping",
  "bills",
  "entertainment",
  "health",
  "other",
];

const validIncomeCategories = ["salary", "freelance", "investment", "refund", "gift", "other"];

function validateTransaction(
  t: NewTransaction,
  index: number,
  validCategories: string[],
  type: "expense" | "income",
): { valid: boolean; error?: string } {
  // Validate required fields
  if (!t.date || !t.description || t.amount === undefined) {
    return { valid: false, error: `${type} ${index + 1}: Missing required fields` };
  }

  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(t.date)) {
    return {
      valid: false,
      error: `${type} ${index + 1}: Invalid date format. Expected YYYY-MM-DD`,
    };
  }

  // Validate category
  const category = t.category || "other";
  if (!validCategories.includes(category)) {
    return { valid: false, error: `${type} ${index + 1}: Invalid category "${category}"` };
  }

  return { valid: true };
}

export const POST: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Get current tracker from cookie
  const currentTrackerIdCookie = cookies.get("current_tracker_id");
  const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

  if (!trackerId) {
    return new Response(JSON.stringify({ error: "No tracker selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = await request.json();
    const { expenses = [], incomes = [], account_id } = body as AddNewRequest;

    if (expenses.length === 0 && incomes.length === 0) {
      return new Response(JSON.stringify({ error: "No transactions provided" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Resolve merchants for all transactions first
    const allDescriptions = [
      ...expenses.map((e) => e.description),
      ...incomes.map((i) => i.description),
    ];
    const merchantMap = await batchLookupOrCreateMerchants(supabase, allDescriptions);

    // Validate and prepare expense data
    const expensesToInsert: TablesInsert<"expenses">[] = [];
    const validationErrors: string[] = [];
    const newMerchants: MerchantResult[] = [];

    for (let i = 0; i < expenses.length; i++) {
      const t = expenses[i];
      const validation = validateTransaction(t, i, validExpenseCategories, "expense");

      if (!validation.valid) {
        validationErrors.push(validation.error!);
        continue;
      }

      const merchant = merchantMap.get(t.description);
      if (merchant?.isNew) {
        newMerchants.push(merchant);
      }

      expensesToInsert.push({
        user_id: user.id,
        tracker_id: trackerId,
        description: t.description.trim(),
        amount: Math.abs(t.amount),
        category: t.category || "other",
        category_source: t.category_source || "keyword",
        expense_date: t.date,
        reconciled: true,
        account_id: account_id ?? null,
        merchant_id: merchant?.id ?? null,
      });
    }

    // Validate and prepare income data
    const incomesToInsert: TablesInsert<"incomes">[] = [];

    for (let i = 0; i < incomes.length; i++) {
      const t = incomes[i];
      const validation = validateTransaction(t, i, validIncomeCategories, "income");

      if (!validation.valid) {
        validationErrors.push(validation.error!);
        continue;
      }

      const merchant = merchantMap.get(t.description);
      if (merchant?.isNew) {
        newMerchants.push(merchant);
      }

      incomesToInsert.push({
        user_id: user.id,
        tracker_id: trackerId,
        description: t.description.trim(),
        amount: Math.abs(t.amount),
        category: t.category || "other",
        category_source: t.category_source || "keyword",
        income_date: t.date,
        reconciled: true,
        account_id: account_id ?? null,
        merchant_id: merchant?.id ?? null,
      });
    }

    if (expensesToInsert.length === 0 && incomesToInsert.length === 0) {
      return new Response(
        JSON.stringify({
          error: "No valid transactions to add",
          details: validationErrors,
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    // Insert expenses and incomes in parallel
    const [expenseResult, incomeResult] = await Promise.all([
      expensesToInsert.length > 0
        ? supabase.from("expenses").insert(expensesToInsert).select()
        : Promise.resolve({ data: [], error: null }),
      incomesToInsert.length > 0
        ? supabase.from("incomes").insert(incomesToInsert).select()
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (expenseResult.error) {
      console.error("Error inserting expenses:", expenseResult.error);
      return new Response(
        JSON.stringify({ error: `Failed to add expenses: ${expenseResult.error.message}` }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    if (incomeResult.error) {
      console.error("Error inserting incomes:", incomeResult.error);
      return new Response(
        JSON.stringify({ error: `Failed to add incomes: ${incomeResult.error.message}` }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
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
          expensesCreated: expenseResult.data?.length || 0,
          incomesCreated: incomeResult.data?.length || 0,
          failed: validationErrors.length,
          errors: validationErrors,
          merchantsResolved: merchantMap.size,
          newMerchantsCreated: newMerchants.length,
        },
      }),
      { status: 201, headers: { "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("Error adding new transactions:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
