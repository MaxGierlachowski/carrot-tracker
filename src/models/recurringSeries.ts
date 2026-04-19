/**
 * Recurring Series model with in-memory storage
 * Manages recurring transaction series and their linked transactions
 */

import type { Transaction, TransactionType } from "./transaction";
import {
	getTransactionById,
	updateTransaction,
	getTransactionsBySeriesId,
} from "./transaction";

export type Frequency = "daily" | "weekly" | "monthly" | "yearly";

export interface RecurringSeries {
	id: string;
	name: string;
	amount: number;
	type: TransactionType;
	frequency: Frequency;
	startDate: string; // ISO date string
	createdAt: string; // ISO timestamp
	updatedAt: string; // ISO timestamp
}

export interface CreateRecurringSeriesInput {
	name: string;
	amount: number;
	type: TransactionType;
	frequency: Frequency;
	startDate: string;
	transactionIds?: string[]; // Initial transactions to link
}

export interface UpdateRecurringSeriesInput {
	name?: string;
	amount?: number;
	type?: TransactionType;
	frequency?: Frequency;
	startDate?: string;
}

export interface RecurringSeriesWithTransactions extends RecurringSeries {
	transactions: Transaction[];
}

// In-memory storage
const recurringSeries: Map<string, RecurringSeries> = new Map();

function generateId(): string {
	return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

function now(): string {
	return new Date().toISOString();
}

/**
 * Create a new recurring series
 * Optionally links transactions to the series
 */
export function createRecurringSeries(
	input: CreateRecurringSeriesInput
): RecurringSeries {
	const id = generateId();
	const timestamp = now();

	const series: RecurringSeries = {
		id,
		name: input.name,
		amount: input.amount,
		type: input.type,
		frequency: input.frequency,
		startDate: input.startDate,
		createdAt: timestamp,
		updatedAt: timestamp,
	};

	recurringSeries.set(id, series);

	// Link transactions if provided
	if (input.transactionIds && input.transactionIds.length > 0) {
		for (const transactionId of input.transactionIds) {
			updateTransaction(transactionId, {
				isRecurring: true,
				recurringSeriesId: id,
			});
		}
	}

	return { ...series };
}

/**
 * Get all recurring series
 */
export function getAllRecurringSeries(): RecurringSeries[] {
	return Array.from(recurringSeries.values()).sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
	);
}

/**
 * Get a single recurring series by ID
 */
export function getRecurringSeriesById(id: string): RecurringSeries | null {
	const series = recurringSeries.get(id);
	return series ? { ...series } : null;
}

/**
 * Get a recurring series with its linked transactions
 */
export function getRecurringSeriesWithTransactions(
	id: string
): RecurringSeriesWithTransactions | null {
	const series = recurringSeries.get(id);
	if (!series) return null;

	const transactions = getTransactionsBySeriesId(id);

	return {
		...series,
		transactions,
	};
}

/**
 * Update a recurring series
 */
export function updateRecurringSeries(
	id: string,
	input: UpdateRecurringSeriesInput
): RecurringSeries | null {
	const series = recurringSeries.get(id);
	if (!series) return null;

	const updated: RecurringSeries = {
		...series,
		...(input.name !== undefined && { name: input.name }),
		...(input.amount !== undefined && { amount: input.amount }),
		...(input.type !== undefined && { type: input.type }),
		...(input.frequency !== undefined && { frequency: input.frequency }),
		...(input.startDate !== undefined && { startDate: input.startDate }),
		updatedAt: now(),
	};

	recurringSeries.set(id, updated);
	return { ...updated };
}

/**
 * Delete a recurring series
 * Unlinks all associated transactions
 */
export function deleteRecurringSeries(id: string): boolean {
	const series = recurringSeries.get(id);
	if (!series) return false;

	// Unlink all transactions
	const transactions = getTransactionsBySeriesId(id);
	for (const transaction of transactions) {
		updateTransaction(transaction.id, {
			isRecurring: false,
			recurringSeriesId: null,
		});
	}

	return recurringSeries.delete(id);
}

/**
 * Link a transaction to a recurring series
 */
export function linkTransactionToSeries(
	seriesId: string,
	transactionId: string
): boolean {
	const series = recurringSeries.get(seriesId);
	if (!series) return false;

	const transaction = getTransactionById(transactionId);
	if (!transaction) return false;

	updateTransaction(transactionId, {
		isRecurring: true,
		recurringSeriesId: seriesId,
	});

	return true;
}

/**
 * Unlink a transaction from its recurring series
 */
export function unlinkTransactionFromSeries(transactionId: string): boolean {
	const transaction = getTransactionById(transactionId);
	if (!transaction) return false;

	updateTransaction(transactionId, {
		isRecurring: false,
		recurringSeriesId: null,
	});

	return true;
}

/**
 * Get the count of linked transactions for a series
 */
export function getLinkedTransactionCount(seriesId: string): number {
	return getTransactionsBySeriesId(seriesId).length;
}

/**
 * Clear all recurring series (useful for testing)
 */
export function clearAllRecurringSeries(): void {
	recurringSeries.clear();
}

/**
 * Get recurring series count
 */
export function getRecurringSeriesCount(): number {
	return recurringSeries.size;
}
