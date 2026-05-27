"use client";

import { useState, useRef, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Upload, FileText, CheckCircle2, Loader2, X, AlertCircle, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import ColumnMapping from "./ColumnMapping";
import MerchantIcon from "./MerchantIcon";
import type { ColumnMapping as ColumnMappingType, MatchResult, ParsedTransaction } from "@/lib/parsers/types";

interface ParseError {
	row: number;
	column?: string;
	message: string;
	rawData?: string;
}

interface ProcessingResults {
	totalTransactions: number;
	matched: MatchResult[];
	newExpenses: ParsedTransaction[];
	newIncomes: ParsedTransaction[];
	ignored: { transaction: ParsedTransaction; reason: string }[];
	errors: ParseError[];
	detectedMapping?: ColumnMappingType;
	aiCategorized?: boolean;
}

interface BankStatementUploadProps {
	redirectOnSuccess?: string;
}

type UploadState =
	| { type: "idle" }
	| { type: "uploading" }
	| { type: "mapping"; headers: string[]; sampleRows: Record<string, string>[]; detectedMapping?: ColumnMappingType }
	| { type: "processing" }
	| { type: "categorizing"; results: ProcessingResults }
	| { type: "review"; results: ProcessingResults }
	| { type: "saving" }
	| { type: "success"; expensesCreated: number; incomesCreated: number; expensesUpdated: number; incomesUpdated: number };

export default function BankStatementUpload({ redirectOnSuccess }: BankStatementUploadProps = {}) {
	const [uploadState, setUploadState] = useState<UploadState>({ type: "idle" });
	const [uploadedFile, setUploadedFile] = useState<File | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [selectedMatches, setSelectedMatches] = useState<Set<number>>(new Set());
	const [selectedNewExpenses, setSelectedNewExpenses] = useState<Set<string>>(new Set());
	const [selectedNewIncomes, setSelectedNewIncomes] = useState<Set<string>>(new Set());
	const [updateAmounts, setUpdateAmounts] = useState<Set<number>>(new Set());
	const fileInputRef = useRef<HTMLInputElement>(null);

	// Account selection
	const [accounts, setAccounts] = useState<{ id: number; name: string }[]>([]);
	const [selectedAccountId, setSelectedAccountId] = useState<string>("");
	const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);

	// Fetch accounts for dropdown
	useEffect(() => {
		const fetchAccounts = async () => {
			try {
				setIsLoadingAccounts(true);
				const response = await fetch("/api/accounts");
				if (response.ok) {
					const data = await response.json();
					setAccounts(data.accounts || []);
					// Set default account if available
					if (data.accounts?.length > 0) {
						setSelectedAccountId(String(data.accounts[0].id));
					}
				}
			} catch (err) {
				console.error("Failed to fetch accounts:", err);
			} finally {
				setIsLoadingAccounts(false);
			}
		};
		fetchAccounts();
	}, []);

	const handleDragOver = (e: React.DragEvent) => {
		e.preventDefault();
	};

	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		if (file && (file.type === "text/csv" || file.type === "application/vnd.ms-excel" || file.name.endsWith(".csv"))) {
			handleFile(file);
		}
	};

	const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (file) {
			handleFile(file);
		}
	};

	const handleFile = async (file: File) => {
		setUploadedFile(file);
		setError(null);
		setUploadState({ type: "uploading" });

		try {
			const formData = new FormData();
			formData.append("file", file);
			if (selectedAccountId) {
				formData.append("accountId", selectedAccountId);
			}

			const response = await fetch("/api/statements/upload", {
				method: "POST",
				body: formData,
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to process file");
				setUploadState({ type: "idle" });
				return;
			}

			// Check if manual mapping is required
			if (result.data.requiresMapping) {
				setUploadState({
					type: "mapping",
					headers: result.data.headers,
					sampleRows: result.data.sampleRows,
				});
				return;
			}

			// Process successful — transition through AI categorization loading state
			const results: ProcessingResults = result.data;
			setUploadState({ type: "categorizing", results });

			// Select all by default
			setSelectedMatches(new Set(results.matched.map((_, i) => i)));
			setSelectedNewExpenses(new Set(results.newExpenses.map((t) => `${t.date}-${t.description}`)));
			setSelectedNewIncomes(new Set(results.newIncomes.map((t) => `${t.date}-${t.description}`)));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error. Please try again.");
			setUploadState({ type: "idle" });
		}
	};

	const handleMappingContinue = async (mapping: ColumnMappingType) => {
		if (!uploadedFile) return;

		setUploadState({ type: "processing" });

		try {
			const formData = new FormData();
			formData.append("file", uploadedFile);
			formData.append("columnMapping", JSON.stringify(mapping));
			if (selectedAccountId) {
				formData.append("accountId", selectedAccountId);
			}

			const response = await fetch("/api/statements/upload", {
				method: "POST",
				body: formData,
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to process file");
				setUploadState({ type: "idle" });
				return;
			}

			const results: ProcessingResults = result.data;
			setUploadState({ type: "categorizing", results });

			// Select all by default
			setSelectedMatches(new Set(results.matched.map((_, i) => i)));
			setSelectedNewExpenses(new Set(results.newExpenses.map((t) => `${t.date}-${t.description}`)));
			setSelectedNewIncomes(new Set(results.newIncomes.map((t) => `${t.date}-${t.description}`)));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error. Please try again.");
			setUploadState({ type: "idle" });
		}
	};

	// Transition from "categorizing" to "review" after showing the loading state
	useEffect(() => {
		if (uploadState.type === "categorizing") {
			const timer = setTimeout(() => {
				setUploadState({ type: "review", results: uploadState.results });
			}, 800);
			return () => clearTimeout(timer);
		}
	}, [uploadState]);

	const handleRemoveFile = () => {
		setUploadedFile(null);
		setUploadState({ type: "idle" });
		setError(null);
		setSelectedMatches(new Set());
		setSelectedNewExpenses(new Set());
		setSelectedNewIncomes(new Set());
		setUpdateAmounts(new Set());
		if (fileInputRef.current) {
			fileInputRef.current.value = "";
		}
	};

	const handleAcceptMatches = async () => {
		if (uploadState.type !== "review") return;

		setUploadState({ type: "saving" });

		try {
			const results = uploadState.results;
			
			// Separate expense and income matches
			const expenseMatches = results.matched
				.filter((match) => match.type === "expense" && selectedMatches.has(results.matched.indexOf(match)))
				.map((match) => ({
					expenseId: match.matchedExpense!.id,
					csvTransaction: match.csvTransaction,
					updateAmount: updateAmounts.has(match.matchedExpense!.id),
				}));

			const incomeMatches = results.matched
				.filter((match) => match.type === "income" && selectedMatches.has(results.matched.indexOf(match)))
				.map((match) => ({
					incomeId: match.matchedIncome!.id,
					csvTransaction: match.csvTransaction,
					updateAmount: updateAmounts.has(match.matchedIncome!.id),
				}));

			// Prepare new expenses and incomes
			const newExpenses = results.newExpenses
				.filter((t) => selectedNewExpenses.has(`${t.date}-${t.description}`))
				.map((t) => ({
					date: t.date,
					description: t.description,
					amount: Math.abs(t.amount),
					category: t.suggestedCategory || "other",
				}));

			const newIncomes = results.newIncomes
				.filter((t) => selectedNewIncomes.has(`${t.date}-${t.description}`))
				.map((t) => ({
					date: t.date,
					description: t.description,
					amount: Math.abs(t.amount),
					category: t.suggestedCategory || "other",
				}));

			let expensesUpdated = 0;
			let incomesUpdated = 0;
			let expensesCreated = 0;
			let incomesCreated = 0;

			// Accept matches
			if (expenseMatches.length > 0 || incomeMatches.length > 0) {
				const response = await fetch("/api/statements/accept-matches", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ expenseMatches, incomeMatches }),
				});

				if (response.ok) {
					const result = await response.json();
					expensesUpdated = result.data.expensesUpdated || 0;
					incomesUpdated = result.data.incomesUpdated || 0;
				}
			}

			// Add new transactions
			if (newExpenses.length > 0 || newIncomes.length > 0) {
				const response = await fetch("/api/statements/add-new", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						expenses: newExpenses,
						incomes: newIncomes,
						account_id: selectedAccountId ? parseInt(selectedAccountId, 10) : null,
					}),
				});

				if (response.ok) {
					const result = await response.json();
					expensesCreated = result.data.expensesCreated || 0;
					incomesCreated = result.data.incomesCreated || 0;
				}
			}

			// Dispatch events to refresh dashboard
			window.dispatchEvent(new CustomEvent("expense-created"));
			window.dispatchEvent(new CustomEvent("income-created"));

			setUploadState({ 
				type: "success", 
				expensesCreated, 
				incomesCreated, 
				expensesUpdated, 
				incomesUpdated 
			});

			if (redirectOnSuccess) {
				setTimeout(() => {
					window.location.href = redirectOnSuccess;
				}, 1500);
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to save transactions");
			setUploadState({ type: "review", results: uploadState.results });
		}
	};

	const toggleMatchSelection = (index: number) => {
		const newSet = new Set(selectedMatches);
		if (newSet.has(index)) {
			newSet.delete(index);
		} else {
			newSet.add(index);
		}
		setSelectedMatches(newSet);
	};

	const toggleNewExpenseSelection = (key: string) => {
		const newSet = new Set(selectedNewExpenses);
		if (newSet.has(key)) {
			newSet.delete(key);
		} else {
			newSet.add(key);
		}
		setSelectedNewExpenses(newSet);
	};

	const toggleNewIncomeSelection = (key: string) => {
		const newSet = new Set(selectedNewIncomes);
		if (newSet.has(key)) {
			newSet.delete(key);
		} else {
			newSet.add(key);
		}
		setSelectedNewIncomes(newSet);
	};

	const toggleUpdateAmount = (id: number) => {
		const newSet = new Set(updateAmounts);
		if (newSet.has(id)) {
			newSet.delete(id);
		} else {
			newSet.add(id);
		}
		setUpdateAmounts(newSet);
	};

	const formatCurrency = (amount: number) => {
		return new Intl.NumberFormat("de-DE", {
			style: "currency",
			currency: "EUR",
		}).format(Math.abs(amount));
	};

	const formatDate = (dateStr: string) => {
		return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
		});
	};

	const totalSelected = selectedMatches.size + selectedNewExpenses.size + selectedNewIncomes.size;

	// Render different states
	if (uploadState.type === "mapping") {
		return (
			<ColumnMapping
				headers={uploadState.headers}
				sampleRows={uploadState.sampleRows}
				detectedMapping={uploadState.detectedMapping}
				onMappingChange={() => {}}
				onContinue={() => handleMappingContinue(uploadState.detectedMapping!)}
			/>
		);
	}

	if (uploadState.type === "success") {
		return (
			<Card>
				<CardContent className="pt-6 text-center">
					<CheckCircle2 className="mx-auto h-12 w-12 text-green-500 mb-4" />
					<h3 className="text-lg font-semibold mb-2">Success!</h3>
					<p className="text-muted-foreground">
						{uploadState.expensesCreated > 0 && `${uploadState.expensesCreated} new expenses added. `}
						{uploadState.incomesCreated > 0 && `${uploadState.incomesCreated} new incomes added. `}
						{uploadState.expensesUpdated > 0 && `${uploadState.expensesUpdated} expenses reconciled. `}
						{uploadState.incomesUpdated > 0 && `${uploadState.incomesUpdated} incomes reconciled.`}
					</p>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card className="h-full flex flex-col">
			<CardHeader>
				<CardTitle className="text-lg">Upload Bank Statement</CardTitle>
				<CardDescription className="text-xs">
					Upload CSV to match expenses and income
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4 flex-1 flex flex-col min-h-0">
				{error && (
					<div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive flex items-center gap-2">
						<AlertCircle className="h-4 w-4" />
						{error}
					</div>
				)}

				{uploadState.type === "idle" && (
					<div className="space-y-4">
						{/* Account Selection */}
						<div className="space-y-2">
							<Label htmlFor="statement-account" className="flex items-center gap-2">
								<Wallet className="h-4 w-4 text-muted-foreground" />
								Target Account
							</Label>
							<Select
								value={selectedAccountId}
								onValueChange={setSelectedAccountId}
								disabled={isLoadingAccounts}
							>
								<SelectTrigger id="statement-account">
									<SelectValue placeholder={isLoadingAccounts ? "Loading accounts..." : "Select account"} />
								</SelectTrigger>
								<SelectContent>
									{accounts.map((account) => (
										<SelectItem key={account.id} value={String(account.id)}>
											{account.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<p className="text-xs text-muted-foreground">
								All imported transactions will be assigned to this account
							</p>
						</div>

						{/* File Upload */}
						<div
							onDragOver={handleDragOver}
							onDrop={handleDrop}
							onClick={() => fileInputRef.current?.click()}
							className={cn(
								"border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors hover:border-primary/50 hover:bg-muted/50",
							)}
						>
							<input
								ref={fileInputRef}
								type="file"
								accept=".csv,text/csv"
								onChange={handleFileSelect}
								className="hidden"
								aria-label="Upload CSV file"
							/>
							<Upload className="mx-auto h-8 w-8 text-muted-foreground mb-3" aria-hidden="true" />
							<div className="space-y-1">
								<p className="text-sm font-medium">Click or drag to upload</p>
								<p className="text-xs text-muted-foreground">CSV (MAX. 5MB)</p>
							</div>
						</div>
					</div>
				)}

				{(uploadState.type === "uploading" || uploadState.type === "processing" || uploadState.type === "saving" || uploadState.type === "categorizing") && (
					<div className="border rounded-lg p-4 text-center">
						<Loader2 className="mx-auto h-8 w-8 text-primary animate-spin mb-3" aria-hidden="true" />
						<p className="text-sm font-medium">
							{uploadState.type === "uploading" && "Uploading..."}
							{uploadState.type === "processing" && "Processing transactions..."}
							{uploadState.type === "categorizing" && "Categorizing your transactions..."}
							{uploadState.type === "saving" && "Saving transactions..."}
						</p>
						{uploadState.type === "categorizing" && (
							<p className="text-xs text-muted-foreground mt-1">
								AI is assigning categories to your transactions
							</p>
						)}
					</div>
				)}

				{uploadedFile && uploadState.type !== "idle" && uploadState.type !== "uploading" && (
					<div className="space-y-3 flex-1 flex flex-col min-h-0">
						<div className="flex items-center justify-between p-3 bg-muted rounded-lg shrink-0">
							<div className="flex items-center gap-2 min-w-0 flex-1">
								<FileText className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
								<div className="min-w-0 flex-1">
									<p className="font-medium text-sm truncate">{uploadedFile.name}</p>
									<p className="text-xs text-muted-foreground">
										{(uploadedFile.size / 1024).toFixed(2)} KB
									</p>
								</div>
							</div>
							<Button
								variant="ghost"
								size="icon"
								className="h-6 w-6 shrink-0"
								onClick={handleRemoveFile}
								aria-label="Remove file"
							>
								<X className="h-3 w-3" />
							</Button>
						</div>

						{uploadState.type === "review" && (
							<Tabs defaultValue="matched" className="w-full flex-1 flex flex-col min-h-0">
								<TabsList className="grid w-full grid-cols-4 h-8">
									<TabsTrigger value="matched" className="text-xs px-2">
										<CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
										Matched ({uploadState.results.matched.length})
									</TabsTrigger>
									<TabsTrigger value="expenses" className="text-xs px-2">
										<TrendingDown className="mr-1 h-3 w-3" aria-hidden="true" />
										New Expenses ({uploadState.results.newExpenses.length})
									</TabsTrigger>
									<TabsTrigger value="incomes" className="text-xs px-2">
										<TrendingUp className="mr-1 h-3 w-3" aria-hidden="true" />
										New Incomes ({uploadState.results.newIncomes.length})
									</TabsTrigger>
									<TabsTrigger value="errors" className="text-xs px-2">
										<AlertCircle className="mr-1 h-3 w-3" aria-hidden="true" />
										Errors ({uploadState.results.errors.length})
									</TabsTrigger>
								</TabsList>

								<TabsContent value="matched" className="space-y-3 flex-1 flex flex-col min-h-0">
									<div className="rounded-lg border flex-1 overflow-y-auto min-h-0">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="w-[30px]">
														<Checkbox
															checked={selectedMatches.size === uploadState.results.matched.length}
																onCheckedChange={(checked) => {
																	if (checked) {
																		setSelectedMatches(new Set(uploadState.results.matched.map((_, i) => i)));
																	} else {
																		setSelectedMatches(new Set());
																	}
																}}
														/>
													</TableHead>
													<TableHead className="text-xs">Description</TableHead>
													<TableHead className="text-xs">Amount</TableHead>
													<TableHead className="text-xs">Type</TableHead>
													<TableHead className="text-xs">Confidence</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{uploadState.results.matched.map((match, idx) => {
													const matchedItem = match.type === "expense" ? match.matchedExpense : match.matchedIncome;
													const matchedId = matchedItem?.id;
													return (
										<TableRow key={idx}>
											<TableCell>
												<Checkbox
													checked={selectedMatches.has(idx)}
													onCheckedChange={() => toggleMatchSelection(idx)}
												/>
											</TableCell>
											<TableCell className="font-medium text-xs py-2">
												<div className="flex items-center gap-2">
													<MerchantIcon
														name={match.merchant?.name || match.csvTransaction.description}
														logoUrl={null}
														size="sm"
													/>
													<div className="min-w-0">
														<div className="truncate max-w-[120px]" title={match.csvTransaction.description}>
															{match.csvTransaction.description}
														</div>
														{match.merchant && match.merchant.name !== match.csvTransaction.description && (
															<div className="text-[10px] text-muted-foreground truncate max-w-[120px]">
																→ {match.merchant.name}
															</div>
														)}
													</div>
												</div>
												<div className="text-xs text-muted-foreground mt-0.5">
													{formatDate(match.csvTransaction.date)}
												</div>
											</TableCell>
															<TableCell className="text-xs py-2">
																{matchedItem && (
																	<div className="space-y-1">
																		<div className={cn(
																			"line-through text-muted-foreground",
																			matchedId && updateAmounts.has(matchedId) && "no-underline"
																		)}>
																			{formatCurrency(matchedItem.amount)}
																		</div>
																		{Math.abs(match.csvTransaction.amount) !== matchedItem.amount && (
																			<div className="flex items-center gap-2">
																				<span className={match.type === "income" ? "text-green-600" : "text-orange-600"}>
																					{formatCurrency(match.csvTransaction.amount)}
																				</span>
																				{matchedId && (
																					<Checkbox
																						checked={updateAmounts.has(matchedId)}
																						onCheckedChange={() => toggleUpdateAmount(matchedId)}
																					/>
																				)}
																				<span className="text-xs">Update</span>
																			</div>
																		)}
																	</div>
																)}
															</TableCell>
															<TableCell className="py-2">
																<Badge variant={match.type === "income" ? "default" : "secondary"} className="text-xs">
																	{match.type === "income" ? "Income" : "Expense"}
																</Badge>
															</TableCell>
															<TableCell className="py-2">
																<Badge variant={match.confidence >= 90 ? "default" : "outline"} className="text-xs">
																	{match.confidence}%
																</Badge>
															</TableCell>
														</TableRow>
													);
												})}
											</TableBody>
										</Table>
									</div>
								</TabsContent>

								<TabsContent value="expenses" className="space-y-3 flex-1 flex flex-col min-h-0">
									<div className="rounded-lg border flex-1 overflow-y-auto min-h-0">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="w-[30px]">
														<Checkbox
															checked={selectedNewExpenses.size === uploadState.results.newExpenses.length}
																onCheckedChange={(checked) => {
																	if (checked) {
																		setSelectedNewExpenses(new Set(uploadState.results.newExpenses.map((t) => `${t.date}-${t.description}`)));
																	} else {
																		setSelectedNewExpenses(new Set());
																	}
																}}
														/>
													</TableHead>
													<TableHead className="text-xs">Description</TableHead>
													<TableHead className="text-xs">Amount</TableHead>
													<TableHead className="text-xs">Category</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{uploadState.results.newExpenses.map((transaction) => {
													const key = `${transaction.date}-${transaction.description}`;
													return (
										<TableRow key={key}>
											<TableCell>
												<Checkbox
													checked={selectedNewExpenses.has(key)}
													onCheckedChange={() => toggleNewExpenseSelection(key)}
												/>
											</TableCell>
											<TableCell className="font-medium text-xs py-2">
												<div className="flex items-center gap-2">
													<MerchantIcon
														name={transaction.merchant?.name || transaction.description}
														logoUrl={null}
														size="sm"
													/>
													<div className="min-w-0">
														<div className="truncate max-w-[120px]" title={transaction.description}>
															{transaction.description}
														</div>
														{transaction.merchant && transaction.merchant.name !== transaction.description && (
															<div className="text-[10px] text-muted-foreground truncate max-w-[120px]">
																→ {transaction.merchant.name}
															</div>
														)}
													</div>
												</div>
												<div className="text-xs text-muted-foreground mt-0.5">
													{formatDate(transaction.date)}
												</div>
											</TableCell>
															<TableCell className="text-xs py-2 text-orange-600">
																{formatCurrency(transaction.amount)}
															</TableCell>
															<TableCell className="py-2">
																<div className="flex items-center gap-1.5">
																	<Badge variant="outline" className="text-xs">
																		{transaction.suggestedCategory || "other"}
																	</Badge>
																	{transaction.aiConfidence !== undefined && transaction.aiConfidence !== null && (
																		<span
																			className={`text-[10px] font-medium ${
																				transaction.aiConfidence >= 0.7
																					? "text-green-600 dark:text-green-400"
																					: transaction.aiConfidence >= 0.4
																						? "text-yellow-600 dark:text-yellow-400"
																						: "text-muted-foreground"
																			}`}
																			title={transaction.aiReason || undefined}
																		>
																			{Math.round(transaction.aiConfidence * 100)}%
																		</span>
																	)}
																</div>
															</TableCell>
														</TableRow>
													);
												})}
											</TableBody>
										</Table>
									</div>
								</TabsContent>

								<TabsContent value="incomes" className="space-y-3 flex-1 flex flex-col min-h-0">
									<div className="rounded-lg border flex-1 overflow-y-auto min-h-0">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="w-[30px]">
														<Checkbox
															checked={selectedNewIncomes.size === uploadState.results.newIncomes.length}
																onCheckedChange={(checked) => {
																	if (checked) {
																		setSelectedNewIncomes(new Set(uploadState.results.newIncomes.map((t) => `${t.date}-${t.description}`)));
																	} else {
																		setSelectedNewIncomes(new Set());
																	}
																}}
														/>
													</TableHead>
													<TableHead className="text-xs">Description</TableHead>
													<TableHead className="text-xs">Amount</TableHead>
													<TableHead className="text-xs">Category</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{uploadState.results.newIncomes.map((transaction) => {
													const key = `${transaction.date}-${transaction.description}`;
													return (
									<TableRow key={key}>
											<TableCell>
												<Checkbox
													checked={selectedNewIncomes.has(key)}
													onCheckedChange={() => toggleNewIncomeSelection(key)}
												/>
											</TableCell>
											<TableCell className="font-medium text-xs py-2">
												<div className="flex items-center gap-2">
													<MerchantIcon
														name={transaction.merchant?.name || transaction.description}
														logoUrl={null}
														size="sm"
													/>
													<div className="min-w-0">
														<div className="truncate max-w-[120px]" title={transaction.description}>
															{transaction.description}
														</div>
														{transaction.merchant && transaction.merchant.name !== transaction.description && (
															<div className="text-[10px] text-muted-foreground truncate max-w-[120px]">
																→ {transaction.merchant.name}
															</div>
														)}
													</div>
												</div>
												<div className="text-xs text-muted-foreground mt-0.5">
													{formatDate(transaction.date)}
												</div>
											</TableCell>
															<TableCell className="text-xs py-2 text-green-600">
																{formatCurrency(transaction.amount)}
															</TableCell>
															<TableCell className="py-2">
																<div className="flex items-center gap-1.5">
																	<Badge variant="outline" className="text-xs">
																		{transaction.suggestedCategory || "other"}
																	</Badge>
																	{transaction.aiConfidence !== undefined && transaction.aiConfidence !== null && (
																		<span
																			className={`text-[10px] font-medium ${
																				transaction.aiConfidence >= 0.7
																					? "text-green-600 dark:text-green-400"
																					: transaction.aiConfidence >= 0.4
																						? "text-yellow-600 dark:text-yellow-400"
																						: "text-muted-foreground"
																			}`}
																			title={transaction.aiReason || undefined}
																		>
																			{Math.round(transaction.aiConfidence * 100)}%
																		</span>
																	)}
																</div>
															</TableCell>
														</TableRow>
													);
												})}
											</TableBody>
										</Table>
									</div>
								</TabsContent>

								<TabsContent value="errors" className="space-y-3 flex-1 flex flex-col min-h-0">
									{uploadState.results.errors.length === 0 ? (
										<div className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
											No errors — all rows parsed successfully.
										</div>
									) : (
										<div className="rounded-lg border flex-1 overflow-y-auto min-h-0">
											<Table>
												<TableHeader>
													<TableRow>
														<TableHead className="text-xs">Row</TableHead>
														<TableHead className="text-xs">Error</TableHead>
														<TableHead className="text-xs">Raw Data</TableHead>
													</TableRow>
												</TableHeader>
												<TableBody>
													{uploadState.results.errors.map((error, idx) => (
														<TableRow key={idx}>
															<TableCell className="text-xs py-2">{error.row}</TableCell>
															<TableCell className="text-xs py-2 text-destructive">
																<div className="flex items-center gap-1">
																	<AlertCircle className="h-3 w-3 shrink-0" />
																	{error.message}
																</div>
																{error.column && (
																	<div className="text-[10px] text-muted-foreground mt-0.5">
																		Column: {error.column}
																	</div>
																)}
															</TableCell>
															<TableCell className="text-xs py-2 text-muted-foreground max-w-[200px] truncate" title={error.rawData}>
																{error.rawData || "—"}
															</TableCell>
														</TableRow>
													))}
												</TableBody>
											</Table>
										</div>
										)}
									</TabsContent>
								</Tabs>
							)}

						{uploadState.type === "review" && (
							<Button
								onClick={handleAcceptMatches}
								disabled={totalSelected === 0}
								className="w-full"
							>
								<CheckCircle2 className="mr-2 h-4 w-4" />
								Import {totalSelected} Transactions
							</Button>
						)}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
