"use client";

import { useEffect, useState, useCallback } from "react";
import {
	LineChart,
	Line,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Loader2, TrendingUp, TrendingDown } from "lucide-react";
import type { DateRange } from "react-day-picker";

interface CostDataPoint {
	date: string;
	amount: number;
}

interface CostCategoryData {
	expenses: CostDataPoint[];
	income: CostDataPoint[];
}

interface StatisticsData {
	static: CostCategoryData;
	dynamic: CostCategoryData;
}

interface StatisticsContentProps {
	startDate?: string;
	endDate?: string;
	accountId?: number | null;
}

function toDateString(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

type Granularity = "days" | "months";

interface ChartDataPoint {
	date: string;
	expenses: number;
	income: number;
}

function formatCurrency(value: number): string {
	return new Intl.NumberFormat("de-DE", {
		style: "currency",
		currency: "EUR",
	}).format(value);
}

function formatDateLabel(date: string, granularity: Granularity): string {
	if (granularity === "months") {
		// Input: YYYY-MM, Output: MM/YYYY
		const [year, month] = date.split("-");
		return `${month}/${year}`;
	}
	// Input: YYYY-MM-DD, Output: DD/MM
	const [year, month, day] = date.split("-");
	return `${day}/${month}`;
}

export default function StatisticsContent({
	startDate: initialStartDate,
	endDate: initialEndDate,
	accountId: initialAccountId,
}: StatisticsContentProps) {
	const [data, setData] = useState<StatisticsData | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [granularity, setGranularity] = useState<Granularity>("days");

	// Local state for filters (synced with URL)
	const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
		if (initialStartDate && initialEndDate) {
			return {
				from: new Date(initialStartDate),
				to: new Date(initialEndDate),
			};
		}
		return undefined;
	});
	const [currentAccountId, setCurrentAccountId] = useState<number | null>(initialAccountId ?? null);

	// Listen for filter changes from header components
	useEffect(() => {
		const handleFiltersChanged = (e: CustomEvent) => {
			if (e.detail?.accountId !== undefined) {
				setCurrentAccountId(e.detail.accountId);
			}
			if (e.detail?.dateRange !== undefined) {
				setDateRange(e.detail.dateRange);
			}
		};

		window.addEventListener("filters-changed", handleFiltersChanged as EventListener);
		return () => {
			window.removeEventListener("filters-changed", handleFiltersChanged as EventListener);
		};
	}, []);

	// Derived values for API calls
	const startDate = dateRange?.from ? toDateString(dateRange.from) : initialStartDate;
	const endDate = dateRange?.to ? toDateString(dateRange.to) : initialEndDate;
	const effectiveAccountId = currentAccountId ?? initialAccountId;

	// Update URL when filters change (without full navigation)
	const updateUrlParams = useCallback((
		newDateRange: DateRange | undefined,
		newAccountId: number | null
	) => {
		const url = new URL(window.location.href);
		
		if (newDateRange?.from && newDateRange?.to) {
			url.searchParams.set("start_date", toDateString(newDateRange.from));
			url.searchParams.set("end_date", toDateString(newDateRange.to));
		} else {
			url.searchParams.delete("start_date");
			url.searchParams.delete("end_date");
		}
		
		if (newAccountId !== null) {
			url.searchParams.set("account_id", String(newAccountId));
		} else {
			url.searchParams.delete("account_id");
		}
		
		window.history.replaceState({}, "", url);
	}, []);

	const handleDateRangeChange = (range: DateRange | undefined) => {
		setDateRange(range);
		updateUrlParams(range, currentAccountId);
	};

	const handleAccountChange = (accountId: number | null) => {
		setCurrentAccountId(accountId);
		updateUrlParams(dateRange, accountId);
	};

	const fetchStatistics = useCallback(async () => {
		try {
			setLoading(true);
			const params = new URLSearchParams();
			params.set("granularity", granularity);
			if (startDate) params.set("startDate", startDate);
			if (endDate) params.set("endDate", endDate);
			if (effectiveAccountId !== null && effectiveAccountId !== undefined) {
				params.set("accountId", String(effectiveAccountId));
			}

			const response = await fetch(`/api/statistics?${params.toString()}`);
			if (!response.ok) {
				throw new Error("Failed to fetch statistics");
			}
			const result = await response.json();
			setData(result.data);
			setError(null);
		} catch (err) {
			console.error("Error fetching statistics:", err);
			setError("Failed to load statistics");
		} finally {
			setLoading(false);
		}
	}, [startDate, endDate, effectiveAccountId, granularity]);

	useEffect(() => {
		fetchStatistics();
	}, [fetchStatistics]);

	// Helper to merge data for a specific category
	const mergeChartData = (categoryData: CostCategoryData): ChartDataPoint[] => {
		const allDates = new Set([
			...categoryData.expenses.map((d) => d.date),
			...categoryData.income.map((d) => d.date),
		]);

		return Array.from(allDates)
			.sort()
			.map((date) => ({
				date,
				expenses:
					categoryData.expenses.find((d) => d.date === date)?.amount ?? 0,
				income:
					categoryData.income.find((d) => d.date === date)?.amount ?? 0,
			}));
	};

	const staticChartData = data ? mergeChartData(data.static) : [];
	const dynamicChartData = data ? mergeChartData(data.dynamic) : [];

	const hasStaticData = data &&
		(data.static.expenses.length > 0 || data.static.income.length > 0);
	const hasDynamicData = data &&
		(data.dynamic.expenses.length > 0 || data.dynamic.income.length > 0);
	const hasAnyData = hasStaticData || hasDynamicData;

	const staticTotalExpenses =
		data?.static.expenses.reduce((sum, item) => sum + item.amount, 0) ?? 0;
	const staticTotalIncome =
		data?.static.income.reduce((sum, item) => sum + item.amount, 0) ?? 0;
	const dynamicTotalExpenses =
		data?.dynamic.expenses.reduce((sum, item) => sum + item.amount, 0) ?? 0;
	const dynamicTotalIncome =
		data?.dynamic.income.reduce((sum, item) => sum + item.amount, 0) ?? 0;

	if (loading) {
		return (
			<div className="flex items-center justify-center py-12">
				<div className="flex items-center gap-2">
					<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
					<span className="text-muted-foreground">Loading statistics...</span>
				</div>
			</div>
		);
	}

	if (error) {
		return (
			<div className="flex items-center justify-center py-12">
				<div className="text-destructive">{error}</div>
			</div>
		);
	}

	if (!hasAnyData) {
		return (
			<div className="flex flex-col items-center justify-center py-12 gap-4">
				<div className="text-muted-foreground text-center">
					<p>No data available for the selected period.</p>
					<p className="text-sm mt-1">
						Try adjusting your date range or account filter.
					</p>
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			{/* Header with Granularity Selector */}
			<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
				<div>
					<h2 className="text-2xl font-bold tracking-tight">Statistics</h2>
					<p className="text-muted-foreground">
						View your spending patterns over time
					</p>
				</div>
				<div className="flex items-center gap-2">
					<span className="text-sm text-muted-foreground">Group by:</span>
					<Select
						value={granularity}
						onValueChange={(value) => setGranularity(value as Granularity)}
					>
						<SelectTrigger className="w-[120px]">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="days">Days</SelectItem>
							<SelectItem value="months">Months</SelectItem>
						</SelectContent>
					</Select>
				</div>
			</div>

			{/* Summary Cards - Static Costs */}
			<div className="space-y-2">
				<h3 className="text-lg font-semibold text-muted-foreground">Static Costs (Recurring)</h3>
				<div className="grid gap-4 md:grid-cols-2">
					<Card>
						<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
							<CardTitle className="text-sm font-medium">Static Expenses</CardTitle>
							<TrendingDown className="h-4 w-4 text-red-500" />
						</CardHeader>
						<CardContent>
							<div className="text-2xl font-bold text-red-600 dark:text-red-400">
								{formatCurrency(staticTotalExpenses)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">
								Recurring expenses
							</p>
						</CardContent>
					</Card>

					<Card>
						<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
							<CardTitle className="text-sm font-medium">Static Income</CardTitle>
							<TrendingUp className="h-4 w-4 text-green-500" />
						</CardHeader>
						<CardContent>
							<div className="text-2xl font-bold text-green-600 dark:text-green-400">
								{formatCurrency(staticTotalIncome)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">
								Recurring income
							</p>
						</CardContent>
					</Card>
				</div>
			</div>

			{/* Static Costs Chart */}
			{hasStaticData && (
				<Card>
					<CardHeader>
						<CardTitle className="text-lg">Static Costs Over Time</CardTitle>
					</CardHeader>
					<CardContent>
						<div className="h-[300px]">
							<ResponsiveContainer width="100%" height="100%">
								<LineChart data={staticChartData}>
									<CartesianGrid strokeDasharray="3 3" className="stroke-border" />
									<XAxis
										dataKey="date"
										tickFormatter={(value) => formatDateLabel(value, granularity)}
										stroke="currentColor"
										className="text-muted-foreground text-xs"
									/>
									<YAxis
										tickFormatter={(value) => `€${value}`}
										stroke="currentColor"
										className="text-muted-foreground text-xs"
									/>
									<Tooltip
										contentStyle={{
											backgroundColor: "hsl(var(--card))",
											border: "1px solid hsl(var(--border))",
											borderRadius: "6px",
										}}
										labelStyle={{ color: "hsl(var(--foreground))" }}
										formatter={(value: number, name: string) => [formatCurrency(value), name]}
										labelFormatter={(label: string) =>
											formatDateLabel(label, granularity)
										}
									/>
									<Legend />
									<Line
										type="monotone"
										dataKey="expenses"
										name="Expenses"
										stroke="#ef4444"
										strokeWidth={2}
										dot={false}
										activeDot={{ r: 5, fill: "#ef4444" }}
									/>
									<Line
										type="monotone"
										dataKey="income"
										name="Income"
										stroke="#22c55e"
										strokeWidth={2}
										dot={false}
										activeDot={{ r: 5, fill: "#22c55e" }}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					</CardContent>
				</Card>
			)}

			{/* Summary Cards - Dynamic Costs */}
			<div className="space-y-2 pt-4">
				<h3 className="text-lg font-semibold text-muted-foreground">Dynamic Costs (One-time)</h3>
				<div className="grid gap-4 md:grid-cols-2">
					<Card>
						<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
							<CardTitle className="text-sm font-medium">Dynamic Expenses</CardTitle>
							<TrendingDown className="h-4 w-4 text-orange-500" />
						</CardHeader>
						<CardContent>
							<div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
								{formatCurrency(dynamicTotalExpenses)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">
								One-time expenses
							</p>
						</CardContent>
					</Card>

					<Card>
						<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
							<CardTitle className="text-sm font-medium">Dynamic Income</CardTitle>
							<TrendingUp className="h-4 w-4 text-blue-500" />
						</CardHeader>
						<CardContent>
							<div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
								{formatCurrency(dynamicTotalIncome)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">
								One-time income
							</p>
						</CardContent>
					</Card>
				</div>
			</div>

			{/* Dynamic Costs Chart */}
			{hasDynamicData && (
				<Card>
					<CardHeader>
						<CardTitle className="text-lg">Dynamic Costs Over Time</CardTitle>
					</CardHeader>
					<CardContent>
						<div className="h-[300px]">
							<ResponsiveContainer width="100%" height="100%">
								<LineChart data={dynamicChartData}>
									<CartesianGrid strokeDasharray="3 3" className="stroke-border" />
									<XAxis
										dataKey="date"
										tickFormatter={(value) => formatDateLabel(value, granularity)}
										stroke="currentColor"
										className="text-muted-foreground text-xs"
									/>
									<YAxis
										tickFormatter={(value) => `€${value}`}
										stroke="currentColor"
										className="text-muted-foreground text-xs"
									/>
									<Tooltip
										contentStyle={{
											backgroundColor: "hsl(var(--card))",
											border: "1px solid hsl(var(--border))",
											borderRadius: "6px",
										}}
										labelStyle={{ color: "hsl(var(--foreground))" }}
										formatter={(value: number, name: string) => [formatCurrency(value), name]}
										labelFormatter={(label: string) =>
											formatDateLabel(label, granularity)
										}
									/>
									<Legend />
									<Line
										type="monotone"
										dataKey="expenses"
										name="Expenses"
										stroke="#f97316"
										strokeWidth={2}
										dot={false}
										activeDot={{ r: 5, fill: "#f97316" }}
									/>
									<Line
										type="monotone"
										dataKey="income"
										name="Income"
										stroke="#3b82f6"
										strokeWidth={2}
										dot={false}
										activeDot={{ r: 5, fill: "#3b82f6" }}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					</CardContent>
				</Card>
			)}
		</div>
	);
}
