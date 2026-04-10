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

interface StatisticsData {
	expenses: CostDataPoint[];
	income: CostDataPoint[];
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

	// Merge data for charts
	const chartData: ChartDataPoint[] = (() => {
		if (!data) return [];

		const allDates = new Set([
			...data.expenses.map((d) => d.date),
			...data.income.map((d) => d.date),
		]);

		return Array.from(allDates)
			.sort()
			.map((date) => ({
				date,
				expenses:
					data.expenses.find((d) => d.date === date)?.amount ?? 0,
				income:
					data.income.find((d) => d.date === date)?.amount ?? 0,
			}));
	})();

	const hasData =
		data &&
		(data.expenses.length > 0 || data.income.length > 0);

	const totalExpenses =
		data?.expenses.reduce((sum, item) => sum + item.amount, 0) ?? 0;
	const totalIncome =
		data?.income.reduce((sum, item) => sum + item.amount, 0) ?? 0;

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

	if (!hasData) {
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

			{/* Summary Cards */}
			<div className="grid gap-4 md:grid-cols-2">
				<Card>
					<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
						<CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
						<TrendingDown className="h-4 w-4 text-red-500" />
					</CardHeader>
					<CardContent>
						<div className="text-2xl font-bold text-red-600 dark:text-red-400">
							{formatCurrency(totalExpenses)}
						</div>
						<p className="text-xs text-muted-foreground mt-1">
							All expenses combined
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
						<CardTitle className="text-sm font-medium">Total Income</CardTitle>
						<TrendingUp className="h-4 w-4 text-green-500" />
					</CardHeader>
					<CardContent>
						<div className="text-2xl font-bold text-green-600 dark:text-green-400">
							{formatCurrency(totalIncome)}
						</div>
						<p className="text-xs text-muted-foreground mt-1">
							All income combined
						</p>
					</CardContent>
				</Card>
			</div>

			{/* Chart */}
			<Card>
				<CardHeader>
					<CardTitle className="text-lg">Expenses vs Income Over Time</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="h-[400px]">
						<ResponsiveContainer width="100%" height="100%">
							<LineChart data={chartData}>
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
		</div>
	);
}
