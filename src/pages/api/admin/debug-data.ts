import type { APIRoute } from "astro";

export const GET: APIRoute = async ({ locals }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	try {
		const [expensesResult, incomesResult] = await Promise.all([
			supabase
				.from("expenses")
				.select("description, amount, expense_date")
				.eq("user_id", user.id)
				.order("expense_date", { ascending: false }),
			supabase
				.from("incomes")
				.select("description, amount, income_date")
				.eq("user_id", user.id)
				.order("income_date", { ascending: false }),
		]);

		if (expensesResult.error) throw expensesResult.error;
		if (incomesResult.error) throw incomesResult.error;

		const expenses = expensesResult.data || [];
		const incomes = incomesResult.data || [];

		const totalExpenses = expenses.reduce((sum, row) => sum + Number(row.amount), 0);
		const totalIncomes = incomes.reduce((sum, row) => sum + Number(row.amount), 0);
		const remaining = totalIncomes - totalExpenses;

		return new Response(
			JSON.stringify({
				data: {
					expenses,
					incomes,
					totalExpenses,
					totalIncomes,
					remaining,
					calculation: `${totalIncomes} - ${totalExpenses} = ${remaining}`,
				},
			}),
			{ status: 200, headers: { "Content-Type": "application/json" } },
		);
	} catch (error) {
		console.error("Error fetching debug data:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};
