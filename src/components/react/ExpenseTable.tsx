"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Repeat, AlertTriangle } from "lucide-react";
import DeleteRecurringDialog, { type DeleteMode } from "./DeleteRecurringDialog";
import type { Tables } from "@/lib/database.types";

type Expense = Tables<"expenses">;

const categoryLabels: Record<string, string> = {
	food: "Food & Dining",
	transport: "Transportation",
	shopping: "Shopping",
	bills: "Bills & Utilities",
	entertainment: "Entertainment",
	health: "Health & Fitness",
	other: "Other",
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
	const [deleteDialogExpense, setDeleteDialogExpense] = useState<Expense | null>(null);
	const [isClearingAll, setIsClearingAll] = useState(false);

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

	const executeDelete = async (id: number, mode: DeleteMode = "single") => {
		setDeletingId(id);

		try {
			const response = await fetch(`/api/expenses/${id}?mode=${mode}`, {
				method: "DELETE",
			});

			if (!response.ok) {
				const result = await response.json();
				setError(result.error || "Failed to delete expense");
				return;
			}

			await fetchExpenses();
			window.dispatchEvent(new CustomEvent("expense-deleted"));
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setDeletingId(null);
		}
	};

	const handleDeleteClick = (expense: Expense) => {
		if (expense.recurring_expense_id) {
			setDeleteDialogExpense(expense);
		} else {
			executeDelete(expense.id);
		}
	};

	const handleRecurringDeleteConfirm = async (mode: DeleteMode) => {
		if (!deleteDialogExpense) return;
		await executeDelete(deleteDialogExpense.id, mode);
		setDeleteDialogExpense(null);
	};

	const handleClearAllData = async () => {
		if (!confirm("WARNING: This will delete ALL your expenses and incomes. This action cannot be undone. Are you sure?")) {
			return;
		}

		setIsClearingAll(true);
		try {
			const response = await fetch("/api/admin/clear-data", {
				method: "POST",
			});

			if (!response.ok) {
				const result = await response.json();
				setError(result.error || "Failed to clear data");
				return;
			}

			await fetchExpenses();
			window.dispatchEvent(new CustomEvent("expense-deleted"));
			window.dispatchEvent(new CustomEvent("income-deleted"));
			alert("All expenses and incomes have been deleted!");
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsClearingAll(false);
		}
	};

	const formatDate = (dateStr: string) => {
		return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
		});
	};

	const formatAmount = (amount: number) => {
		return new Intl.NumberFormat("de-DE", {
			style: "currency",
			currency: "EUR",
		}).format(amount);
	};

	return (
		<>
			<Card>
				<CardHeader className="flex flex-row items-center justify-between">
					<div>
						<CardTitle>Recent Expenses</CardTitle>
						<CardDescription>A list of your recent spending transactions</CardDescription>
					</div>
					<Button
						variant="destructive"
						size="sm"
						onClick={handleClearAllData}
						disabled={isClearingAll || expenses.length === 0}
						className="gap-2"
					>
						{isClearingAll ? (
							<Loader2 className="h-4 w-4 animate-spin" />
						) : (
							<AlertTriangle className="h-4 w-4" />
						)}
						Clear All Data
					</Button>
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
											{formatDate(expense.expense_date)}
										</TableCell>
										<TableCell>{expense.description}</TableCell>
										<TableCell>
											<Badge variant="secondary">
												{categoryLabels[expense.category] || expense.category}
											</Badge>
										</TableCell>
										<TableCell>
											{expense.recurring_expense_id ? (
												<Badge variant="outline" className="gap-1">
													<Repeat className="h-3 w-3" />
													Recurring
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
												onClick={() => handleDeleteClick(expense)}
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

			<DeleteRecurringDialog
				open={deleteDialogExpense !== null}
				onOpenChange={(open) => {
					if (!open) setDeleteDialogExpense(null);
				}}
				onConfirm={handleRecurringDeleteConfirm}
				itemType="expense"
			/>
		</>
	);
}
