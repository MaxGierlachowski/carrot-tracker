import type { APIRoute } from "astro";
import { createSupabaseServerClient } from "@/lib/supabase";

interface Transaction {
	id: number;
	type: "expense" | "income";
	amount: number;
	description: string;
	category: string;
	transaction_date: string;
	recurring_id: number | null;
	created_at: string;
	updated_at: string;
}

export const GET: APIRoute = async ({ cookies, request, locals }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	const url = new URL(request.url);
	const startDate = url.searchParams.get("startDate");
	const endDate = url.searchParams.get("endDate");
	const accountId = url.searchParams.get("accountId");
	const hasAccountFilter = accountId && accountId !== "null";

	try {
		// Fetch expenses
		let expensesQuery = supabase
			.from("expenses")
			.select("*")
			.eq("user_id", user.id)
			.order("expense_date", { ascending: false });

		if (startDate) {
			expensesQuery = expensesQuery.gte("expense_date", startDate);
		}
		if (endDate) {
			expensesQuery = expensesQuery.lte("expense_date", endDate);
		}
		if (hasAccountFilter) {
			expensesQuery = expensesQuery.eq("account_id", parseInt(accountId, 10));
		}

		const { data: expenses, error: expensesError } = await expensesQuery;

		if (expensesError) {
			console.error("Error fetching expenses:", expensesError);
			return new Response(JSON.stringify({ error: "Failed to fetch expenses" }), {
				status: 500,
				headers: { "Content-Type": "application/json" },
			});
		}

		// Fetch incomes
		let incomesQuery = supabase
			.from("incomes")
			.select("*")
			.eq("user_id", user.id)
			.order("income_date", { ascending: false });

		if (startDate) {
			incomesQuery = incomesQuery.gte("income_date", startDate);
		}
		if (endDate) {
			incomesQuery = incomesQuery.lte("income_date", endDate);
		}
		if (hasAccountFilter) {
			incomesQuery = incomesQuery.eq("account_id", parseInt(accountId, 10));
		}

		const { data: incomes, error: incomesError } = await incomesQuery;

		if (incomesError) {
			console.error("Error fetching incomes:", incomesError);
			return new Response(JSON.stringify({ error: "Failed to fetch incomes" }), {
				status: 500,
				headers: { "Content-Type": "application/json" },
			});
		}

		// Transform and merge transactions
		const expenseTransactions: Transaction[] = (expenses || []).map((expense) => ({
			id: expense.id,
			type: "expense" as const,
			amount: -expense.amount, // Negative for expenses
			description: expense.description,
			category: expense.category,
			transaction_date: expense.expense_date,
			recurring_id: expense.recurring_expense_id,
			created_at: expense.created_at,
			updated_at: expense.updated_at,
		}));

		const incomeTransactions: Transaction[] = (incomes || []).map((income) => ({
			id: income.id,
			type: "income" as const,
			amount: income.amount, // Positive for income
			description: income.description,
			category: income.category,
			transaction_date: income.income_date,
			recurring_id: income.recurring_income_id,
			created_at: income.created_at,
			updated_at: income.updated_at,
		}));

		// Merge and sort by date descending (newest first)
		const allTransactions: Transaction[] = [...expenseTransactions, ...incomeTransactions].sort(
			(a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime()
		);

		return new Response(JSON.stringify({ data: allTransactions }), {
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
