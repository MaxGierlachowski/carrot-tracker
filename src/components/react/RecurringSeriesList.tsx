"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Trash2, Repeat, Calendar, ArrowRight } from "lucide-react";
import DeleteRecurringDialog, { type DeleteMode } from "./DeleteRecurringDialog";
import EditRecurringDialog from "./EditRecurringDialog";
import type { EditMode } from "@/lib/edit-types";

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

type FilterType = "all" | "expenses" | "incomes";

const frequencyLabels: Record<string, string> = {
	daily: "Daily",
	weekly: "Weekly",
	monthly: "Monthly",
	yearly: "Yearly",
};

const expenseCategoryLabels: Record<string, string> = {
	food: "Food & Dining",
	transport: "Transportation",
	shopping: "Shopping",
	bills: "Bills & Utilities",
	entertainment: "Entertainment",
	health: "Health & Fitness",
	other: "Other",
};

const incomeCategoryLabels: Record<string, string> = {
	salary: "Salary",
	freelance: "Freelance",
	investment: "Investment",
	rental: "Rental",
	business: "Business",
	gift: "Gift",
	refund: "Refund",
	other: "Other",
};

export default function RecurringSeriesList() {
	const [series, setSeries] = useState<RecurringSeries[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [filter, setFilter] = useState<FilterType>("all");
	const [deletingId, setDeletingId] = useState<number | null>(null);
	const [deletingType, setDeletingType] = useState<"expense" | "income" | null>(null);
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);
	const [editingSeries, setEditingSeries] = useState<RecurringSeries | null>(null);
	const [showEditDialog, setShowEditDialog] = useState(false);
	const [selectedEditMode, setSelectedEditMode] = useState<EditMode>("single");

	const fetchSeries = useCallback(async () => {
		setIsLoading(true);
		try {
			const response = await fetch("/api/recurring");
			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to fetch recurring series");
				return;
			}

			setSeries(result.data ?? []);
			setError(null);
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		fetchSeries();

		// Listen for updates
		const handleExpenseUpdated = () => fetchSeries();
		const handleIncomeUpdated = () => fetchSeries();
		const handleExpenseDeleted = () => fetchSeries();
		const handleIncomeDeleted = () => fetchSeries();

		window.addEventListener("expense-updated", handleExpenseUpdated);
		window.addEventListener("income-updated", handleIncomeUpdated);
		window.addEventListener("expense-deleted", handleExpenseDeleted);
		window.addEventListener("income-deleted", handleIncomeDeleted);

		return () => {
			window.removeEventListener("expense-updated", handleExpenseUpdated);
			window.removeEventListener("income-updated", handleIncomeUpdated);
			window.removeEventListener("expense-deleted", handleExpenseDeleted);
			window.removeEventListener("income-deleted", handleIncomeDeleted);
		};
	}, [fetchSeries]);

	const handleDeleteClick = (s: RecurringSeries) => {
		setDeletingId(s.id);
		setDeletingType(s.type);
		setShowDeleteDialog(true);
	};

	const handleDeleteConfirm = async (mode: DeleteMode) => {
		if (!deletingId || !deletingType) return;

		try {
			const endpoint =
				deletingType === "expense"
					? `/api/expenses/${deletingId}?mode=${mode}`
					: `/api/incomes/${deletingId}?mode=${mode}`;

			const response = await fetch(endpoint, {
				method: "DELETE",
			});

			if (!response.ok) {
				const result = await response.json();
				setError(result.error || `Failed to delete ${deletingType}`);
				return;
			}

			await fetchSeries();
			window.dispatchEvent(new CustomEvent(`${deletingType}-deleted`));
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setDeletingId(null);
			setDeletingType(null);
			setShowDeleteDialog(false);
		}
	};

	const handleEditClick = (s: RecurringSeries) => {
		setEditingSeries(s);
		setShowEditDialog(true);
	};

	const handleEditSelect = (mode: "single" | "series") => {
		setShowEditDialog(false);
		setSelectedEditMode(mode === "series" ? "future" : "single");
		// Note: Actual edit would need a different approach for recurring series
		// This is a simplified version
		alert(`Edit ${mode} clicked. Full edit implementation would open an edit form.`);
		setEditingSeries(null);
	};

	const formatAmount = (amount: number, type: string) => {
		const formatted = new Intl.NumberFormat("de-DE", {
			style: "currency",
			currency: "EUR",
		}).format(amount);
		return type === "expense" ? `-${formatted}` : `+${formatted}`;
	};

	const getCategoryLabel = (s: RecurringSeries) => {
		if (s.type === "expense") {
			return expenseCategoryLabels[s.category] || s.category;
		}
		return incomeCategoryLabels[s.category] || s.category;
	};

	const formatDate = (dateStr: string) => {
		return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
		});
	};

	const filteredSeries = series.filter((s) => {
		if (filter === "all") return true;
		if (filter === "expenses") return s.type === "expense";
		if (filter === "incomes") return s.type === "income";
		return true;
	});

	const activeSeries = filteredSeries.filter((s) => !s.end_date || new Date(s.end_date) >= new Date());
	const endedSeries = filteredSeries.filter((s) => s.end_date && new Date(s.end_date) < new Date());

	return (
		<>
			<Card>
				<CardHeader className="flex flex-row items-center justify-between">
					<div>
						<CardTitle>Recurring Series</CardTitle>
						<CardDescription>Manage your recurring expenses and income</CardDescription>
					</div>
					<Tabs value={filter} onValueChange={(value) => setFilter(value as FilterType)}>
						<TabsList className="h-8">
							<TabsTrigger value="all" className="text-xs px-3">
								All
							</TabsTrigger>
							<TabsTrigger value="expenses" className="text-xs px-3">
								Expenses
							</TabsTrigger>
							<TabsTrigger value="incomes" className="text-xs px-3">
								Income
							</TabsTrigger>
						</TabsList>
					</Tabs>
				</CardHeader>
				<CardContent>
					{isLoading ? (
						<div className="flex items-center justify-center py-12">
							<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
							<span className="ml-2 text-muted-foreground">Loading series...</span>
						</div>
					) : error ? (
						<div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
							{error}
						</div>
					) : filteredSeries.length === 0 ? (
						<div className="text-center py-12 text-muted-foreground">
							<p className="text-lg font-medium">
								{filter === "all" ? "No recurring series yet" : `No ${filter} series found`}
							</p>
							<p className="text-sm mt-1">
								Convert transactions to recurring from the tracker page.
							</p>
						</div>
					) : (
						<div className="space-y-8">
							{/* Active Series */}
							{activeSeries.length > 0 && (
								<div>
									<h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
										<Repeat className="h-4 w-4" />
										Active Series ({activeSeries.length})
									</h3>
									<div className="space-y-3">
										{activeSeries.map((s) => (
											<div
												key={`${s.type}-${s.id}`}
												className="rounded-lg border p-4 hover:border-primary/50 transition-colors"
											>
												<div className="flex items-start justify-between gap-4">
													<div className="flex-1 min-w-0">
														<div className="flex items-center gap-2 flex-wrap">
															<p className="font-medium truncate">{s.description}</p>
															<Badge
																variant={s.type === "expense" ? "destructive" : "default"}
																className="shrink-0"
															>
																{s.type === "expense" ? "Expense" : "Income"}
															</Badge>
															<Badge variant="secondary" className="shrink-0">
																{frequencyLabels[s.frequency]}
															</Badge>
														</div>
														<div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground flex-wrap">
															<Badge variant="outline">{getCategoryLabel(s)}</Badge>
															<span className="flex items-center gap-1">
																<Calendar className="h-3 w-3" />
																Started {formatDate(s.start_date)}
															</span>
															{s.transaction_count > 0 && (
																<span className="flex items-center gap-1">
																	<ArrowRight className="h-3 w-3" />
																	{s.transaction_count} linked transaction
																	{s.transaction_count !== 1 ? "s" : ""}
																</span>
															)}
														</div>
													</div>
													<div className="text-right shrink-0">
														<p
															className={`font-semibold ${
																s.type === "expense"
																	? "text-red-600 dark:text-red-400"
																	: "text-green-600 dark:text-green-400"
															}`}
														>
															{formatAmount(s.amount, s.type)}
														</p>
														<div className="flex items-center justify-end gap-1 mt-2">
															<Button
																variant="ghost"
																size="icon"
																className="h-8 w-8 text-muted-foreground hover:text-destructive"
																onClick={() => handleDeleteClick(s)}
																	disabled={deletingId === s.id}
																	aria-label={`Delete ${s.description}`}
																>
																{deletingId === s.id ? (
																	<Loader2 className="h-4 w-4 animate-spin" />
																) : (
																	<Trash2 className="h-4 w-4" />
																)}
																</Button>
														</div>
													</div>
												</div>
											</div>
										))}
									</div>
								</div>
							)}

							{/* Ended Series */}
							{endedSeries.length > 0 && (
								<div>
									<h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
										<Calendar className="h-4 w-4" />
										Ended Series ({endedSeries.length})
									</h3>
									<div className="space-y-3 opacity-60">
										{endedSeries.map((s) => (
											<div key={`${s.type}-${s.id}`} className="rounded-lg border p-4">
												<div className="flex items-start justify-between gap-4">
													<div className="flex-1 min-w-0">
														<div className="flex items-center gap-2 flex-wrap">
															<p className="font-medium truncate">{s.description}</p>
															<Badge variant="outline" className="shrink-0">
																Ended
															</Badge>
														</div>
														<p className="text-sm text-muted-foreground mt-1">
															Ended {formatDate(s.end_date!)}
														</p>
													</div>
													<div className="text-right shrink-0">
														<p className="font-semibold text-muted-foreground">
															{formatAmount(s.amount, s.type)}
														</p>
													</div>
												</div>
											</div>
										))}
									</div>
								</div>
							)}
						</div>
					)}
				</CardContent>
			</Card>

			<DeleteRecurringDialog
				open={showDeleteDialog}
				onOpenChange={(open) => {
					if (!open) {
						setShowDeleteDialog(false);
						setDeletingId(null);
						setDeletingType(null);
					}
				}}
				onConfirm={handleDeleteConfirm}
				itemType={deletingType || "expense"}
			/>

			<EditRecurringDialog
				open={showEditDialog}
				onOpenChange={(open) => {
					if (!open) {
						setShowEditDialog(false);
						setEditingSeries(null);
					}
				}}
				onSelectMode={handleEditSelect}
				itemType={editingSeries?.type || "expense"}
			/>
		</>
	);
}
