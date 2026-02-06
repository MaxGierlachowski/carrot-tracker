"use client";

import { useState, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, FileText, CheckCircle2, PlusCircle, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface MatchedExpense {
	id: string;
	description: string;
	amount: string;
	date: string;
	category: string;
	matchedWith: string;
	confidence: number;
}

interface NewExpense {
	id: string;
	description: string;
	amount: string;
	date: string;
	suggestedCategory: string;
}

interface BankStatementUploadProps {
	redirectOnSuccess?: string;
}

export default function BankStatementUpload({ redirectOnSuccess }: BankStatementUploadProps = {}) {
	const [isDragging, setIsDragging] = useState(false);
	const [isProcessing, setIsProcessing] = useState(false);
	const [uploadedFile, setUploadedFile] = useState<File | null>(null);
	const [results, setResults] = useState<{
		matched: MatchedExpense[];
		new: NewExpense[];
	} | null>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);

	const handleDragOver = (e: React.DragEvent) => {
		e.preventDefault();
		setIsDragging(true);
	};

	const handleDragLeave = (e: React.DragEvent) => {
		e.preventDefault();
		setIsDragging(false);
	};

	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		setIsDragging(false);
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
		setIsProcessing(true);
		setResults(null);

		// Simulate processing - in real app, this would call an API
		setTimeout(() => {
			// Mock data for demonstration
			setResults({
				matched: [
					{
						id: "1",
						description: "Grocery Shopping",
						amount: "$125.50",
						date: "2025-01-15",
						category: "Food & Dining",
						matchedWith: "Grocery Shopping",
						confidence: 95,
					},
					{
						id: "2",
						description: "Uber Ride",
						amount: "$28.00",
						date: "2025-01-14",
						category: "Transportation",
						matchedWith: "Uber Ride",
						confidence: 98,
					},
				],
				new: [
					{
						id: "3",
						description: "AMAZON.COM PURCHASE",
						amount: "$45.99",
						date: "2025-01-16",
						suggestedCategory: "Shopping",
					},
					{
						id: "4",
						description: "STARBUCKS #1234",
						amount: "$5.50",
						date: "2025-01-16",
						suggestedCategory: "Food & Dining",
					},
					{
						id: "5",
						description: "SPOTIFY PREMIUM",
						amount: "$9.99",
						date: "2025-01-15",
						suggestedCategory: "Entertainment",
					},
				],
			});
			setIsProcessing(false);
		}, 2000);
	};

	const handleRemoveFile = () => {
		setUploadedFile(null);
		setResults(null);
		if (fileInputRef.current) {
			fileInputRef.current.value = "";
		}
	};

	const handleAcceptMatches = () => {
		// In real app, this would update the matched expenses
		console.log("Accepting matched expenses");
		if (redirectOnSuccess) {
			window.location.href = redirectOnSuccess;
		}
	};

	const handleAddNewExpenses = () => {
		// In real app, this would add the new expenses
		console.log("Adding new expenses");
		if (redirectOnSuccess) {
			window.location.href = redirectOnSuccess;
		}
	};

	return (
		<Card className="h-full flex flex-col">
			<CardHeader>
				<CardTitle className="text-lg">Upload Bank Statement</CardTitle>
				<CardDescription className="text-xs">
					Upload CSV to match expenses and discover new ones
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4 flex-1 flex flex-col min-h-0">
				{!uploadedFile && !results && (
					<div
						onDragOver={handleDragOver}
						onDragLeave={handleDragLeave}
						onDrop={handleDrop}
						onClick={() => fileInputRef.current?.click()}
						className={cn(
							"border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors",
							isDragging
								? "border-primary bg-primary/5"
								: "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50"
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
							<p className="text-sm font-medium">
								{isDragging ? "Drop file here" : "Click or drag to upload"}
							</p>
							<p className="text-xs text-muted-foreground">CSV (MAX. 10MB)</p>
						</div>
					</div>
				)}

				{uploadedFile && isProcessing && (
					<div className="border rounded-lg p-4 text-center">
						<Loader2 className="mx-auto h-8 w-8 text-primary animate-spin mb-3" aria-hidden="true" />
						<p className="text-sm font-medium">Processing...</p>
						<p className="text-xs text-muted-foreground mt-1">
							Matching transactions
						</p>
					</div>
				)}

				{uploadedFile && !isProcessing && (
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

						{results && (
							<Tabs defaultValue="matched" className="w-full flex-1 flex flex-col min-h-0">
								<TabsList className="grid w-full grid-cols-2 h-8">
									<TabsTrigger value="matched" className="text-xs px-2">
										<CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
										Matched ({results.matched.length})
									</TabsTrigger>
									<TabsTrigger value="new" className="text-xs px-2">
										<PlusCircle className="mr-1 h-3 w-3" aria-hidden="true" />
										New ({results.new.length})
									</TabsTrigger>
								</TabsList>

								<TabsContent value="matched" className="space-y-3 flex-1 flex flex-col min-h-0">
									<div className="rounded-lg border flex-1 overflow-y-auto min-h-0">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="text-xs">Description</TableHead>
													<TableHead className="text-xs">Amount</TableHead>
													<TableHead className="text-xs">Confidence</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{results.matched.map((expense) => (
													<TableRow key={expense.id}>
														<TableCell className="font-medium text-xs py-2">
															<div className="truncate max-w-[120px]" title={expense.description}>
																{expense.description}
															</div>
															<div className="text-xs text-muted-foreground mt-0.5">
																{expense.date}
															</div>
														</TableCell>
														<TableCell className="text-xs py-2">{expense.amount}</TableCell>
														<TableCell className="py-2">
															<Badge variant={expense.confidence >= 90 ? "default" : "outline"} className="text-xs">
																{expense.confidence}%
															</Badge>
														</TableCell>
													</TableRow>
												))}
											</TableBody>
										</Table>
									</div>
									{results.matched.length > 0 && (
										<Button onClick={handleAcceptMatches} className="w-full text-xs h-8 shrink-0">
											<CheckCircle2 className="mr-2 h-3 w-3" aria-hidden="true" />
											Accept Matched
										</Button>
									)}
								</TabsContent>

								<TabsContent value="new" className="space-y-3 flex-1 flex flex-col min-h-0">
									<div className="rounded-lg border flex-1 overflow-y-auto min-h-0">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="text-xs">Description</TableHead>
													<TableHead className="text-xs">Amount</TableHead>
													<TableHead className="text-xs">Category</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{results.new.map((expense) => (
													<TableRow key={expense.id}>
														<TableCell className="font-medium text-xs py-2">
															<div className="truncate max-w-[120px]" title={expense.description}>
																{expense.description}
															</div>
															<div className="text-xs text-muted-foreground mt-0.5">
																{expense.date}
															</div>
														</TableCell>
														<TableCell className="text-xs py-2">{expense.amount}</TableCell>
														<TableCell className="py-2">
															<Badge variant="outline" className="text-xs">
																{expense.suggestedCategory}
															</Badge>
														</TableCell>
													</TableRow>
												))}
											</TableBody>
										</Table>
									</div>
									{results.new.length > 0 && (
										<Button onClick={handleAddNewExpenses} className="w-full text-xs h-8 shrink-0">
											<PlusCircle className="mr-2 h-3 w-3" aria-hidden="true" />
											Add All New
										</Button>
									)}
								</TabsContent>
							</Tabs>
						)}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
