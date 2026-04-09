import type { APIRoute } from "astro";
import { materializeExpenses } from "@/lib/recurring";

interface CostDataPoint {
	date: string;
	amount: number;
}

interface StatisticsResponse {
	data: {
		fixedCosts: CostDataPoint[];
		variableCosts: CostDataPoint[];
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

		// Build base query for fixed costs (recurring expenses)
		let fixedCostsQuery = supabase
			.from("expenses")
			.select("amount, expense_date")
			.not("recurring_expense_id", "is", null);

		// Build base query for variable costs (one-time expenses)
		let variableCostsQuery = supabase
			.from("expenses")
			.select("amount, expense_date")
			.is("recurring_expense_id", null);

		// Apply date filters if provided
		if (hasDateFilter) {
			fixedCostsQuery = fixedCostsQuery
				.gte("expense_date", startDateParam)
				.lte("expense_date", endDateParam);
			variableCostsQuery = variableCostsQuery
				.gte("expense_date", startDateParam)
				.lte("expense_date", endDateParam);
		}

		// Apply account filter if specified
		if (hasAccountFilter) {
			fixedCostsQuery = fixedCostsQuery.eq(
				"account_id",
				parseInt(accountIdParam, 10),
			);
			variableCostsQuery = variableCostsQuery.eq(
				"account_id",
				parseInt(accountIdParam, 10),
			);
		}

		// Execute both queries
		const [fixedResult, variableResult] = await Promise.all([
			fixedCostsQuery,
			variableCostsQuery,
		]);

		if (fixedResult.error) throw fixedResult.error;
		if (variableResult.error) throw variableResult.error;

		// Group and sum data by date period
		const groupByPeriod = (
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

		const response: StatisticsResponse = {
			data: {
				fixedCosts: groupByPeriod(fixedResult.data ?? []),
				variableCosts: groupByPeriod(variableResult.data ?? []),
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
