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
	created_at: string;
	updated_at: string;
	merchant?: {
		id: string;
		name: string;
		domain: string | null;
		logo_url: string | null;
	} | null;
}

interface TransactionsResponse {
	data: Transaction[];
	total: number;
	page: number;
	limit: number;
}

export const GET: APIRoute = async ({ request, locals }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	const url = new URL(request.url);

	// Pagination params
	const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
	const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") ?? "20", 10)));
	const offset = (page - 1) * limit;

	// Filter params
	const startDate = url.searchParams.get("startDate");
	const endDate = url.searchParams.get("endDate");
	const category = url.searchParams.get("category");
	const search = url.searchParams.get("search");
	const accountId = url.searchParams.get("accountId");
	const hasAccountFilter = accountId && accountId !== "null";

	// Sort params
	const sortBy = url.searchParams.get("sortBy") ?? "transaction_date";
	const sortOrder = url.searchParams.get("sortOrder") ?? "desc";

	// Validate sortBy to prevent injection
	const validSortFields = ["transaction_date", "amount", "description", "category", "created_at"];
	const orderField = validSortFields.includes(sortBy) ? sortBy : "transaction_date";
	const ascending = sortOrder.toLowerCase() === "asc";

	try {
		// Build expenses query with filters
		let expensesQuery = supabase
			.from("expenses")
			.select(`*, merchant:merchants(id, name, domain, logo_url)`, { count: "exact" })
			.eq("user_id", user.id);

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

		// Apply sorting - map transaction_date to expense_date for expenses table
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

		// Build incomes query with filters
		let incomesQuery = supabase
			.from("incomes")
			.select(`*, merchant:merchants(id, name, domain, logo_url)`, { count: "exact" })
			.eq("user_id", user.id);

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

		// Apply sorting - map transaction_date to income_date for incomes table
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

		// Transform expenses to transaction format
		const expenseTransactions: Transaction[] = (expenses || []).map((expense) => ({
			id: expense.id,
			type: "expense" as const,
			amount: -expense.amount, // Negative for expenses
			description: expense.description,
			category: expense.category,
			transaction_date: expense.expense_date,
			recurring_id: expense.recurring_expense_id,
			account_id: expense.account_id,
			created_at: expense.created_at,
			updated_at: expense.updated_at,
			merchant: expense.merchant,
		}));

		// Transform incomes to transaction format
		const incomeTransactions: Transaction[] = (incomes || []).map((income) => ({
			id: income.id,
			type: "income" as const,
			amount: income.amount, // Positive for income
			description: income.description,
			category: income.category,
			transaction_date: income.income_date,
			recurring_id: income.recurring_income_id,
			account_id: income.account_id,
			created_at: income.created_at,
			updated_at: income.updated_at,
			merchant: income.merchant,
		}));

		// Merge all transactions
		let allTransactions: Transaction[] = [...expenseTransactions, ...incomeTransactions];

		// Apply sorting to merged results if sorting by date (since we have two different date fields)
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

		// Calculate total before pagination
		const total = (expensesCount ?? 0) + (incomesCount ?? 0);

		// Apply pagination
		const paginatedTransactions = allTransactions.slice(offset, offset + limit);

		const response: TransactionsResponse = {
			data: paginatedTransactions,
			total,
			page,
			limit,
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
