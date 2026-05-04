"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Repeat, Pencil } from "lucide-react";
import DeleteRecurringDialog, { type DeleteMode } from "./DeleteRecurringDialog";
import EditRecurringDialog from "./EditRecurringDialog";
import EditEntryModal from "./EditEntryModal";
import type { Tables } from "@/lib/database.types";
import type { EditMode } from "@/lib/edit-types";
import type { IncomeWithMerchant } from "@/lib/merchant-types";
import MerchantIcon from "./MerchantIcon";

type Income = IncomeWithMerchant;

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

	// Edit state
	const [editingIncome, setEditingIncome] = useState<Income | null>(null);
	const [showEditRecurringDialog, setShowEditRecurringDialog] = useState(false);
	const [selectedEditMode, setSelectedEditMode] = useState<EditMode>("single");
	const [showEditModal, setShowEditModal] = useState(false);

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

		const handleIncomeUpdated = () => {
			fetchIncomes();
		};

		window.addEventListener("income-created", handleIncomeCreated);
		window.addEventListener("income-updated", handleIncomeUpdated);
		return () => {
			window.removeEventListener("income-created", handleIncomeCreated);
			window.removeEventListener("income-updated", handleIncomeUpdated);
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

	// Edit handlers
	const handleEditClick = (income: Income) => {
		setEditingIncome(income);

		if (income.recurring_income_id) {
			// Show dialog to choose between editing single instance or series
			setShowEditRecurringDialog(true);
		} else {
			// One-time income, directly open edit modal
			setSelectedEditMode("single");
			setShowEditModal(true);
		}
	};

	const handleEditRecurringSelect = (mode: "single" | "series") => {
		setShowEditRecurringDialog(false);

		if (mode === "series") {
			// Default to "future" when editing series (safer default)
			setSelectedEditMode("future");
		} else {
			setSelectedEditMode("single");
		}

		setShowEditModal(true);
	};

	const handleEditSuccess = () => {
		fetchIncomes();
		setShowEditModal(false);
		setEditingIncome(null);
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
						<>
							{/* Desktop table view */}
							<div className="hidden sm:block overflow-x-auto">
								<Table>
									<TableHeader>
									<TableRow>
										<TableHead>Date</TableHead>
										<TableHead>Merchant</TableHead>
										<TableHead>Category</TableHead>
										<TableHead>Type</TableHead>
										<TableHead className="text-right">Amount</TableHead>
										<TableHead className="w-[100px]"></TableHead>
									</TableRow>
									</TableHeader>
									<TableBody>
										{incomes.map((income) => (
									<TableRow key={income.id}>
										<TableCell className="font-medium">
											{formatDate(income.income_date)}
										</TableCell>
										<TableCell>
											<div className="flex items-center gap-2">
												<MerchantIcon
													name={income.merchant?.name || income.description}
													logoUrl={income.merchant?.logo_url}
													size="sm"
												/>
												<span className="truncate max-w-[150px]" title={income.description}>
													{income.description}
												</span>
											</div>
										</TableCell>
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
													<div className="flex items-center justify-end gap-1">
														<Button
															variant="ghost"
															size="icon"
															className="h-8 w-8 text-muted-foreground hover:text-primary"
															onClick={() => handleEditClick(income)}
															aria-label={`Edit ${income.description}`}
														>
															<Pencil className="h-4 w-4" />
														</Button>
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
													</div>
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>

							{/* Mobile card view */}
						<div className="sm:hidden space-y-3">
							{incomes.map((income) => (
								<div
									key={income.id}
									className="rounded-lg border p-3 flex flex-col gap-2"
								>
									<div className="flex items-start justify-between gap-2">
										<div className="flex-1 min-w-0">
											<div className="flex items-center gap-2">
												<MerchantIcon
													name={income.merchant?.name || income.description}
													logoUrl={income.merchant?.logo_url}
													size="sm"
												/>
												<p className="font-medium text-sm truncate">{income.description}</p>
											</div>
											<p className="text-xs text-muted-foreground mt-0.5">
												{formatDate(income.income_date)}
											</p>
										</div>
											<div className="text-right shrink-0">
												<p className="font-semibold text-sm text-green-600 dark:text-green-400">
													{formatAmount(income.amount)}
												</p>
											</div>
										</div>
										<div className="flex items-center justify-between gap-2">
											<div className="flex items-center gap-1.5 flex-wrap">
												<Badge variant="secondary" className="text-xs">
													{categoryLabels[income.category] || income.category}
												</Badge>
												{income.recurring_income_id ? (
													<Badge variant="outline" className="gap-1 text-xs">
														<Repeat className="h-3 w-3" />
														Recurring
													</Badge>
												) : (
													<Badge variant="outline" className="text-xs">One-time</Badge>
												)}
											</div>
											<div className="flex items-center gap-1 shrink-0">
												<Button
													variant="ghost"
													size="icon"
													className="h-8 w-8 text-muted-foreground hover:text-primary"
													onClick={() => handleEditClick(income)}
													aria-label={`Edit ${income.description}`}
												>
													<Pencil className="h-4 w-4" />
												</Button>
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
											</div>
										</div>
									</div>
								))}
							</div>
						</>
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

			<EditRecurringDialog
				open={showEditRecurringDialog}
				onOpenChange={(open) => {
					if (!open) {
						setShowEditRecurringDialog(false);
						setEditingIncome(null);
					}
				}}
				onSelectMode={handleEditRecurringSelect}
				itemType="income"
			/>

			<EditEntryModal
				open={showEditModal}
				onOpenChange={(open) => {
					if (!open) {
						setShowEditModal(false);
						setEditingIncome(null);
					}
				}}
				entry={editingIncome}
				type="income"
				editMode={selectedEditMode}
				onSuccess={handleEditSuccess}
			/>
		</>
	);
}
