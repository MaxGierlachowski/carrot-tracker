import type { APIRoute } from "astro";

const EXPENSE_CATEGORIES = [
  "food",
  "transport",
  "shopping",
  "bills",
  "entertainment",
  "health",
  "other",
];
const INCOME_CATEGORIES = [
  "salary",
  "freelance",
  "investment",
  "rental",
  "business",
  "gift",
  "refund",
  "other",
];

interface TransactionInput {
  id: number;
  type: "expense" | "income";
}

interface TransactionResult {
  id: number;
  type: "expense" | "income";
  category: string;
  failure?: string;
}

function buildSystemPrompt() {
  return `You are a financial transaction categorizer. Given a transaction description and amount, categorize it into one of the available categories.

Expense categories: ${EXPENSE_CATEGORIES.map((c) => `"${c}"`).join(", ")}
Income categories: ${INCOME_CATEGORIES.map((c) => `"${c}"`).join(", ")}

Rules:
- For expenses, use ONLY expense categories
- For incomes, use ONLY income categories
- Return ONLY the category string, nothing else

Category guidelines:
- food: restaurants, groceries, cafes, food delivery, dining
- transport: fuel, public transit, ride shares, parking, car maintenance
- shopping: retail, clothing, electronics, online purchases, household items
- bills: utilities, rent, insurance, subscriptions, phone, internet
- entertainment: movies, games, concerts, streaming, hobbies, travel
- health: doctor, pharmacy, gym, medical, dental, therapy
- other: anything that doesn't clearly fit above

- salary: regular employment income, wages
- freelance: contract work, consulting, gig work
- investment: dividends, stock sales, interest, capital gains
- rental: property rental income
- business: business revenue, sales
- gift: monetary gifts received
- refund: purchase refunds, reimbursements
- other: any income not fitting above`;
}

async function categorizeTransaction(
  description: string,
  amount: number,
  type: "expense" | "income",
  baseUrl: string,
  apiKey: string,
  model: string,
): Promise<string> {
  const prompt = `Transaction: "${description}" (${type}, ${Math.abs(amount).toFixed(2)} EUR)
Category:`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120000);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: buildSystemPrompt() },
          { role: "user", content: prompt },
        ],
        temperature: 0,
        max_tokens: 20,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`AI API error: ${response.status} ${text.slice(0, 200)}`);
    }

    const data = await response.json();
    const category = data.choices?.[0]?.message?.content?.trim().toLowerCase() ?? "other";

    const validCategories = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (validCategories.includes(category)) {
      return category;
    }

    for (const valid of validCategories) {
      if (category.includes(valid)) {
        return valid;
      }
    }

    return "other";
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("AI categorization timed out");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const POST: APIRoute = async ({ request, locals }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const baseUrl =
    (import.meta.env.LITELLM_BASE_URL as string) || "https://router.ai.hosting.home.mxgi.io/v1";
  const apiKey = (import.meta.env.LITELLM_API_KEY as string) || "";
  const model = (import.meta.env.AI_CATEGORIZATION_MODEL as string) || "claude-sonnet-4-6";

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "AI categorization not configured. Set LITELLM_API_KEY." }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  let body: { transactionIds: TransactionInput[] };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { transaction_ids: transactionIds } = body;
  if (!Array.isArray(transactionIds) || transactionIds.length === 0) {
    return new Response(JSON.stringify({ error: "transactionIds array is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const results: TransactionResult[] = [];

  for (const tx of transactionIds) {
    if (!tx.id || !tx.type) {
      results.push({
        id: tx.id ?? 0,
        type: tx.type ?? "expense",
        category: "other",
        failure: "Missing id or type",
      });
      continue;
    }

    try {
      const table = tx.type === "expense" ? "expenses" : "incomes";

      interface TxRow {
        id: number;
        description: string;
        amount: number;
        category: string;
      }

      const { data: rows, error: fetchError } = await supabase
        .from(table)
        .select("id, description, amount, category")
        .eq("id", tx.id)
        .eq("user_id", user.id)
        .single();

      if (fetchError || !rows) {
        results.push({
          id: tx.id,
          type: tx.type,
          category: "other",
          failure: "Transaction not found",
        });
        continue;
      }

      const row = rows as unknown as TxRow;

      const category = await categorizeTransaction(
        row.description,
        row.amount,
        tx.type,
        baseUrl,
        apiKey,
        model,
      );

      const { error: updateError } = await supabase
        .from(table)
        .update({ category } as never)
        .eq("id", tx.id)
        .eq("user_id", user.id);

      if (updateError) {
        results.push({ id: tx.id, type: tx.type, category, failure: updateError.message });
      } else {
        results.push({ id: tx.id, type: tx.type, category });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      results.push({ id: tx.id, type: tx.type, category: "other", failure: message });
    }
  }

  const successCount = results.filter((r) => !r.failure).length;
  const failureCount = results.filter((r) => r.failure).length;

  return new Response(
    JSON.stringify({
      results,
      summary: { total: results.length, successCount, failureCount },
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    },
  );
};
