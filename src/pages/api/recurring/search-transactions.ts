import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ request, locals }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
			status: 400,
			headers: { "Content-Type": "application/json" },
		});
	}

	const { query, type, excludeIds } = body as {
		query?: string;
		type?: "expense" | "income";
		excludeIds?: number[];
	};

	if (!query || typeof query !== "string" || query.trim() === "") {
		return new Response(JSON.stringify({ error: "Search query is required" }), {
			status: 400,
			headers: { "Content-Type": "application/json" },
		});
	}

	const searchTerm = query.trim();
	const isNumericSearch = !isNaN(Number(searchTerm.replace(",", ".").replace(/[€$£]/g, "")));

	try {
		const results: { expenses: TransactionResult[]; incomes: TransactionResult[] } = {
			expenses: [],
			incomes: [],
		};

		if (!type || type === "expense") {
			let queryBuilder = supabase
				.from("expenses")
				.select("*")
				.eq("user_id", user.id)
				.is("recurring_expense_id", null)
				.or(`description.ilike.%${searchTerm}%`);

			if (excludeIds && excludeIds.length > 0) {
				queryBuilder = queryBuilder.not("id", "in", `(${excludeIds.join(",")})`);
			}

			if (isNumericSearch) {
				const numValue = Number(searchTerm.replace(",", ".").replace(/[€$£]/g, ""));
				queryBuilder = queryBuilder.or(`amount.eq.${numValue}`);
			}

			const { data: expenses } = await queryBuilder.order("expense_date", { ascending: false }).limit(20);

			if (expenses) {
				results.expenses = expenses.map((e) => ({
					id: e.id,
					type: "expense" as const,
					amount: Number(e.amount),
					description: e.description,
					category: e.category,
					transaction_date: e.expense_date,
					recurring_id: e.recurring_expense_id,
					account_id: e.account_id,
				}));
			}
		}

		if (!type || type === "income") {
			let queryBuilder = supabase
				.from("incomes")
				.select("*")
				.eq("user_id", user.id)
				.is("recurring_income_id", null)
				.or(`description.ilike.%${searchTerm}%`);

			if (excludeIds && excludeIds.length > 0) {
				queryBuilder = queryBuilder.not("id", "in", `(${excludeIds.join(",")})`);
			}

			if (isNumericSearch) {
				const numValue = Number(searchTerm.replace(",", ".").replace(/[€$£]/g, ""));
				queryBuilder = queryBuilder.or(`amount.eq.${numValue}`);
			}

			const { data: incomes } = await queryBuilder.order("income_date", { ascending: false }).limit(20);

			if (incomes) {
				results.incomes = incomes.map((i) => ({
					id: i.id,
					type: "income" as const,
					amount: Number(i.amount),
					description: i.description,
					category: i.category,
					transaction_date: i.income_date,
					recurring_id: i.recurring_income_id,
					account_id: i.account_id,
				}));
			}
		}

		return new Response(
			JSON.stringify({ data: results }),
			{
				status: 200,
				headers: { "Content-Type": "application/json" },
			}
		);
	} catch (error) {
		console.error("Error searching transactions:", error);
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

interface TransactionResult {
	id: number;
	type: "expense" | "income";
	amount: number;
	description: string;
	category: string;
	transaction_date: string;
	recurring_id: number | null;
	account_id: number | null;
}
