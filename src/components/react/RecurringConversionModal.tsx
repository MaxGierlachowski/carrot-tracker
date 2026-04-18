"use client";

import { useState, useCallback } from "react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Loader2, ArrowLeft, ArrowRight, Check, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Transaction {
	id: number;
	type: "expense" | "income";
	amount: number;
	description: string;
	transaction_date: string;
	category: string;
}

interface SourceTransaction {
	id: number;
	type: "expense" | "income";
	amount: number;
	description: string;
	transaction_date: string;
	category: string;
}

interface RecurringConversionModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	sourceTransaction: SourceTransaction | null;
	onSuccess: () => void;
}

type Step = "detecting" | "selection" | "configuration" | "creating" | "success";

const frequencyLabels: Record<string, string> = {
	daily: "Daily",
	weekly: "Weekly",
	monthly: "Monthly",
	yearly: "Yearly",
};

const categoryOptions: Record<string, string[]> = {
	expense: ["food", "transport", "shopping", "bills", "entertainment", "health", "other"],
	income: ["salary", "freelance", "investment", "rental", "business", "gift", "refund", "other"],
};

export default function RecurringConversionModal({
	open,
	onOpenChange,
	sourceTransaction,
	onSuccess,
}: RecurringConversionModalProps) {
	const [step, setStep] = useState<Step>("detecting");
	const [similarTransactions, setSimilarTransactions] = useState<Transaction[]>([]);
	const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	// Configuration form state
	const [seriesName, setSeriesName] = useState("");
	const [frequency, setFrequency] = useState<string>("monthly");
	const [startDate, setStartDate] = useState<string>("");
	const [endDate, setEndDate] = useState<string>("");
	const [category, setCategory] = useState<string>("");

	const resetState = useCallback(() => {
		setStep("detecting");
		setSimilarTransactions([]);
		setSelectedIds(new Set());
		setError(null);
		setSeriesName("");
		setFrequency("monthly");
		setStartDate("");
		setEndDate("");
		setCategory("");
	}, []);

	const handleOpenChange = (newOpen: boolean) => {
		if (!newOpen) {
			resetState();
		}
		onOpenChange(newOpen);
	};

	// Step 1: Detect similar transactions
	const detectSimilar = async () => {
		if (!sourceTransaction) return;

		setIsLoading(true);
		setError(null);

		try {
			const response = await fetch("/api/transactions/detect-similar", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					transactionId: sourceTransaction.id,
					transactionType: sourceTransaction.type,
				}),
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to detect similar transactions");
				return;
			}

			const similar = result.data || [];
			setSimilarTransactions(similar);

			// Pre-select all similar transactions plus the source
			const allIds = new Set([sourceTransaction.id, ...similar.map((t: Transaction) => t.id)]);
			setSelectedIds(allIds);

			// Initialize form with source transaction data
			setSeriesName(sourceTransaction.description);
			setCategory(sourceTransaction.category || "other");

			// Set start date to earliest selected transaction
			const allTransactions = [sourceTransaction, ...similar];
			const earliestDate = allTransactions
				.map((t) => t.transaction_date)
				.sort()[0];
			setStartDate(earliestDate);

			setStep(similar.length > 0 ? "selection" : "configuration");
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsLoading(false);
		}
	};

	// Start detection when modal opens
	const handleModalOpen = () => {
		if (open && step === "detecting" && sourceTransaction) {
			detectSimilar();
		}
	};

	// Toggle transaction selection
	const toggleSelection = (id: number) => {
		const newSelected = new Set(selectedIds);
		if (newSelected.has(id)) {
			newSelected.delete(id);
		} else {
			newSelected.add(id);
		}
		setSelectedIds(newSelected);
	};

	// Select/deselect all
	const toggleAll = () => {
		if (selectedIds.size === similarTransactions.length + 1) {
			// Deselect all except source
			setSelectedIds(new Set([sourceTransaction?.id || 0]));
		} else {
			// Select all
			const allIds = new Set([
				sourceTransaction?.id || 0,
				...similarTransactions.map((t) => t.id),
			]);
			setSelectedIds(allIds);
		}
	};

	// Create recurring series
	const handleCreateSeries = async () => {
		if (!sourceTransaction || selectedIds.size === 0) return;

		setIsLoading(true);
		setError(null);
		setStep("creating");

		try {
			const response = await fetch("/api/recurring/convert", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: seriesName,
					amount: sourceTransaction.amount,
					type: sourceTransaction.type,
					frequency,
					startDate,
					endDate: endDate || undefined,
					transactionIds: Array.from(selectedIds),
					category,
				}),
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to create recurring series");
				setStep("configuration");
				return;
			}

			setStep("success");
			onSuccess();
		} catch {
			setError("Network error. Please try again.");
			setStep("configuration");
		} finally {
			setIsLoading(false);
		}
	};

	const formatDate = (dateStr: string) => {
		return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
			year: "numeric",
			month: "short",
			day: "numeric",
		});
	};

	const formatAmount = (amount: number, type: string) => {
		const formatted = new Intl.NumberFormat("de-DE", {
			style: "currency",
			currency: "EUR",
		}).format(amount);
		return type === "expense" ? `-${formatted}` : `+${formatted}`;
	};

	const isSourceTransaction = (id: number) => id === sourceTransaction?.id;

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="sm:max-w-[600px]" onOpenAutoFocus={handleModalOpen}>
				<DialogHeader>
					<div className="flex items-center gap-2">
						<Repeat className="h-5 w-5 text-primary" />
						<DialogTitle>Convert to Recurring Series</DialogTitle>
					</div>
					<DialogDescription>
						{step === "detecting" && "Searching for similar transactions..."}
						{step === "selection" && "Select transactions to include in this recurring series"}
						{step === "configuration" && "Configure your recurring series settings"}
						{step === "creating" && "Creating recurring series..."}
						{step === "success" && "Recurring series created successfully!"}
					</DialogDescription>
				</DialogHeader>

				{error && (
					<div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive mb-4">
						{error}
					</div>
				)}

				{step === "detecting" && (
					<div className="flex flex-col items-center justify-center py-12">
						<Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
						<p className="text-muted-foreground">Searching for similar transactions...</p>
					</div>
				)}

				{step === "selection" && (
					<div className="space-y-4">
						<div className="flex items-center justify-between">
							<p className="text-sm text-muted-foreground">
								Found {similarTransactions.length} similar transaction
								{similarTransactions.length !== 1 ? "s" : ""}
							</p>
							<Button variant="outline" size="sm" onClick={toggleAll}>
								{selectedIds.size === similarTransactions.length + 1
									? "Deselect All"
									: "Select All"}
							</Button>
						</div>

						<ScrollArea className="h-[300px] rounded-md border">
							<div className="p-4 space-y-3">
								{/* Source transaction */}
								{sourceTransaction && (
									<div className="flex items-start gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
										<Checkbox
											checked={selectedIds.has(sourceTransaction.id)}
											onCheckedChange={() => {}}
											disabled
										/>
										<div className="flex-1 min-w-0">
											<div className="flex items-center gap-2">
												<p className="font-medium truncate">{sourceTransaction.description}</p>
												<Badge variant="secondary" className="shrink-0">
													Current
												</Badge>
											</div>
											<p className="text-sm text-muted-foreground">
												{formatDate(sourceTransaction.transaction_date)} ·{" "}
												<span
													className={
														sourceTransaction.type === "expense"
															? "text-red-600 dark:text-red-400"
															: "text-green-600 dark:text-green-400"
													}
												>
													{formatAmount(sourceTransaction.amount, sourceTransaction.type)}
												</span>
											</p>
										</div>
									</div>
								)}

								{/* Similar transactions */}
								{similarTransactions.map((transaction) => (
									<div
										key={transaction.id}
										className="flex items-start gap-3 p-3 rounded-lg border hover:bg-accent/50 transition-colors"
									>
										<Checkbox
											checked={selectedIds.has(transaction.id)}
											onCheckedChange={() => toggleSelection(transaction.id)}
										/>
										<div className="flex-1 min-w-0">
											<p className="font-medium truncate">{transaction.description}</p>
											<p className="text-sm text-muted-foreground">
												{formatDate(transaction.transaction_date)} ·{" "}
												<span
													className={
														transaction.type === "expense"
															? "text-red-600 dark:text-red-400"
															: "text-green-600 dark:text-green-400"
													}
												>
													{formatAmount(transaction.amount, transaction.type)}
												</span>
											</p>
										</div>
									</div>
								))}
							</div>
						</ScrollArea>

						<p className="text-sm text-muted-foreground">
							{selectedIds.size} transaction{selectedIds.size !== 1 ? "s" : ""} will be linked to this
							series
						</p>
					</div>
				)}

				{step === "configuration" && (
					<div className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="seriesName">Series Name</Label>
							<Input
								id="seriesName"
								value={seriesName}
								onChange={(e) => setSeriesName(e.target.value)}
								placeholder="e.g., Netflix Subscription"
							/>
						</div>

						<div className="grid grid-cols-2 gap-4">
							<div className="space-y-2">
								<Label htmlFor="frequency">Frequency</Label>
								<Select value={frequency} onValueChange={setFrequency}>
									<SelectTrigger id="frequency">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="daily">Daily</SelectItem>
										<SelectItem value="weekly">Weekly</SelectItem>
										<SelectItem value="monthly">Monthly</SelectItem>
										<SelectItem value="yearly">Yearly</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div className="space-y-2">
								<Label htmlFor="category">Category</Label>
								<Select value={category} onValueChange={setCategory}>
									<SelectTrigger id="category">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{categoryOptions[sourceTransaction?.type || "expense"].map((cat) => (
											<SelectItem key={cat} value={cat}>
												{cat.charAt(0).toUpperCase() + cat.slice(1)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</div>

						<div className="grid grid-cols-2 gap-4">
							<div className="space-y-2">
								<Label htmlFor="startDate">Start Date</Label>
								<Input
									id="startDate"
									type="date"
									value={startDate}
									onChange={(e) => setStartDate(e.target.value)}
								/>
							</div>

							<div className="space-y-2">
								<Label htmlFor="endDate">End Date (Optional)</Label>
								<Input
									id="endDate"
									type="date"
									value={endDate}
									onChange={(e) => setEndDate(e.target.value)}
									min={startDate}
								/>
							</div>
						</div>

						<div className="rounded-lg bg-muted p-4">
							<p className="text-sm font-medium">Preview</p>
							<p className="text-sm text-muted-foreground">
								{selectedIds.size} transaction{selectedIds.size !== 1 ? "s" : ""} will be linked to
								&quot;{seriesName || "Unnamed Series"}&quot; ({frequencyLabels[frequency]})
							</p>
						</div>
					</div>
				)}

				{step === "creating" && (
					<div className="flex flex-col items-center justify-center py-12">
						<Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
						<p className="text-muted-foreground">Creating recurring series...</p>
					</div>
				)}

				{step === "success" && (
					<div className="flex flex-col items-center justify-center py-12">
						<div className="h-12 w-12 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center mb-4">
							<Check className="h-6 w-6 text-green-600 dark:text-green-400" />
						</div>
						<p className="font-medium text-lg">Recurring Series Created!</p>
						<p className="text-muted-foreground text-sm mt-1">
							{selectedIds.size} transaction{selectedIds.size !== 1 ? "s" : ""} linked
						</p>
					</div>
				)}

				<DialogFooter className="gap-2">
					{step === "selection" && (
						<>
							<Button variant="outline" onClick={() => handleOpenChange(false)}>
								Cancel
							</Button>
							<Button onClick={() => setStep("configuration")}>
								Continue
								<ArrowRight className="ml-2 h-4 w-4" />
							</Button>
						</>
					)}

					{step === "configuration" && (
						<>
							<Button variant="outline" onClick={() => setStep("selection")}>
								<ArrowLeft className="mr-2 h-4 w-4" />
								Back
							</Button>
							<Button
								onClick={handleCreateSeries}
								disabled={
									!seriesName.trim() ||
									!startDate ||
									isLoading ||
									selectedIds.size === 0
								}
							>
								{isLoading ? (
									<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								) : (
									<Repeat className="mr-2 h-4 w-4" />
								)}
								Create Recurring Series
							</Button>
						</>
					)}

					{step === "success" && (
						<Button onClick={() => handleOpenChange(false)}>Done</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
