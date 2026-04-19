"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
	ArrowLeft,
	Plane,
	Calendar,
	Plus,
	Unlink,
} from "lucide-react";
import type { Tables } from "@/lib/database.types";
import {
	BarChart,
	Bar,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
	PieChart,
	Pie,
	Cell,
} from "recharts";

type Trip = Tables<"trips">;
type Expense = Tables<"expenses">;
type Income = Tables<"incomes">;
type TripTransaction = Tables<"trip_transactions">;

interface TripDetailProps {
	tripId: number;
}

interface TripData {
	trip: Trip;
	transactions: TripTransaction[];
	expenses: Expense[];
	incomes: Income[];
}

const COLORS = [
	"hsl(var(--primary))",
	"hsl(var(--chart-2))",
	"hsl(var(--chart-3))",
	"hsl(var(--chart-4))",
	"hsl(var(--chart-5))",
];

export function TripDetail({ tripId }: TripDetailProps) {
	const [data, setData] = useState<TripData | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [isLinkDialogOpen, setIsLinkDialogOpen] = useState(false);
	const [availableTransactions, setAvailableTransactions] = useState<{
		expenses: Expense[];
		incomes: Income[];
	}>({ expenses: [], incomes: [] });
	const [selectedTransactions, setSelectedTransactions] = useState<{
		expenses: number[];
		incomes: number[];
	}>({ expenses: [], incomes: [] });
	const [isLinking, setIsLinking] = useState(false);

	const fetchTripData = useCallback(async () => {
		try {
			setLoading(true);
			setError(null);
			const response = await fetch(`/api/trips/${tripId}`);
			if (!response.ok) {
				if (response.status === 404) {
					throw new Error("Trip not found");
				}
				throw new Error("Failed to fetch trip data");
			}
			const result = await response.json();
			setData(result);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Unknown error");
		} finally {
			setLoading(false);
		}
	}, [tripId]);

	useEffect(() => {
		fetchTripData();
	}, [fetchTripData]);

	const fetchAvailableTransactions = useCallback(async () => {
		try {
			const [expensesRes, incomesRes] = await Promise.all([
				fetch("/api/expenses"),
				fetch("/api/incomes"),
			]);

			const expensesData = expensesRes.ok ? await expensesRes.json() : { data: [] };
			const incomesData = incomesRes.ok ? await incomesRes.json() : { data: [] };

			// Filter out already linked transactions
			const linkedExpenseIds = new Set(
				data?.transactions
					.filter((t) => t.transaction_type === "expense")
					.map((t) => t.transaction_id) || [],
			);
			const linkedIncomeIds = new Set(
				data?.transactions
					.filter((t) => t.transaction_type === "income")
					.map((t) => t.transaction_id) || [],
			);

			setAvailableTransactions({
				expenses: (expensesData.data || []).filter(
					(e: Expense) => !linkedExpenseIds.has(e.id),
				),
				incomes: (incomesData.data || []).filter(
					(i: Income) => !linkedIncomeIds.has(i.id),
				),
			});
		} catch (err) {
			console.error("Error fetching available transactions:", err);
		}
	}, [data?.transactions]);

	useEffect(() => {
		if (isLinkDialogOpen) {
			fetchAvailableTransactions();
		}
	}, [isLinkDialogOpen, fetchAvailableTransactions]);

	const handleLinkTransactions = async () => {
		setIsLinking(true);
		try {
			// Link selected expenses
			for (const expenseId of selectedTransactions.expenses) {
				await fetch(`/api/trips/${tripId}/transactions`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						transaction_type: "expense",
						transaction_id: expenseId,
					}),
				});
			}

			// Link selected incomes
			for (const incomeId of selectedTransactions.incomes) {
				await fetch(`/api/trips/${tripId}/transactions`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						transaction_type: "income",
						transaction_id: incomeId,
					}),
				});
			}

			setSelectedTransactions({ expenses: [], incomes: [] });
			setIsLinkDialogOpen(false);
			fetchTripData();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Unknown error");
		} finally {
			setIsLinking(false);
		}
	};

	const handleUnlinkTransaction = async (
		transactionType: "expense" | "income",
		transactionId: number,
	) => {
		try {
			const response = await fetch(`/api/trips/${tripId}/transactions`, {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					transaction_type: transactionType,
					transaction_id: transactionId,
				}),
			});

			if (!response.ok) {
				throw new Error("Failed to unlink transaction");
			}

			fetchTripData();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Unknown error");
		}
	};

	const formatCurrency = (amount: number) => {
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: "USD",
		}).format(amount);
	};

	const formatDate = (dateString: string | null) => {
		if (!dateString) return "Not set";
		return new Date(dateString).toLocaleDateString("en-US", {
			month: "long",
			day: "numeric",
			year: "numeric",
		});
	};

	// Calculate statistics
	const stats = useMemo(() => {
		if (!data) return null;

		const totalExpenses = data.expenses.reduce((sum, e) => sum + e.amount, 0);
		const totalIncome = data.incomes.reduce((sum, i) => sum + i.amount, 0);
		const netAmount = totalIncome - totalExpenses;

		// Group expenses by category
		const expensesByCategory = data.expenses.reduce(
			(acc, expense) => {
				acc[expense.category] = (acc[expense.category] || 0) + expense.amount;
				return acc;
			},
			{} as Record<string, number>,
		);

		const categoryData = Object.entries(expensesByCategory).map(
			([name, value]) => ({
				name: name.charAt(0).toUpperCase() + name.slice(1),
				value,
			}),
		);

		// Group expenses by date for bar chart
		const expensesByDate = data.expenses.reduce(
			(acc, expense) => {
				const date = expense.expense_date;
				acc[date] = (acc[date] || 0) + expense.amount;
				return acc;
			},
			{} as Record<string, number>,
		);

		const timelineData = Object.entries(expensesByDate)
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([date, amount]) => ({
				date: new Date(date).toLocaleDateString("en-US", {
					month: "short",
					day: "numeric",
				}),
				amount,
			}));

		return {
			totalExpenses,
			totalIncome,
			netAmount,
			categoryData,
			timelineData,
		};
	}, [data]);

	if (loading) {
		return (
			<div className="flex items-center justify-center py-12">
				<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
			</div>
		);
	}

	if (error || !data) {
		return (
			<div className="space-y-4">
				<a
					href="/dashboard/trips"
					className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
				>
					<ArrowLeft className="w-4 h-4 mr-1" />
					Back to Trips
				</a>
				<Card>
					<CardContent className="py-12 text-center">
						<p className="text-red-500">{error || "Trip not found"}</p>
					</CardContent>
				</Card>
			</div>
		);
	}

	const { trip, expenses, incomes } = data;

	return (
		<div className="space-y-6">
			{/* Header */}
			<div className="flex items-start justify-between gap-4">
				<div>
					<a
						href="/dashboard/trips"
						className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-2"
					>
						<ArrowLeft className="w-4 h-4 mr-1" />
						Back to Trips
					</a>
					<h1 className="text-3xl font-bold">{trip.title}</h1>
					{trip.description && (
						<p className="text-muted-foreground mt-1">{trip.description}</p>
					)}
				</div>
			</div>

			{/* Trip Info Card */}
			<Card>
				<CardContent className="p-6">
					<div className="flex flex-col md:flex-row gap-6">
						{/* Cover Photo */}
						<div className="w-full md:w-48 h-32 rounded-lg overflow-hidden bg-gradient-to-br from-primary/20 to-primary/5 flex-shrink-0">
							{trip.cover_photo_url ? (
								<img
									src={trip.cover_photo_url}
									alt={trip.title}
									className="w-full h-full object-cover"
								/>
							) : (
								<div className="w-full h-full flex items-center justify-center">
									<Plane className="w-12 h-12 text-primary/30" />
								</div>
							)}
						</div>

						{/* Trip Details */}
						<div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4">
							<div>
								<p className="text-sm text-muted-foreground">Start Date</p>
								<p className="font-medium flex items-center gap-1">
									<Calendar className="w-4 h-4" />
									{formatDate(trip.start_date)}
								</p>
							</div>
							<div>
								<p className="text-sm text-muted-foreground">End Date</p>
								<p className="font-medium flex items-center gap-1">
									<Calendar className="w-4 h-4" />
									{formatDate(trip.end_date)}
								</p>
							</div>
							<div>
								<p className="text-sm text-muted-foreground">Expenses</p>
								<p className="font-medium text-red-500">
									{stats ? formatCurrency(stats.totalExpenses) : "$0.00"}
								</p>
							</div>
							<div>
								<p className="text-sm text-muted-foreground">Income</p>
								<p className="font-medium text-green-500">
									{stats ? formatCurrency(stats.totalIncome) : "$0.00"}
								</p>
							</div>
						</div>
					</div>

					{/* Net Amount */}
					<div className="mt-4 pt-4 border-t">
						<div className="flex items-center justify-between">
							<span className="text-sm text-muted-foreground">Net Amount</span>
							<span
								className={cn(
									"text-xl font-bold",
									stats && stats.netAmount >= 0
										? "text-green-500"
										: "text-red-500",
								)}
							>
								{stats ? formatCurrency(stats.netAmount) : "$0.00"}
							</span>
						</div>
					</div>
				</CardContent>
			</Card>

			{/* Tabs */}
			<Tabs defaultValue="overview" className="space-y-4">
				<TabsList className="grid w-full grid-cols-3 lg:w-auto lg:inline-grid">
					<TabsTrigger value="overview">Overview</TabsTrigger>
					<TabsTrigger value="expenses">
						Expenses ({expenses.length})
					</TabsTrigger>
					<TabsTrigger value="income">Income ({incomes.length})</TabsTrigger>
				</TabsList>

				{/* Overview Tab */}
				<TabsContent value="overview" className="space-y-4">
					{stats && stats.categoryData.length > 0 ? (
						<>
							{/* Category Breakdown */}
							<Card>
								<CardHeader>
									<CardTitle>Spending by Category</CardTitle>
								</CardHeader>
								<CardContent>
									<div className="h-64">
										<ResponsiveContainer width="100%" height="100%">
											<PieChart>
												<Pie
													data={stats.categoryData}
													cx="50%"
													cy="50%"
													innerRadius={60}
													outerRadius={80}
													paddingAngle={5}
													dataKey="value"
												>
													{stats.categoryData.map((_, index) => (
														<Cell
															key={`cell-${index}`}
															fill={COLORS[index % COLORS.length]}
														/>
													))}
												</Pie>
												<Tooltip
													formatter={(value: number) => formatCurrency(value)}
												/>
											</PieChart>
										</ResponsiveContainer>
									</div>
									<div className="flex flex-wrap gap-2 mt-4">
										{stats.categoryData.map((category, index) => (
											<div
												key={category.name}
												className="flex items-center gap-1 text-sm"
											>
												<div
													className="w-3 h-3 rounded-full"
													style={{
														backgroundColor: COLORS[index % COLORS.length],
													}}
												/>
												<span>{category.name}</span>
												<span className="text-muted-foreground">
													({formatCurrency(category.value)})
												</span>
											</div>
										))}
									</div>
								</CardContent>
							</Card>

							{/* Timeline */}
							{stats.timelineData.length > 0 && (
								<Card>
									<CardHeader>
										<CardTitle>Spending Timeline</CardTitle>
									</CardHeader>
									<CardContent>
										<div className="h-64">
											<ResponsiveContainer width="100%" height="100%">
												<BarChart data={stats.timelineData}>
													<CartesianGrid strokeDasharray="3 3" />
													<XAxis dataKey="date" />
													<YAxis
														tickFormatter={(value) => `$${value}`}
													/>
													<Tooltip
														formatter={(value: number) =>
															formatCurrency(value)
														}
													/>
													<Bar
														dataKey="amount"
														fill="hsl(var(--primary))"
													/>
												</BarChart>
											</ResponsiveContainer>
										</div>
									</CardContent>
								</Card>
								)}
							</>
						) : (
							<Card>
								<CardContent className="py-12 text-center">
									<p className="text-muted-foreground">
										No expenses linked to this trip yet.
									</p>
									<Button
										className="mt-4"
										onClick={() => setIsLinkDialogOpen(true)}
									>
										<Plus className="w-4 h-4 mr-2" />
										Add Transactions
									</Button>
								</CardContent>
							</Card>
						)}
					</TabsContent>

				{/* Expenses Tab */}
				<TabsContent value="expenses" className="space-y-4">
					<div className="flex justify-between items-center">
						<h3 className="text-lg font-semibold">Linked Expenses</h3>
						<Button onClick={() => setIsLinkDialogOpen(true)}>
							<Plus className="w-4 h-4 mr-2" />
							Add Expenses
						</Button>
					</div>

					{expenses.length === 0 ? (
						<Card>
							<CardContent className="py-8 text-center">
								<p className="text-muted-foreground">
									No expenses linked to this trip.
								</p>
							</CardContent>
						</Card>
					) : (
						<div className="space-y-2">
							{expenses.map((expense) => (
								<Card key={expense.id}>
									<CardContent className="p-4 flex items-center justify-between">
										<div>
											<p className="font-medium">{expense.description}</p>
											<div className="flex items-center gap-2 text-sm text-muted-foreground">
												<Badge variant="secondary">
													{expense.category}
												</Badge>
												<span>
													{new Date(
														expense.expense_date,
													).toLocaleDateString()}
												</span>
											</div>
										</div>
										<div className="flex items-center gap-4">
											<span className="font-semibold text-red-500">
												{formatCurrency(expense.amount)}
											</span>
											<Button
												variant="ghost"
												size="sm"
												onClick={() =>
													handleUnlinkTransaction("expense", expense.id)
												}
											>
												<Unlink className="w-4 h-4" />
											</Button>
										</div>
									</CardContent>
								</Card>
							))}
							<Card className="bg-muted/50">
								<CardContent className="p-4 flex items-center justify-between">
									<span className="font-medium">Total Expenses</span>
									<span className="font-bold text-red-500">
										{stats ? formatCurrency(stats.totalExpenses) : "$0.00"}
									</span>
								</CardContent>
							</Card>
						</div>
					)}
				</TabsContent>

				{/* Income Tab */}
				<TabsContent value="income" className="space-y-4">
					<div className="flex justify-between items-center">
						<h3 className="text-lg font-semibold">Linked Income</h3>
						<Button onClick={() => setIsLinkDialogOpen(true)}>
							<Plus className="w-4 h-4 mr-2" />
							Add Income
						</Button>
					</div>

					{incomes.length === 0 ? (
						<Card>
							<CardContent className="py-8 text-center">
								<p className="text-muted-foreground">
									No income linked to this trip.
								</p>
							</CardContent>
						</Card>
					) : (
						<div className="space-y-2">
							{incomes.map((income) => (
								<Card key={income.id}>
									<CardContent className="p-4 flex items-center justify-between">
										<div>
											<p className="font-medium">{income.description}</p>
											<div className="flex items-center gap-2 text-sm text-muted-foreground">
												<Badge variant="secondary">
													{income.category}
												</Badge>
												<span>
													{new Date(
														income.income_date,
													).toLocaleDateString()}
												</span>
											</div>
										</div>
										<div className="flex items-center gap-4">
											<span className="font-semibold text-green-500">
												{formatCurrency(income.amount)}
											</span>
											<Button
												variant="ghost"
												size="sm"
												onClick={() =>
													handleUnlinkTransaction("income", income.id)
												}
											>
												<Unlink className="w-4 h-4" />
											</Button>
										</div>
									</CardContent>
								</Card>
							))}
							<Card className="bg-muted/50">
								<CardContent className="p-4 flex items-center justify-between">
									<span className="font-medium">Total Income</span>
									<span className="font-bold text-green-500">
										{stats ? formatCurrency(stats.totalIncome) : "$0.00"}
									</span>
								</CardContent>
							</Card>
						</div>
					)}
				</TabsContent>
			</Tabs>

			{/* Link Transactions Dialog */}
			<Dialog open={isLinkDialogOpen} onOpenChange={setIsLinkDialogOpen}>
				<DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>Link Transactions</DialogTitle>
						<DialogDescription>
							Select expenses and income to link to this trip.
						</DialogDescription>
					</DialogHeader>

					<Tabs defaultValue="expenses" className="mt-4">
						<TabsList className="grid w-full grid-cols-2">
							<TabsTrigger value="expenses">
								Expenses ({availableTransactions.expenses.length})
							</TabsTrigger>
							<TabsTrigger value="income">
								Income ({availableTransactions.incomes.length})
							</TabsTrigger>
						</TabsList>

						<TabsContent value="expenses" className="space-y-2">
							{availableTransactions.expenses.length === 0 ? (
								<p className="text-center text-muted-foreground py-4">
									No available expenses to link.
								</p>
							) : (
								availableTransactions.expenses.map((expense) => (
									<div
										key={expense.id}
										className="flex items-center space-x-3 p-3 border rounded-lg"
									>
										<Checkbox
											checked={selectedTransactions.expenses.includes(
												expense.id,
											)}
											onCheckedChange={(checked) => {
												setSelectedTransactions((prev) => ({
													...prev,
													expenses: checked
														? [...prev.expenses, expense.id]
														: prev.expenses.filter(
																(id) => id !== expense.id,
															),
												}));
											}}
										/>
										<div className="flex-1">
											<p className="font-medium">{expense.description}</p>
											<div className="flex items-center gap-2 text-sm text-muted-foreground">
												<Badge variant="secondary">
													{expense.category}
												</Badge>
												<span>
													{new Date(
														expense.expense_date,
													).toLocaleDateString()}
												</span>
											</div>
										</div>
										<span className="font-medium text-red-500">
											{formatCurrency(expense.amount)}
										</span>
									</div>
								))
								)}
							</TabsContent>

						<TabsContent value="income" className="space-y-2">
							{availableTransactions.incomes.length === 0 ? (
								<p className="text-center text-muted-foreground py-4">
									No available income to link.
								</p>
							) : (
								availableTransactions.incomes.map((income) => (
									<div
										key={income.id}
										className="flex items-center space-x-3 p-3 border rounded-lg"
									>
										<Checkbox
											checked={selectedTransactions.incomes.includes(
												income.id,
											)}
											onCheckedChange={(checked) => {
												setSelectedTransactions((prev) => ({
													...prev,
													incomes: checked
														? [...prev.incomes, income.id]
														: prev.incomes.filter(
																(id) => id !== income.id,
															),
												}));
											}}
										/>
										<div className="flex-1">
											<p className="font-medium">{income.description}</p>
											<div className="flex items-center gap-2 text-sm text-muted-foreground">
												<Badge variant="secondary">
													{income.category}
												</Badge>
												<span>
													{new Date(
														income.income_date,
													).toLocaleDateString()}
												</span>
											</div>
										</div>
										<span className="font-medium text-green-500">
											{formatCurrency(income.amount)}
										</span>
									</div>
								))
								)}
							</TabsContent>
						</Tabs>

						<div className="flex justify-end gap-2 mt-4">
							<Button
								variant="outline"
								onClick={() => setIsLinkDialogOpen(false)}
							>
								Cancel
							</Button>
							<Button
								onClick={handleLinkTransactions}
								disabled={
									isLinking ||
									(selectedTransactions.expenses.length === 0 &&
										selectedTransactions.incomes.length === 0)
								}
							>
								{isLinking ? "Linking..." : "Link Selected"}
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			</div>
	);
}
