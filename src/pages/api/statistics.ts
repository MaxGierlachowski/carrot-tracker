import type { APIRoute } from "astro";
import { materializeExpenses } from "@/lib/recurring";

interface CostDataPoint {
	date: string;
	amount: number;
}

interface CostCategoryData {
	expenses: CostDataPoint[];
	income: CostDataPoint[];
}

interface StatisticsResponse {
	data: {
		static: CostCategoryData;
		dynamic: CostCategoryData;
	};
}

export const GET: APIRoute = async ({ locals, url }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	const startDateParam = url.searchParams.get("startDate");
	const endDateParam = url.searchParams.get("endDate");
	const accountIdParam = url.searchParams.get("accountId");
	const granularity = url.searchParams.get("granularity");

	// Validate granularity parameter
	if (!granularity || (granularity !== "days" && granularity !== "months")) {
		return new Response(
			JSON.stringify({
				error: "granularity is required and must be 'days' or 'months'",
			}),
			{
				status: 400,
				headers: { "Content-Type": "application/json" },
			},
		);
	}

	const hasDateFilter = startDateParam && endDateParam;
	const hasAccountFilter = accountIdParam && accountIdParam !== "null";

	try {
		// Materialize recurring expenses if date range is provided
		if (hasDateFilter) {
			await materializeExpenses(supabase, user.id, startDateParam, endDateParam);
		}

		// Build base queries for static (recurring) expenses
		let staticExpensesQuery = supabase
			.from("expenses")
			.select("amount, expense_date")
			.not("recurring_expense_id", "is", null);

		// Build base queries for dynamic (one-time) expenses
		let dynamicExpensesQuery = supabase
			.from("expenses")
			.select("amount, expense_date")
			.is("recurring_expense_id", null);

		// Build base queries for static (recurring) income
		let staticIncomeQuery = supabase
			.from("incomes")
			.select("amount, income_date")
			.not("recurring_income_id", "is", null);

		// Build base queries for dynamic (one-time) income
		let dynamicIncomeQuery = supabase
			.from("incomes")
			.select("amount, income_date")
			.is("recurring_income_id", null);

		// Apply date filters if provided
		if (hasDateFilter) {
			staticExpensesQuery = staticExpensesQuery
				.gte("expense_date", startDateParam)
				.lte("expense_date", endDateParam);
			dynamicExpensesQuery = dynamicExpensesQuery
				.gte("expense_date", startDateParam)
				.lte("expense_date", endDateParam);
			staticIncomeQuery = staticIncomeQuery
				.gte("income_date", startDateParam)
				.lte("income_date", endDateParam);
			dynamicIncomeQuery = dynamicIncomeQuery
				.gte("income_date", startDateParam)
				.lte("income_date", endDateParam);
		}

		// Apply account filter if specified
		if (hasAccountFilter) {
			const accountId = parseInt(accountIdParam, 10);
			staticExpensesQuery = staticExpensesQuery.eq("account_id", accountId);
			dynamicExpensesQuery = dynamicExpensesQuery.eq("account_id", accountId);
			staticIncomeQuery = staticIncomeQuery.eq("account_id", accountId);
			dynamicIncomeQuery = dynamicIncomeQuery.eq("account_id", accountId);
		}

		// Execute all queries
		const [staticExpensesResult, dynamicExpensesResult, staticIncomeResult, dynamicIncomeResult] = await Promise.all([
			staticExpensesQuery,
			dynamicExpensesQuery,
			staticIncomeQuery,
			dynamicIncomeQuery,
		]);

		if (staticExpensesResult.error) throw staticExpensesResult.error;
		if (dynamicExpensesResult.error) throw dynamicExpensesResult.error;
		if (staticIncomeResult.error) throw staticIncomeResult.error;
		if (dynamicIncomeResult.error) throw dynamicIncomeResult.error;

		// Group and sum data by date period
		const groupExpensesByPeriod = (
			data: { amount: number; expense_date: string }[],
		): CostDataPoint[] => {
			const grouped = new Map<string, number>();

			for (const item of data) {
				const dateKey =
					granularity === "months"
						? item.expense_date.slice(0, 7) // YYYY-MM
						: item.expense_date; // YYYY-MM-DD

				const current = grouped.get(dateKey) ?? 0;
				grouped.set(dateKey, current + Number(item.amount));
			}

			// Convert to array and sort by date
			return Array.from(grouped.entries())
				.map(([date, amount]) => ({ date, amount }))
				.sort((a, b) => a.date.localeCompare(b.date));
		};

		const groupIncomeByPeriod = (
			data: { amount: number; income_date: string }[],
		): CostDataPoint[] => {
			const grouped = new Map<string, number>();

			for (const item of data) {
				const dateKey =
					granularity === "months"
						? item.income_date.slice(0, 7) // YYYY-MM
						: item.income_date; // YYYY-MM-DD

				const current = grouped.get(dateKey) ?? 0;
				grouped.set(dateKey, current + Number(item.amount));
			}

			// Convert to array and sort by date
			return Array.from(grouped.entries())
				.map(([date, amount]) => ({ date, amount }))
				.sort((a, b) => a.date.localeCompare(b.date));
		};

		const response: StatisticsResponse = {
			data: {
				static: {
					expenses: groupExpensesByPeriod(staticExpensesResult.data ?? []),
					income: groupIncomeByPeriod(staticIncomeResult.data ?? []),
				},
				dynamic: {
					expenses: groupExpensesByPeriod(dynamicExpensesResult.data ?? []),
					income: groupIncomeByPeriod(dynamicIncomeResult.data ?? []),
				},
			},
		};

		return new Response(JSON.stringify(response), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	} catch (error) {
		console.error("Error fetching statistics:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};
