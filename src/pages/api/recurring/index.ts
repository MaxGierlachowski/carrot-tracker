import type { APIRoute } from "astro";

interface RecurringSeries {
	id: number;
	description: string;
	amount: number;
	category: string;
	frequency: string;
	start_date: string;
	end_date: string | null;
	type: "expense" | "income";
	transaction_count: number;
}

export const GET: APIRoute = async ({ locals }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	try {
		// Fetch recurring expenses with transaction counts
		const { data: recurringExpenses, error: expError } = await supabase
			.from("recurring_expenses")
			.select(
				`
					id,
					description,
					amount,
					category,
					frequency,
					start_date,
					end_date,
					expenses:expenses(count)
				`,
			)
			.eq("user_id", user.id)
			.order("created_at", { ascending: false });

		if (expError) {
			console.error("Error fetching recurring expenses:", expError);
			return new Response(JSON.stringify({ error: expError.message }), {
				status: 500,
				headers: { "Content-Type": "application/json" },
			});
		}

		// Fetch recurring incomes with transaction counts
		const { data: recurringIncomes, error: incError } = await supabase
			.from("recurring_incomes")
			.select(
				`
					id,
					description,
					amount,
					category,
					frequency,
					start_date,
					end_date,
					incomes:incomes(count)
				`,
			)
			.eq("user_id", user.id)
			.order("created_at", { ascending: false });

		if (incError) {
			console.error("Error fetching recurring incomes:", incError);
			return new Response(JSON.stringify({ error: incError.message }), {
				status: 500,
				headers: { "Content-Type": "application/json" },
			});
		}

		const series: RecurringSeries[] = [];

		if (recurringExpenses) {
			series.push(
				...recurringExpenses.map((r) => ({
					id: r.id,
					description: r.description,
					amount: r.amount,
					category: r.category,
					frequency: r.frequency,
					start_date: r.start_date,
					end_date: r.end_date,
					type: "expense" as const,
					transaction_count: (r.expenses as unknown as [{ count: number }])?.[0]?.count || 0,
				})),
			);
		}

		if (recurringIncomes) {
			series.push(
				...recurringIncomes.map((r) => ({
					id: r.id,
					description: r.description,
					amount: r.amount,
					category: r.category,
					frequency: r.frequency,
					start_date: r.start_date,
					end_date: r.end_date,
					type: "income" as const,
					transaction_count: (r.incomes as unknown as [{ count: number }])?.[0]?.count || 0,
				})),
			);
		}

		// Sort by creation date descending
		series.sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime());

		return new Response(JSON.stringify({ data: series }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	} catch (error) {
		console.error("Error fetching recurring series:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};
