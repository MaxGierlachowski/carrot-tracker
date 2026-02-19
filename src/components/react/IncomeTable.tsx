"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Repeat } from "lucide-react";
import type { Tables } from "@/lib/database.types";

type Income = Tables<"incomes">;

/** Maps DB category keys to human-readable labels */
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

/** Maps DB frequency keys to human-readable labels */
const frequencyLabels: Record<string, string> = {
	daily: "Daily",
	weekly: "Weekly",
	monthly: "Monthly",
	yearly: "Yearly",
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

	const handleDelete = async (id: number) => {
		setDeletingId(id);

		try {
			const response = await fetch(`/api/incomes/${id}`, {
				method: "DELETE",
			});

			if (!response.ok) {
				const result = await response.json();
				setError(result.error || "Failed to delete income");
				return;
			}

			// Remove from local state immediately for responsiveness
			setIncomes((prev) => prev.filter((i) => i.id !== id));

			// Notify other components (e.g. SummaryCards) that an income was deleted
			window.dispatchEvent(new CustomEvent("income-deleted"));
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setDeletingId(null);
		}
	};

	/** Formats a date string for display */
	const formatDate = (dateStr: string | null) => {
		if (!dateStr) return "\u2014";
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

	/** Gets the display date for an income (income_date for one-time, start_date for recurring) */
	const getDisplayDate = (income: Income) => {
		return income.is_recurring ? income.start_date : income.income_date;
	};

	return (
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
										{formatDate(getDisplayDate(income))}
									</TableCell>
									<TableCell>{income.description}</TableCell>
									<TableCell>
										<Badge variant="secondary">
											{categoryLabels[income.category] || income.category}
										</Badge>
									</TableCell>
									<TableCell>
										{income.is_recurring ? (
											<Badge variant="outline" className="gap-1">
												<Repeat className="h-3 w-3" />
												{frequencyLabels[income.frequency ?? ""] || income.frequency}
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
											onClick={() => handleDelete(income.id)}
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
	);
}
