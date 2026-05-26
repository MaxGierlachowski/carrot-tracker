import type { APIRoute } from "astro";
import { detectTransfers, type TransferPair } from "@/lib/transfer-detection";

interface Transaction {
  id: number;
  type: "expense" | "income" | "transfer";
  amount: number;
  description: string;
  category: string;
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
}

interface TransactionsResponse {
  data: Transaction[];
  total: number;
  page: number;
  limit: number;
  transferPairs?: TransferPair[];
  transferRemovedIds?: string[];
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

  const sortBy = url.searchParams.get("sortBy") ?? "transaction_date";
  const sortOrder = url.searchParams.get("sortOrder") ?? "desc";

  const validSortFields = ["transaction_date", "amount", "description", "category", "created_at"];
  const orderField = validSortFields.includes(sortBy) ? sortBy : "transaction_date";
  const ascending = sortOrder.toLowerCase() === "asc";

  try {
    const currentTrackerIdCookie = cookies.get("current_tracker_id");
    const trackerId = currentTrackerIdCookie
      ? parseInt(currentTrackerIdCookie.value, 10)
      : null;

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

    let accountNameMap = new Map<number, string>();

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
      .map((expense) => ({
        id: expense.id,
        type: "expense" as const,
        amount: -expense.amount,
        description: expense.description,
        category: expense.category,
        transaction_date: expense.expense_date,
        recurring_id: expense.recurring_expense_id,
        account_id: expense.account_id,
        account_name: expense.account_id != null ? accountNameMap.get(expense.account_id) : undefined,
        created_at: expense.created_at,
        updated_at: expense.updated_at,
        merchant: expense.merchant,
      }));

    const incomeTransactions: Transaction[] = (incomes ?? [])
      .filter((i) => !removedIncomeIds.has(i.id))
      .map((income) => ({
        id: income.id,
        type: "income" as const,
        amount: income.amount,
        description: income.description,
        category: income.category,
        transaction_date: income.income_date,
        recurring_id: income.recurring_income_id,
        account_id: income.account_id,
        account_name: income.account_id != null ? accountNameMap.get(income.account_id) : undefined,
        created_at: income.created_at,
        updated_at: income.updated_at,
        merchant: income.merchant,
      }));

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

    let allTransactions: Transaction[] = [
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
    }

    const transferCount = transferPairs?.length ?? 0;
    const total = (expensesCount ?? 0) + (incomesCount ?? 0) - (transferCount * 2) + transferCount;

    const paginatedTransactions = allTransactions.slice(offset, offset + limit);

    const response: TransactionsResponse = {
      data: paginatedTransactions,
      total,
      page,
      limit,
      transferPairs,
      transferRemovedIds,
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
      }
    );
  }
};
