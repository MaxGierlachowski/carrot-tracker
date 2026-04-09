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

interface CostDataPoint {
	date: string;
	amount: number;
}

interface StatisticsData {
	fixedCosts: CostDataPoint[];
	variableCosts: CostDataPoint[];
}

interface StatisticsContentProps {
	startDate?: string;
	endDate?: string;
	accountId?: number | null;
}

type Granularity = "days" | "months";

interface ChartDataPoint {
	date: string;
	fixedCosts: number;
	variableCosts: number;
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
	startDate,
	endDate,
	accountId,
}: StatisticsContentProps) {
	const [data, setData] = useState<StatisticsData | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [granularity, setGranularity] = useState<Granularity>("days");

	const fetchStatistics = useCallback(async () => {
		try {
			setLoading(true);
			const params = new URLSearchParams();
			params.set("granularity", granularity);
			if (startDate) params.set("startDate", startDate);
			if (endDate) params.set("endDate", endDate);
			if (accountId !== null && accountId !== undefined) {
				params.set("accountId", String(accountId));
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
	}, [startDate, endDate, accountId, granularity]);

	useEffect(() => {
		fetchStatistics();
	}, [fetchStatistics]);

	// Merge data for charts
	const chartData: ChartDataPoint[] = (() => {
		if (!data) return [];

		const allDates = new Set([
			...data.fixedCosts.map((d) => d.date),
			...data.variableCosts.map((d) => d.date),
		]);

		return Array.from(allDates)
			.sort()
			.map((date) => ({
				date,
				fixedCosts:
					data.fixedCosts.find((d) => d.date === date)?.amount ?? 0,
				variableCosts:
					data.variableCosts.find((d) => d.date === date)?.amount ?? 0,
			}));
	})();

	const hasData =
		data &&
		(data.fixedCosts.length > 0 || data.variableCosts.length > 0);

	const totalFixedCosts =
		data?.fixedCosts.reduce((sum, item) => sum + item.amount, 0) ?? 0;
	const totalVariableCosts =
		data?.variableCosts.reduce((sum, item) => sum + item.amount, 0) ?? 0;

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
						<CardTitle className="text-sm font-medium">Fixed Costs</CardTitle>
						<TrendingUp className="h-4 w-4 text-teal-500" />
					</CardHeader>
					<CardContent>
						<div className="text-2xl font-bold text-teal-600 dark:text-teal-400">
							{formatCurrency(totalFixedCosts)}
						</div>
						<p className="text-xs text-muted-foreground mt-1">
							Recurring expenses
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
						<CardTitle className="text-sm font-medium">Variable Costs</CardTitle>
						<TrendingDown className="h-4 w-4 text-amber-500" />
					</CardHeader>
					<CardContent>
						<div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
							{formatCurrency(totalVariableCosts)}
						</div>
						<p className="text-xs text-muted-foreground mt-1">
							One-time expenses
						</p>
					</CardContent>
				</Card>
			</div>

			{/* Charts */}
			<div className="grid gap-6 lg:grid-cols-2">
				{/* Fixed Costs Chart */}
				<Card>
					<CardHeader>
						<CardTitle className="text-lg">Fixed Costs Over Time</CardTitle>
					</CardHeader>
					<CardContent>
						<div className="h-[300px]">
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
										formatter={(value: number) => [formatCurrency(value), "Amount"]}
										labelFormatter={(label: string) =>
											formatDateLabel(label, granularity)
										}
									/>
									<Legend />
									<Line
										type="monotone"
										dataKey="fixedCosts"
										name="Fixed Costs"
										stroke="hsl(var(--chart-1))"
										strokeWidth={2}
										dot={{ fill: "hsl(var(--chart-1))", strokeWidth: 0, r: 3 }}
										activeDot={{ r: 5 }}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					</CardContent>
				</Card>

				{/* Variable Costs Chart */}
				<Card>
					<CardHeader>
						<CardTitle className="text-lg">Variable Costs Over Time</CardTitle>
					</CardHeader>
					<CardContent>
						<div className="h-[300px]">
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
										formatter={(value: number) => [formatCurrency(value), "Amount"]}
										labelFormatter={(label: string) =>
											formatDateLabel(label, granularity)
										}
									/>
									<Legend />
									<Line
										type="monotone"
										dataKey="variableCosts"
										name="Variable Costs"
										stroke="hsl(var(--chart-2))"
										strokeWidth={2}
										dot={{ fill: "hsl(var(--chart-2))", strokeWidth: 0, r: 3 }}
										activeDot={{ r: 5 }}
									/>
								</LineChart>
							</ResponsiveContainer>
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
