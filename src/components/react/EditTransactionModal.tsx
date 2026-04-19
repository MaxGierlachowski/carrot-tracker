"use client";

import { useState, useEffect, type FormEvent } from "react";
import { X, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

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
}

interface EditTransactionModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	transaction: Transaction | null;
	onSuccess: () => void;
}

const expenseCategories = [
	{ value: "food", label: "Food & Dining" },
	{ value: "transport", label: "Transportation" },
	{ value: "shopping", label: "Shopping" },
	{ value: "bills", label: "Bills & Utilities" },
	{ value: "entertainment", label: "Entertainment" },
	{ value: "health", label: "Health & Fitness" },
	{ value: "other", label: "Other" },
];

const incomeCategories = [
	{ value: "salary", label: "Salary" },
	{ value: "freelance", label: "Freelance" },
	{ value: "investment", label: "Investment" },
	{ value: "rental", label: "Rental" },
	{ value: "business", label: "Business" },
	{ value: "gift", label: "Gift" },
	{ value: "refund", label: "Refund" },
	{ value: "other", label: "Other" },
];

export default function EditTransactionModal({
	open,
	onOpenChange,
	transaction,
	onSuccess,
}: EditTransactionModalProps) {
	const [description, setDescription] = useState("");
	const [amount, setAmount] = useState("");
	const [category, setCategory] = useState("");
	const [transactionDate, setTransactionDate] = useState("");
	const [accountId, setAccountId] = useState<string>("");
	const [accounts, setAccounts] = useState<{ id: number; name: string }[]>([]);
	const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);

	const isRecurring = transaction?.recurring_id !== null;
	const categories = transaction?.type === "expense" ? expenseCategories : incomeCategories;

	// Fetch accounts
	useEffect(() => {
		const fetchAccounts = async () => {
			try {
				setIsLoadingAccounts(true);
				const response = await fetch("/api/accounts");
				if (response.ok) {
					const data = await response.json();
					setAccounts(data.accounts || []);
				}
			} catch (err) {
				console.error("Failed to fetch accounts:", err);
			} finally {
				setIsLoadingAccounts(false);
			}
		};
		fetchAccounts();
	}, []);

	// Initialize form when transaction changes
	useEffect(() => {
		if (transaction) {
			setDescription(transaction.description);
			setAmount(Math.abs(transaction.amount).toString());
			setCategory(transaction.category);
			setTransactionDate(transaction.transaction_date);
			setAccountId(transaction.account_id ? String(transaction.account_id) : "");
			setError(null);
			setSuccess(null);
		}
	}, [transaction]);

	const handleSubmit = async (e: FormEvent) => {
		e.preventDefault();
		if (!transaction) return;

		setIsSubmitting(true);
		setError(null);
		setSuccess(null);

		try {
			const response = await fetch(`/api/transactions/${transaction.id}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					description: description.trim(),
					amount: parseFloat(amount),
					category,
					transaction_date: transactionDate,
					account_id: accountId ? parseInt(accountId, 10) : null,
				}),
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to update transaction");
				return;
			}

			setSuccess("Transaction updated successfully!");

			// Dispatch event for other components
			const eventType = transaction.type === "expense" ? "expense-updated" : "income-updated";
			window.dispatchEvent(new CustomEvent(eventType));

			if (onSuccess) {
				onSuccess();
			}

			// Close after brief delay
			setTimeout(() => {
				onOpenChange(false);
			}, 1000);
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsSubmitting(false);
		}
	};

	const handleCancel = () => {
		onOpenChange(false);
	};

	if (!transaction) return null;

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>
						Edit {transaction.type === "expense" ? "Expense" : "Income"}
						{isRecurring && (
							<span className="ml-2 text-sm font-normal text-muted-foreground">(Recurring)</span>
						)}
					</DialogTitle>
					<DialogDescription>
						Update the transaction details below.
					</DialogDescription>
				</DialogHeader>

				<form onSubmit={handleSubmit} className="space-y-4 mt-4">
					{/* Feedback messages */}
					{error && (
						<div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
							{error}
						</div>
					)}
					{success && (
						<div className="rounded-md bg-green-500/10 border border-green-500/20 px-4 py-3 text-sm text-green-700 dark:text-green-400">
							{success}
						</div>
					)}

					<div className="space-y-2">
						<Label htmlFor="description">Description</Label>
						<Input
							id="description"
							placeholder="e.g., Groceries, Salary, etc."
							value={description}
							onChange={(e) => setDescription(e.target.value)}
							required
							disabled={isSubmitting}
						/>
					</div>

					<div className="grid gap-4 grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="amount">Amount</Label>
							<Input
								id="amount"
								type="number"
								placeholder="0.00"
								step="0.01"
								min="0.01"
								value={amount}
								onChange={(e) => setAmount(e.target.value)}
								required
								disabled={isSubmitting}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="date">Date</Label>
							<Input
								id="date"
								type="date"
								value={transactionDate}
								onChange={(e) => setTransactionDate(e.target.value)}
								required
								disabled={isSubmitting}
							/>
						</div>
					</div>

					<div className="grid gap-4 grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="category">Category</Label>
							<Select value={category} onValueChange={setCategory} required disabled={isSubmitting}>
								<SelectTrigger id="category">
									<SelectValue placeholder="Select category" />
								</SelectTrigger>
								<SelectContent>
									{categories.map((cat) => (
										<SelectItem key={cat.value} value={cat.value}>
											{cat.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="account">Account</Label>
							<Select
								value={accountId}
								onValueChange={setAccountId}
								disabled={isLoadingAccounts || isSubmitting}
							>
								<SelectTrigger id="account">
									<SelectValue placeholder={isLoadingAccounts ? "Loading..." : "Select account"} />
								</SelectTrigger>
								<SelectContent>
									{accounts.map((account) => (
										<SelectItem key={account.id} value={String(account.id)}>
											{account.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>

					<div className="flex gap-2 pt-4">
						<Button type="submit" disabled={isSubmitting} className="flex-1">
							{isSubmitting ? (
								<Loader2 className="mr-2 h-4 w-4 animate-spin" />
							) : (
								<Save className="mr-2 h-4 w-4" />
							)}
							{isSubmitting ? "Saving..." : "Save Changes"}
						</Button>
						<Button
							type="button"
							variant="outline"
							onClick={handleCancel}
							disabled={isSubmitting}
						>
							<X className="mr-2 h-4 w-4" />
							Cancel
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
