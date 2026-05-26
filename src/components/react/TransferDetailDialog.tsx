"use client";

import { useState } from "react";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Unlink2, ArrowRight } from "lucide-react";
import { format } from "date-fns";

interface TransferPair {
	expenseId: number;
	incomeId: number;
	amount: number;
	fromAccountId: number;
	toAccountId: number;
	fromAccountName: string;
	toAccountName: string;
	expenseDate: string;
	incomeDate: string;
	expenseDescription: string;
	incomeDescription: string;
	confidence: number;
	category: string;
	linkId: number | null;
}

interface TransferDetailDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	pair: TransferPair | null;
	onUnlink: (linkId: number) => void;
}

function formatCurrency(value: number): string {
	return new Intl.NumberFormat("de-DE", {
		style: "currency",
		currency: "EUR",
	}).format(Math.abs(value));
}

function formatDate(dateStr: string): string {
	return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
}

const expenseCategoryLabels: Record<string, string> = {
	food: "Food & Dining",
	transport: "Transportation",
	shopping: "Shopping",
	bills: "Bills & Utilities",
	entertainment: "Entertainment",
	health: "Health & Fitness",
	other: "Other",
};

export default function TransferDetailDialog({
	open,
	onOpenChange,
	pair,
	onUnlink,
}: TransferDetailDialogProps) {
	const [isUnlinking, setIsUnlinking] = useState(false);

	const handleUnlink = async () => {
		if (!pair?.linkId) return;
		setIsUnlinking(true);
		try {
			const response = await fetch(`/api/transfer-links/${pair.linkId}`, {
				method: "DELETE",
			});
			if (!response.ok) {
				const result = await response.json();
				console.error("Failed to unlink transfer:", result.error);
				return;
			}
			onUnlink(pair.linkId);
			onOpenChange(false);
		} catch (err) {
			console.error("Error unlinking transfer:", err);
		} finally {
			setIsUnlinking(false);
		}
	};

	if (!pair) return null;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<ArrowRight className="h-5 w-5 text-muted-foreground" />
						Transfer: {pair.fromAccountName} → {pair.toAccountName}
					</DialogTitle>
					<DialogDescription>
						Consolidated transfer of {formatCurrency(pair.amount)}
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4 mt-4">
					<div className="grid grid-cols-2 gap-4">
						<div className="rounded-lg border p-3 bg-destructive/5">
							<div className="text-xs font-semibold text-destructive uppercase mb-2">
								Expense
							</div>
							<div className="text-sm font-medium">{pair.expenseDescription}</div>
							<div className="text-xs text-muted-foreground mt-1">
								{formatDate(pair.expenseDate)}
							</div>
							<div className="text-xs text-muted-foreground mt-0.5">
								From: {pair.fromAccountName}
							</div>
							<Badge variant="secondary" className="mt-2 text-xs">
								{pair.category in expenseCategoryLabels
									? expenseCategoryLabels[pair.category]
									: pair.category}
							</Badge>
							<div className="text-sm font-bold text-destructive mt-2">
								-{formatCurrency(pair.amount)}
							</div>
						</div>

						<div className="rounded-lg border p-3 bg-green-500/5">
							<div className="text-xs font-semibold text-green-600 dark:text-green-400 uppercase mb-2">
								Income
							</div>
							<div className="text-sm font-medium">{pair.incomeDescription}</div>
							<div className="text-xs text-muted-foreground mt-1">
								{formatDate(pair.incomeDate)}
							</div>
							<div className="text-xs text-muted-foreground mt-0.5">
								To: {pair.toAccountName}
							</div>
							<div className="text-xs text-muted-foreground mt-2">
								Match confidence: {pair.confidence}%
							</div>
							<div className="text-sm font-bold text-green-600 dark:text-green-400 mt-2">
								+{formatCurrency(pair.amount)}
							</div>
						</div>
					</div>

					{pair.linkId && (
						<div className="flex justify-end">
							<Button
								variant="outline"
								size="sm"
								onClick={handleUnlink}
								disabled={isUnlinking}
								className="gap-1 text-destructive hover:text-destructive"
							>
								{isUnlinking ? (
									<Loader2 className="h-4 w-4 animate-spin" />
								) : (
									<Unlink2 className="h-4 w-4" />
								)}
								Unlink transactions
							</Button>
						</div>
					)}

					{!pair.linkId && (
						<p className="text-xs text-muted-foreground text-center">
							Auto-detected transfer. Save it to keep it linked across refreshes.
						</p>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
