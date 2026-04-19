/**
 * Transaction model with in-memory storage
 * Used for detecting similar transactions when converting to recurring series
 */

export type TransactionType = "expense" | "income";

export interface Transaction {
	id: string;
	name: string;
	amount: number;
	date: string; // ISO date string
	type: TransactionType;
	isRecurring: boolean;
	recurringSeriesId: string | null;
	createdAt: string; // ISO timestamp
	updatedAt: string; // ISO timestamp
}

export interface CreateTransactionInput {
	name: string;
	amount: number;
	date: string;
	type: TransactionType;
}

export interface UpdateTransactionInput {
	name?: string;
	amount?: number;
	date?: string;
	type?: TransactionType;
	isRecurring?: boolean;
	recurringSeriesId?: string | null;
}

// In-memory storage
const transactions: Map<string, Transaction> = new Map();

function generateId(): string {
	return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

function now(): string {
	return new Date().toISOString();
}

/**
 * Create a new transaction
 */
export function createTransaction(input: CreateTransactionInput): Transaction {
	const id = generateId();
	const timestamp = now();

	const transaction: Transaction = {
		id,
		name: input.name,
		amount: input.amount,
		date: input.date,
		type: input.type,
		isRecurring: false,
		recurringSeriesId: null,
		createdAt: timestamp,
		updatedAt: timestamp,
	};

	transactions.set(id, transaction);
	return { ...transaction };
}

/**
 * Get all transactions
 */
export function getAllTransactions(): Transaction[] {
	return Array.from(transactions.values()).sort(
		(a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
	);
}

/**
 * Get a single transaction by ID
 */
export function getTransactionById(id: string): Transaction | null {
	const transaction = transactions.get(id);
	return transaction ? { ...transaction } : null;
}

/**
 * Update a transaction
 */
export function updateTransaction(
	id: string,
	input: UpdateTransactionInput
): Transaction | null {
	const transaction = transactions.get(id);
	if (!transaction) return null;

	const updated: Transaction = {
		...transaction,
		...(input.name !== undefined && { name: input.name }),
		...(input.amount !== undefined && { amount: input.amount }),
		...(input.date !== undefined && { date: input.date }),
		...(input.type !== undefined && { type: input.type }),
		...(input.isRecurring !== undefined && { isRecurring: input.isRecurring }),
		...(input.recurringSeriesId !== undefined && { recurringSeriesId: input.recurringSeriesId }),
		updatedAt: now(),
	};

	transactions.set(id, updated);
	return { ...updated };
}

/**
 * Delete a transaction
 */
export function deleteTransaction(id: string): boolean {
	return transactions.delete(id);
}

/**
 * Link a transaction to a recurring series
 */
export function linkToRecurringSeries(
	transactionId: string,
	seriesId: string
): Transaction | null {
	return updateTransaction(transactionId, {
		isRecurring: true,
		recurringSeriesId: seriesId,
	});
}

/**
 * Unlink a transaction from its recurring series
 */
export function unlinkFromRecurringSeries(transactionId: string): Transaction | null {
	return updateTransaction(transactionId, {
		isRecurring: false,
		recurringSeriesId: null,
	});
}

/**
 * Find similar transactions by name and amount
 * Case-insensitive name matching, exact amount matching
 * @param name - Transaction name to match
 * @param amount - Transaction amount to match
 * @param excludeId - Optional transaction ID to exclude from results
 * @returns Array of matching transactions
 */
export function findSimilarTransactions(
	name: string,
	amount: number,
	excludeId?: string
): Transaction[] {
	const normalizedName = name.toLowerCase().trim();

	return Array.from(transactions.values()).filter((t) => {
		if (excludeId && t.id === excludeId) return false;

		const nameMatch = t.name.toLowerCase().trim() === normalizedName;
		const amountMatch = t.amount === amount;

		return nameMatch && amountMatch;
	});
}

/**
 * Get transactions by recurring series ID
 */
export function getTransactionsBySeriesId(seriesId: string): Transaction[] {
	return Array.from(transactions.values()).filter(
		(t) => t.recurringSeriesId === seriesId
	);
}

/**
 * Clear all transactions (useful for testing)
 */
export function clearAllTransactions(): void {
	transactions.clear();
}

/**
 * Get transaction count
 */
export function getTransactionCount(): number {
	return transactions.size;
}
