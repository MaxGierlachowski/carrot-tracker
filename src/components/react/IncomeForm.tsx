"use client";

import { useState, type FormEvent } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Plus, Calendar, Repeat, Loader2 } from "lucide-react";

interface IncomeFormProps {
	redirectOnSuccess?: string;
}

export default function IncomeForm({ redirectOnSuccess }: IncomeFormProps = {}) {
	const [hasEndDate, setHasEndDate] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);

	// One-time form state
	const [otDescription, setOtDescription] = useState("");
	const [otAmount, setOtAmount] = useState("");
	const [otCategory, setOtCategory] = useState("");
	const [otDate, setOtDate] = useState("");

	// Recurring form state
	const [recDescription, setRecDescription] = useState("");
	const [recAmount, setRecAmount] = useState("");
	const [recCategory, setRecCategory] = useState("");
	const [recFrequency, setRecFrequency] = useState("");
	const [recStartDate, setRecStartDate] = useState("");
	const [recEndDate, setRecEndDate] = useState("");

	const resetOneTimeForm = () => {
		setOtDescription("");
		setOtAmount("");
		setOtCategory("");
		setOtDate("");
	};

	const resetRecurringForm = () => {
		setRecDescription("");
		setRecAmount("");
		setRecCategory("");
		setRecFrequency("");
		setRecStartDate("");
		setRecEndDate("");
		setHasEndDate(false);
	};

	const handleOneTimeSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);
		setSuccess(null);
		setIsSubmitting(true);

		try {
			const response = await fetch("/api/incomes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					description: otDescription,
					amount: parseFloat(otAmount),
					category: otCategory,
					is_recurring: false,
					income_date: otDate,
				}),
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to create income");
				return;
			}

			setSuccess("Income added successfully!");
			resetOneTimeForm();

			// Dispatch custom event so IncomeTable can refresh
			window.dispatchEvent(new CustomEvent("income-created"));

			if (redirectOnSuccess) {
				setTimeout(() => {
					window.location.href = redirectOnSuccess;
				}, 1000);
			} else {
				// Clear success message after 3 seconds
				setTimeout(() => setSuccess(null), 3000);
			}
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsSubmitting(false);
		}
	};

	const handleRecurringSubmit = async (e: FormEvent) => {
		e.preventDefault();
		setError(null);
		setSuccess(null);
		setIsSubmitting(true);

		try {
			const response = await fetch("/api/incomes", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					description: recDescription,
					amount: parseFloat(recAmount),
					category: recCategory,
					is_recurring: true,
					frequency: recFrequency,
					start_date: recStartDate,
					end_date: hasEndDate ? recEndDate : null,
				}),
			});

			const result = await response.json();

			if (!response.ok) {
				setError(result.error || "Failed to create recurring income");
				return;
			}

			setSuccess("Recurring income added successfully!");
			resetRecurringForm();

			// Dispatch custom event so IncomeTable can refresh
			window.dispatchEvent(new CustomEvent("income-created"));

			if (redirectOnSuccess) {
				setTimeout(() => {
					window.location.href = redirectOnSuccess;
				}, 1000);
			} else {
				// Clear success message after 3 seconds
				setTimeout(() => setSuccess(null), 3000);
			}
		} catch {
			setError("Network error. Please try again.");
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<Card className="h-full flex flex-col">
			<CardHeader>
				<CardTitle>Add New Income</CardTitle>
				<CardDescription>Record a new income source to track your earnings</CardDescription>
			</CardHeader>
			<CardContent className="flex-1 flex flex-col">
				{/* Feedback messages */}
				{error && (
					<div className="mb-4 rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
						{error}
					</div>
				)}
				{success && (
					<div className="mb-4 rounded-md bg-green-500/10 border border-green-500/20 px-4 py-3 text-sm text-green-700 dark:text-green-400">
						{success}
					</div>
				)}

				<Tabs defaultValue="one-time" className="w-full flex-1 flex flex-col">
					<TabsList className="grid w-full grid-cols-2 mb-6">
						<TabsTrigger value="one-time">
							<Calendar className="mr-2 h-4 w-4" />
							One-time
						</TabsTrigger>
						<TabsTrigger value="recurring">
							<Repeat className="mr-2 h-4 w-4" />
							Recurring
						</TabsTrigger>
					</TabsList>

					{/* One-time Income Form */}
					<TabsContent value="one-time" className="flex-1">
						<form onSubmit={handleOneTimeSubmit} className="space-y-4 h-full flex flex-col">
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="income-description">Description</Label>
									<Input
										id="income-description"
										placeholder="e.g., Freelance project, Bonus, etc."
										value={otDescription}
										onChange={(e) => setOtDescription(e.target.value)}
										required
									/>
								</div>
								<div className="space-y-2">
									<Label htmlFor="income-amount">Amount</Label>
									<Input
										id="income-amount"
										type="number"
										placeholder="0.00"
										step="0.01"
										min="0.01"
										value={otAmount}
										onChange={(e) => setOtAmount(e.target.value)}
										required
									/>
								</div>
							</div>
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="income-category">Category</Label>
									<Select value={otCategory} onValueChange={setOtCategory} required>
										<SelectTrigger id="income-category">
											<SelectValue placeholder="Select category" />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="salary">Salary</SelectItem>
											<SelectItem value="freelance">Freelance</SelectItem>
											<SelectItem value="investment">Investment</SelectItem>
											<SelectItem value="rental">Rental</SelectItem>
											<SelectItem value="business">Business</SelectItem>
											<SelectItem value="gift">Gift</SelectItem>
											<SelectItem value="refund">Refund</SelectItem>
											<SelectItem value="other">Other</SelectItem>
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-2">
									<Label htmlFor="income-date">Date</Label>
									<Input
										id="income-date"
										type="date"
										value={otDate}
										onChange={(e) => setOtDate(e.target.value)}
										required
									/>
								</div>
							</div>
							<Button type="submit" className="w-full md:w-auto" disabled={isSubmitting}>
								{isSubmitting ? (
									<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								) : (
									<Plus className="mr-2 h-4 w-4" />
								)}
								{isSubmitting ? "Adding..." : "Add Income"}
							</Button>
						</form>
					</TabsContent>

					{/* Recurring Income Form */}
					<TabsContent value="recurring" className="flex-1">
						<form onSubmit={handleRecurringSubmit} className="space-y-4 h-full flex flex-col">
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="recurring-income-description">Description</Label>
									<Input
										id="recurring-income-description"
										placeholder="e.g., Monthly Salary, Rental Income, etc."
										value={recDescription}
										onChange={(e) => setRecDescription(e.target.value)}
										required
									/>
								</div>
								<div className="space-y-2">
									<Label htmlFor="recurring-income-amount">Amount</Label>
									<Input
										id="recurring-income-amount"
										type="number"
										placeholder="0.00"
										step="0.01"
										min="0.01"
										value={recAmount}
										onChange={(e) => setRecAmount(e.target.value)}
										required
									/>
								</div>
							</div>
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="recurring-income-category">Category</Label>
									<Select value={recCategory} onValueChange={setRecCategory} required>
										<SelectTrigger id="recurring-income-category">
											<SelectValue placeholder="Select category" />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="salary">Salary</SelectItem>
											<SelectItem value="freelance">Freelance</SelectItem>
											<SelectItem value="investment">Investment</SelectItem>
											<SelectItem value="rental">Rental</SelectItem>
											<SelectItem value="business">Business</SelectItem>
											<SelectItem value="gift">Gift</SelectItem>
											<SelectItem value="refund">Refund</SelectItem>
											<SelectItem value="other">Other</SelectItem>
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-2">
									<Label htmlFor="income-frequency">Frequency</Label>
									<Select value={recFrequency} onValueChange={setRecFrequency} required>
										<SelectTrigger id="income-frequency">
											<SelectValue placeholder="Select frequency" />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="daily">Daily</SelectItem>
											<SelectItem value="weekly">Weekly</SelectItem>
											<SelectItem value="monthly">Monthly</SelectItem>
											<SelectItem value="yearly">Yearly</SelectItem>
										</SelectContent>
									</Select>
								</div>
							</div>
							<div className="grid gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="income-start-date">Start Date</Label>
									<Input
										id="income-start-date"
										type="date"
										value={recStartDate}
										onChange={(e) => setRecStartDate(e.target.value)}
										required
									/>
								</div>
								<div className="space-y-2">
									<div className="flex items-center justify-between">
										<Label htmlFor="income-end-date">End Date (Optional)</Label>
										<div className="flex items-center space-x-2">
											<Switch
												id="income-has-end-date"
												checked={hasEndDate}
												onCheckedChange={setHasEndDate}
											/>
											<Label htmlFor="income-has-end-date" className="text-xs text-muted-foreground">
												Set end date
											</Label>
										</div>
									</div>
									{hasEndDate ? (
										<Input
											id="income-end-date"
											type="date"
											value={recEndDate}
											onChange={(e) => setRecEndDate(e.target.value)}
										/>
									) : (
										<Input id="income-end-date" type="date" disabled placeholder="No end date" />
									)}
								</div>
							</div>
							<Button type="submit" className="w-full md:w-auto" disabled={isSubmitting}>
								{isSubmitting ? (
									<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								) : (
									<Plus className="mr-2 h-4 w-4" />
								)}
								{isSubmitting ? "Adding..." : "Add Recurring Income"}
							</Button>
						</form>
					</TabsContent>
				</Tabs>
			</CardContent>
		</Card>
	);
}
