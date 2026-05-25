import type { APIRoute } from "astro";
import { materializeExpenses } from "@/lib/recurring";

const CATEGORY_LABELS: Record<string, string> = {
	food: "Food & Dining",
	transport: "Transportation",
	shopping: "Shopping",
	bills: "Bills & Utilities",
	entertainment: "Entertainment",
	health: "Health & Fitness",
	other: "Other",
};

interface CategoryBreakdownItem {
	category: string;
	label: string;
	amount: number;
	percentage: number;
}

interface CategoryBreakdownResponse {
	data: {
		items: CategoryBreakdownItem[];
		totalSpent: number;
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

	const hasDateFilter = startDateParam && endDateParam;
	const hasAccountFilter = accountIdParam && accountIdParam !== "null";

	try {
		if (hasDateFilter) {
			await materializeExpenses(supabase, user.id, startDateParam, endDateParam);
		}

		let query = supabase.from("expenses").select("category, amount");

		if (hasDateFilter) {
			query = query
				.gte("expense_date", startDateParam)
				.lte("expense_date", endDateParam);
		}

		if (hasAccountFilter) {
			query = query.eq("account_id", parseInt(accountIdParam, 10));
		}

		const { data, error } = await query;

		if (error) throw error;

		const categoryTotals = new Map<string, number>();
		for (const row of data ?? []) {
			const current = categoryTotals.get(row.category) ?? 0;
			categoryTotals.set(row.category, current + Number(row.amount));
		}

		const totalSpent = Array.from(categoryTotals.values()).reduce(
			(sum, amount) => sum + amount, 0,
		);

		const items: CategoryBreakdownItem[] = Array.from(categoryTotals.entries())
			.map(([category, amount]) => ({
				category,
				label: CATEGORY_LABELS[category] ?? category,
				amount,
				percentage: totalSpent > 0
					? Math.round((amount / totalSpent) * 1000) / 10
					: 0,
			}))
			.sort((a, b) => {
				if (a.category === "other") return 1;
				if (b.category === "other") return -1;
				return b.amount - a.amount;
			});

		const response: CategoryBreakdownResponse = {
			data: { items, totalSpent },
		};

		return new Response(JSON.stringify(response), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	} catch (error) {
		console.error("Error fetching category breakdown:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};
