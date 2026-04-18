import type { APIRoute } from "astro";

interface Transaction {
	id: number;
	type: "expense" | "income";
	amount: number;
	description: string;
	category: string;
	transaction_date: string;
	recurring_id: number | null;
	account_id: number | null;
}

// POST /api/recurring/detect-similar - Detect similar transactions by ID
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

	const { transactionId } = body;

	if (!transactionId || typeof transactionId !== "number") {
		return new Response(JSON.stringify({ error: "transactionId is required" }), {
			status: 400,
			headers: { "Content-Type": "application/json" },
		});
	}

	try {
		// First, find the source transaction
		let sourceTransaction: Transaction | null = null;

		// Try to find as expense
		const { data: expense } = await supabase
			.from("expenses")
			.select("*")
			.eq("id", transactionId)
			.eq("user_id", user.id)
			.single();

		if (expense) {
			sourceTransaction = {
				id: expense.id,
				type: "expense",
				amount: expense.amount,
				description: expense.description,
				category: expense.category,
				transaction_date: expense.expense_date,
				recurring_id: expense.recurring_expense_id,
				account_id: expense.account_id,
			};
		} else {
			// Try to find as income
			const { data: income } = await supabase
				.from("incomes")
				.select("*")
				.eq("id", transactionId)
				.eq("user_id", user.id)
				.single();

			if (income) {
				sourceTransaction = {
					id: income.id,
					type: "income",
					amount: income.amount,
					description: income.description,
					category: income.category,
					transaction_date: income.income_date,
					recurring_id: income.recurring_income_id,
					account_id: income.account_id,
				};
			}
		}

		if (!sourceTransaction) {
			return new Response(JSON.stringify({ error: "Transaction not found" }), {
				status: 404,
				headers: { "Content-Type": "application/json" },
			});
		}

		// Normalize the description for comparison (lowercase, remove extra spaces)
		const normalizeDescription = (desc: string): string => {
			return desc.toLowerCase().trim().replace(/\s+/g, " ");
		};

		const sourceDesc = normalizeDescription(sourceTransaction.description);
		const sourceAmount = sourceTransaction.amount;

		// Find similar transactions
		const similarTransactions: Transaction[] = [];

		if (sourceTransaction.type === "expense") {
			// Search for similar expenses
			const { data: expenses } = await supabase
				.from("expenses")
				.select("*")
				.eq("user_id", user.id)
				.neq("id", transactionId); // Exclude the source transaction

			if (expenses) {
				for (const exp of expenses) {
					const expDesc = normalizeDescription(exp.description);
					// Match if description is similar AND amount is the same
					if (expDesc === sourceDesc && exp.amount === sourceAmount) {
						similarTransactions.push({
							id: exp.id,
							type: "expense",
							amount: exp.amount,
							description: exp.description,
							category: exp.category,
							transaction_date: exp.expense_date,
							recurring_id: exp.recurring_expense_id,
							account_id: exp.account_id,
						});
					}
				}
			}
		} else {
			// Search for similar incomes
			const { data: incomes } = await supabase
				.from("incomes")
				.select("*")
				.eq("user_id", user.id)
				.neq("id", transactionId); // Exclude the source transaction

			if (incomes) {
				for (const inc of incomes) {
					const incDesc = normalizeDescription(inc.description);
					// Match if description is similar AND amount is the same
					if (incDesc === sourceDesc && inc.amount === sourceAmount) {
						similarTransactions.push({
							id: inc.id,
							type: "income",
							amount: inc.amount,
							description: inc.description,
							category: inc.category,
							transaction_date: inc.income_date,
							recurring_id: inc.recurring_income_id,
							account_id: inc.account_id,
						});
					}
				}
			}
		}

		// Sort by date (newest first)
		similarTransactions.sort(
			(a, b) =>
				new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime()
		);

		return new Response(
			JSON.stringify({
				data: {
					source: sourceTransaction,
					similar: similarTransactions,
					totalFound: similarTransactions.length,
				},
			}),
			{
				status: 200,
				headers: { "Content-Type": "application/json" },
			}
		);
	} catch (error) {
		console.error("Error detecting similar transactions:", error);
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
