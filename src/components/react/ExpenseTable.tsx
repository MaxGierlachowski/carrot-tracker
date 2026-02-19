"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Repeat } from "lucide-react";
import type { Tables } from "@/lib/database.types";

type Expense = Tables<"expenses">;

/** Maps DB category keys to human-readable labels */
const categoryLabels: Record<string, string> = {
	food: "Food & Dining",
	transport: "Transportation",
	shopping: "Shopping",
	bills: "Bills & Utilities",
	entertainment: "Entertainment",
	health: "Health & Fitness",
	other: "Other",
};

/** Maps DB frequency keys to human-readable labels */
const frequencyLabels: Record<string, string> = {
	daily: "Daily",
	weekly: "Weekly",
	monthly: "Monthly",
	yearly: "Yearly",
};

interface ExpenseTableProps {
	startDate?: string;
	endDate?: string;
}

export default function ExpenseTable({ startDate, endDate }: ExpenseTableProps) {
	const [expenses, setExpenses] = useState<Expense[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [deletingId, setDeletingId] = useState<number | null>(null);

	const fetchExpenses = useCallback(async () => {
		try {
			const params = new URLSearchParams();
			if (startDate) params.set("startDate", startDate);
			if (endDate) params.set("endDate", endDate);
			const qs = params.toString();
			const response = await fetch(`/api/expenses${qs ? `?${qs}` : ""}`);
			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to fetch expenses");
				return;
			}

			setExpenses(result.data ?? []);
			setError(null);
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsLoading(false);
		}
	}, [startDate, endDate]);

	useEffect(() => {
		fetchExpenses();

		const handleExpenseCreated = () => {
			fetchExpenses();
		};

		window.addEventListener("expense-created", handleExpenseCreated);
		return () => {
			window.removeEventListener("expense-created", handleExpenseCreated);
		};
	}, [fetchExpenses]);

	const handleDelete = async (id: number) => {
		setDeletingId(id);

		try {
			const response = await fetch(`/api/expenses/${id}`, {
				method: "DELETE",
			});

			if (!response.ok) {
				const result = await response.json();
				setError(result.error || "Failed to delete expense");
				return;
			}

			// Remove from local state immediately for responsiveness
			setExpenses((prev) => prev.filter((e) => e.id !== id));

			// Notify other components (e.g. SummaryCards) that an expense was deleted
			window.dispatchEvent(new CustomEvent("expense-deleted"));
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setDeletingId(null);
		}
	};

	/** Formats a date string for display */
	const formatDate = (dateStr: string | null) => {
		if (!dateStr) return "—";
		return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
		});
	};

	/** Formats an amount as currency */
	const formatAmount = (amount: number) => {
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: "USD",
		}).format(amount);
	};

	/** Gets the display date for an expense (expense_date for one-time, start_date for recurring) */
	const getDisplayDate = (expense: Expense) => {
		return expense.is_recurring ? expense.start_date : expense.expense_date;
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>Recent Expenses</CardTitle>
				<CardDescription>A list of your recent spending transactions</CardDescription>
			</CardHeader>
			<CardContent>
				{isLoading ? (
					<div className="flex items-center justify-center py-12">
						<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
						<span className="ml-2 text-muted-foreground">Loading expenses...</span>
					</div>
				) : error ? (
					<div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
						{error}
					</div>
				) : expenses.length === 0 ? (
					<div className="text-center py-12 text-muted-foreground">
						<p className="text-lg font-medium">No expenses yet</p>
						<p className="text-sm mt-1">Add your first expense using the form above.</p>
					</div>
				) : (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Date</TableHead>
								<TableHead>Description</TableHead>
								<TableHead>Category</TableHead>
								<TableHead>Type</TableHead>
								<TableHead className="text-right">Amount</TableHead>
								<TableHead className="w-[50px]"></TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{expenses.map((expense) => (
								<TableRow key={expense.id}>
									<TableCell className="font-medium">
										{formatDate(getDisplayDate(expense))}
									</TableCell>
									<TableCell>{expense.description}</TableCell>
									<TableCell>
										<Badge variant="secondary">
											{categoryLabels[expense.category] || expense.category}
										</Badge>
									</TableCell>
									<TableCell>
										{expense.is_recurring ? (
											<Badge variant="outline" className="gap-1">
												<Repeat className="h-3 w-3" />
												{frequencyLabels[expense.frequency ?? ""] || expense.frequency}
											</Badge>
										) : (
											<Badge variant="outline">One-time</Badge>
										)}
									</TableCell>
									<TableCell className="text-right font-medium">
										{formatAmount(expense.amount)}
									</TableCell>
									<TableCell>
										<Button
											variant="ghost"
											size="icon"
											className="h-8 w-8 text-muted-foreground hover:text-destructive"
											onClick={() => handleDelete(expense.id)}
											disabled={deletingId === expense.id}
											aria-label={`Delete ${expense.description}`}
										>
											{deletingId === expense.id ? (
												<Loader2 className="h-4 w-4 animate-spin" />
											) : (
												<Trash2 className="h-4 w-4" />
											)}
										</Button>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				)}
			</CardContent>
		</Card>
	);
}
