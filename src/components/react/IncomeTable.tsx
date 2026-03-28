"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Repeat } from "lucide-react";
import DeleteRecurringDialog, { type DeleteMode } from "./DeleteRecurringDialog";
import type { Tables } from "@/lib/database.types";

type Income = Tables<"incomes">;

const categoryLabels: Record<string, string> = {
	salary: "Salary",
	freelance: "Freelance",
	investment: "Investment",
	rental: "Rental",
	business: "Business",
	gift: "Gift",
	refund: "Refund",
	other: "Other",
};

interface IncomeTableProps {
	startDate?: string;
	endDate?: string;
}

export default function IncomeTable({ startDate, endDate }: IncomeTableProps) {
	const [incomes, setIncomes] = useState<Income[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [deletingId, setDeletingId] = useState<number | null>(null);
	const [deleteDialogIncome, setDeleteDialogIncome] = useState<Income | null>(null);

	const fetchIncomes = useCallback(async () => {
		try {
			const params = new URLSearchParams();
			if (startDate) params.set("startDate", startDate);
			if (endDate) params.set("endDate", endDate);
			const qs = params.toString();
			const response = await fetch(`/api/incomes${qs ? `?${qs}` : ""}`);
			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to fetch incomes");
				return;
			}

			setIncomes(result.data ?? []);
			setError(null);
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsLoading(false);
		}
	}, [startDate, endDate]);

	useEffect(() => {
		fetchIncomes();

		const handleIncomeCreated = () => {
			fetchIncomes();
		};

		window.addEventListener("income-created", handleIncomeCreated);
		return () => {
			window.removeEventListener("income-created", handleIncomeCreated);
		};
	}, [fetchIncomes]);

	const executeDelete = async (id: number, mode: DeleteMode = "single") => {
		setDeletingId(id);

		try {
			const response = await fetch(`/api/incomes/${id}?mode=${mode}`, {
				method: "DELETE",
			});

			if (!response.ok) {
				const result = await response.json();
				setError(result.error || "Failed to delete income");
				return;
			}

			await fetchIncomes();
			window.dispatchEvent(new CustomEvent("income-deleted"));
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setDeletingId(null);
		}
	};

	const handleDeleteClick = (income: Income) => {
		if (income.recurring_income_id) {
			setDeleteDialogIncome(income);
		} else {
			executeDelete(income.id);
		}
	};

	const handleRecurringDeleteConfirm = async (mode: DeleteMode) => {
		if (!deleteDialogIncome) return;
		await executeDelete(deleteDialogIncome.id, mode);
		setDeleteDialogIncome(null);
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
				<CardHeader>
					<CardTitle>Recent Incomes</CardTitle>
					<CardDescription>A list of your recent income transactions</CardDescription>
				</CardHeader>
				<CardContent>
					{isLoading ? (
						<div className="flex items-center justify-center py-12">
							<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
							<span className="ml-2 text-muted-foreground">Loading incomes...</span>
						</div>
					) : error ? (
						<div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
							{error}
						</div>
					) : incomes.length === 0 ? (
						<div className="text-center py-12 text-muted-foreground">
							<p className="text-lg font-medium">No incomes yet</p>
							<p className="text-sm mt-1">Add your first income using the button above.</p>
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
								{incomes.map((income) => (
									<TableRow key={income.id}>
										<TableCell className="font-medium">
											{formatDate(income.income_date)}
										</TableCell>
										<TableCell>{income.description}</TableCell>
										<TableCell>
											<Badge variant="secondary">
												{categoryLabels[income.category] || income.category}
											</Badge>
										</TableCell>
										<TableCell>
											{income.recurring_income_id ? (
												<Badge variant="outline" className="gap-1">
													<Repeat className="h-3 w-3" />
													Recurring
												</Badge>
											) : (
												<Badge variant="outline">One-time</Badge>
											)}
										</TableCell>
										<TableCell className="text-right font-medium text-green-600 dark:text-green-400">
											{formatAmount(income.amount)}
										</TableCell>
										<TableCell>
											<Button
												variant="ghost"
												size="icon"
												className="h-8 w-8 text-muted-foreground hover:text-destructive"
												onClick={() => handleDeleteClick(income)}
												disabled={deletingId === income.id}
												aria-label={`Delete ${income.description}`}
											>
												{deletingId === income.id ? (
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
				open={deleteDialogIncome !== null}
				onOpenChange={(open) => {
					if (!open) setDeleteDialogIncome(null);
				}}
				onConfirm={handleRecurringDeleteConfirm}
				itemType="income"
			/>
		</>
	);
}
