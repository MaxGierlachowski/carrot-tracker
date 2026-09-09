import type { APIRoute } from "astro";

import { detectTransfers, type TransferPair } from "@/lib/transfer-detection";

interface Transaction {
  id: number;
  type: "expense" | "income" | "transfer";
  amount: number;
  description: string;
  category: string;
  category_source?: string;
  transaction_date: string;
  recurring_id: number | null;
  account_id: number | null;
  account_name?: string;
  created_at: string;
  updated_at: string;
  merchant?: {
    id: string;
    name: string;
    domain: string | null;
    logo_url: string | null;
  } | null;
  transferPair?: TransferPair;
  aiConfidence?: number;
  aiCategory?: string;
  aiReason?: string;
}

interface TransactionsResponse {
  data: Transaction[];
  total: number;
  page: number;
  limit: number;
  transferPairs?: TransferPair[];
  transferRemovedIds?: string[];
  aiEnabled: boolean;
}

export const GET: APIRoute = async ({ request, locals, cookies }) => {
  const { supabase, user } = locals;

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = new URL(request.url);

  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") ?? "20", 10)));
  const offset = (page - 1) * limit;

  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");
  const category = url.searchParams.get("category");
  const search = url.searchParams.get("search");
  const accountId = url.searchParams.get("accountId");
  const hasAccountFilter = accountId && accountId !== "null";
  const aiCategorized = url.searchParams.get("aiCategorized") === "true";

  const sortBy = url.searchParams.get("sortBy") ?? "transaction_date";
  const sortOrder = url.searchParams.get("sortOrder") ?? "desc";

  const validSortFields = [
    "transaction_date",
    "amount",
    "description",
    "category",
    "created_at",
    "confidence",
  ];
  const orderField = validSortFields.includes(sortBy) ? sortBy : "transaction_date";
  const ascending = sortOrder.toLowerCase() === "asc";

  try {
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie ? parseInt(currentTrackerIdCookie.value, 10) : null;

    if (!trackerId) {
      return new Response(JSON.stringify({ error: "No tracker selected" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("tracker_memberships")
      .select("role")
      .eq("tracker_id", trackerId)
      .eq("user_id", user.id)
      .single();

    if (membershipError || !membership) {
      return new Response(JSON.stringify({ error: "Access denied" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: settings } = await supabase
      .from("tracker_settings")
      .select("ai_enabled")
      .eq("tracker_id", trackerId)
      .single();

    const aiEnabled = settings?.ai_enabled ?? false;

    const aiLogByExpenseId = new Map<
      number,
      { confidence: number; ai_category: string; reason: string | null }
    >();
    const aiLogByIncomeId = new Map<
      number,
      { confidence: number; ai_category: string; reason: string | null }
    >();

    if (aiEnabled) {
      const { data: logs } = await supabase
        .from("categorization_log")
        .select("transaction_type, transaction_id, ai_confidence, ai_category, ai_reason")
        .eq("tracker_id", trackerId);

      if (logs) {
        for (const log of logs) {
          const entry = {
            confidence: log.ai_confidence,
            ai_category: log.ai_category,
            reason: log.ai_reason,
          };
          if (log.transaction_type === "expense") {
            aiLogByExpenseId.set(log.transaction_id, entry);
          } else {
            aiLogByIncomeId.set(log.transaction_id, entry);
          }
        }
      }
    }

    let expensesQuery = supabase
      .from("expenses")
      .select(`*, merchant:merchants(id, name, domain, logo_url)`, { count: "exact" })
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId);

    if (startDate) {
      expensesQuery = expensesQuery.gte("expense_date", startDate);
    }
    if (endDate) {
      expensesQuery = expensesQuery.lte("expense_date", endDate);
    }
    if (category) {
      expensesQuery = expensesQuery.eq("category", category);
    }
    if (search) {
      expensesQuery = expensesQuery.ilike("description", `%${search}%`);
    }
    if (hasAccountFilter) {
      expensesQuery = expensesQuery.eq("account_id", parseInt(accountId, 10));
    }
    if (aiCategorized && aiEnabled) {
      if (aiLogByExpenseId.size === 0) {
        expensesQuery = expensesQuery.eq("id", -1);
      } else {
        expensesQuery = expensesQuery.in("id", [...aiLogByExpenseId.keys()]);
      }
    }

    const expenseOrderField = orderField === "transaction_date" ? "expense_date" : orderField;
    expensesQuery = expensesQuery.order(expenseOrderField, { ascending });

    const { data: expenses, error: expensesError, count: expensesCount } = await expensesQuery;

    if (expensesError) {
      console.error("Error fetching expenses:", expensesError);
      return new Response(JSON.stringify({ error: "Failed to fetch expenses" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    let incomesQuery = supabase
      .from("incomes")
      .select(`*, merchant:merchants(id, name, domain, logo_url)`, { count: "exact" })
      .eq("user_id", user.id)
      .eq("tracker_id", trackerId);

    if (startDate) {
      incomesQuery = incomesQuery.gte("income_date", startDate);
    }
    if (endDate) {
      incomesQuery = incomesQuery.lte("income_date", endDate);
    }
    if (category) {
      incomesQuery = incomesQuery.eq("category", category);
    }
    if (search) {
      incomesQuery = incomesQuery.ilike("description", `%${search}%`);
    }
    if (hasAccountFilter) {
      incomesQuery = incomesQuery.eq("account_id", parseInt(accountId, 10));
    }
    if (aiCategorized && aiEnabled) {
      if (aiLogByIncomeId.size === 0) {
        incomesQuery = incomesQuery.eq("id", -1);
      } else {
        incomesQuery = incomesQuery.in("id", [...aiLogByIncomeId.keys()]);
      }
    }

    const incomeOrderField = orderField === "transaction_date" ? "income_date" : orderField;
    incomesQuery = incomesQuery.order(incomeOrderField, { ascending });

    const { data: incomes, error: incomesError, count: incomesCount } = await incomesQuery;

    if (incomesError) {
      console.error("Error fetching incomes:", incomesError);
      return new Response(JSON.stringify({ error: "Failed to fetch incomes" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    let transferPairs: TransferPair[] | undefined;
    let transferRemovedIds: string[] | undefined;
    const removedExpenseIds = new Set<number>();
    const removedIncomeIds = new Set<number>();

    const accountNameMap = new Map<number, string>();

    if (!hasAccountFilter) {
      const { data: accounts } = await supabase
        .from("accounts")
        .select("id, name")
        .eq("tracker_id", trackerId);

      if (accounts) {
        for (const a of accounts) {
          accountNameMap.set(a.id, a.name);
        }
      }

      if (accounts && accounts.length > 1) {
        const leanExpenses = (expenses ?? []).map((e) => ({
          id: e.id,
          amount: e.amount,
          date: e.expense_date,
          description: e.description,
          account_id: e.account_id,
          category: e.category,
        }));

        const leanIncomes = (incomes ?? []).map((i) => ({
          id: i.id,
          amount: i.amount,
          date: i.income_date,
          description: i.description,
          account_id: i.account_id,
          category: i.category,
        }));

        const result = await detectTransfers(
          supabase,
          trackerId,
          leanExpenses,
          leanIncomes,
          accounts as { id: number; name: string }[],
        );

        transferPairs = result.transferPairs;
        transferRemovedIds = [
          ...Array.from(result.removedExpenseIds).map((id) => `expense:${id}`),
          ...Array.from(result.removedIncomeIds).map((id) => `income:${id}`),
        ];

        for (const id of result.removedExpenseIds) removedExpenseIds.add(id);
        for (const id of result.removedIncomeIds) removedIncomeIds.add(id);
      }
    }

    const expenseTransactions: Transaction[] = (expenses ?? [])
      .filter((e) => !removedExpenseIds.has(e.id))
      .map((expense) => {
        const aiEntry = aiEnabled ? aiLogByExpenseId.get(expense.id) : undefined;
        return {
          id: expense.id,
          type: "expense" as const,
          amount: -expense.amount,
          description: expense.description,
          category: expense.category,
          category_source: expense.category_source,
          transaction_date: expense.expense_date,
          recurring_id: expense.recurring_expense_id,
          account_id: expense.account_id,
          account_name:
            expense.account_id != null ? accountNameMap.get(expense.account_id) : undefined,
          created_at: expense.created_at,
          updated_at: expense.updated_at,
          merchant: expense.merchant,
          aiConfidence: aiEntry?.confidence,
          aiCategory: aiEntry?.ai_category,
          aiReason: aiEntry?.reason ?? undefined,
        };
      });

    const incomeTransactions: Transaction[] = (incomes ?? [])
      .filter((i) => !removedIncomeIds.has(i.id))
      .map((income) => {
        const aiEntry = aiEnabled ? aiLogByIncomeId.get(income.id) : undefined;
        return {
          id: income.id,
          type: "income" as const,
          amount: income.amount,
          description: income.description,
          category: income.category,
          category_source: income.category_source,
          transaction_date: income.income_date,
          recurring_id: income.recurring_income_id,
          account_id: income.account_id,
          account_name:
            income.account_id != null ? accountNameMap.get(income.account_id) : undefined,
          created_at: income.created_at,
          updated_at: income.updated_at,
          merchant: income.merchant,
          aiConfidence: aiEntry?.confidence,
          aiCategory: aiEntry?.ai_category,
          aiReason: aiEntry?.reason ?? undefined,
        };
      });

    const transferTransactions: Transaction[] = (transferPairs ?? []).map((pair) => ({
      id: pair.expenseId,
      type: "transfer" as const,
      amount: pair.amount,
      description: `${pair.fromAccountName} → ${pair.toAccountName}`,
      category: "transfer",
      transaction_date: pair.expenseDate,
      recurring_id: null,
      account_id: pair.fromAccountId,
      created_at: "",
      updated_at: "",
      merchant: null,
      transferPair: pair,
    }));

    const allTransactions: Transaction[] = [
      ...expenseTransactions,
      ...incomeTransactions,
      ...transferTransactions,
    ];

    if (orderField === "transaction_date") {
      allTransactions.sort((a, b) => {
        const dateA = new Date(a.transaction_date).getTime();
        const dateB = new Date(b.transaction_date).getTime();
        return ascending ? dateA - dateB : dateB - dateA;
      });
    } else if (orderField === "amount") {
      allTransactions.sort((a, b) => {
        return ascending ? a.amount - b.amount : b.amount - a.amount;
      });
    } else if (orderField === "description") {
      allTransactions.sort((a, b) => {
        return ascending
          ? a.description.localeCompare(b.description)
          : b.description.localeCompare(a.description);
      });
    } else if (orderField === "category") {
      allTransactions.sort((a, b) => {
        return ascending
          ? a.category.localeCompare(b.category)
          : b.category.localeCompare(a.category);
      });
    } else if (orderField === "confidence") {
      allTransactions.sort((a, b) => {
        const ca = a.aiConfidence ?? -1;
        const cb = b.aiConfidence ?? -1;
        return ascending ? ca - cb : cb - ca;
      });
    }

    const transferCount = transferPairs?.length ?? 0;
    const total = (expensesCount ?? 0) + (incomesCount ?? 0) - transferCount * 2 + transferCount;

    const paginatedTransactions = allTransactions.slice(offset, offset + limit);

    const response: TransactionsResponse = {
      data: paginatedTransactions,
      total,
      page,
      limit,
      transferPairs,
      transferRemovedIds,
      aiEnabled,
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching transactions:", error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
};
