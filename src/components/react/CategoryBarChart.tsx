"use client";

import { useEffect, useState } from "react";
import {
	BarChart,
	Bar,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	ResponsiveContainer,
	Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, PieChart } from "lucide-react";

const CATEGORY_COLORS: Record<string, string> = {
	food: "#ef4444",
	transport: "#f97316",
	shopping: "#eab308",
	bills: "#3b82f6",
	entertainment: "#8b5cf6",
	health: "#22c55e",
	other: "#6b7280",
};

interface CategoryBreakdownItem {
	category: string;
	label: string;
	amount: number;
	percentage: number;
}

interface CategoryBreakdownResponse {
	data: {
		items: CategoryBreakdownItem[];
		totalSpent: number;
	};
}

interface CategoryBarChartProps {
	startDate?: string;
	endDate?: string;
	accountId?: number | null;
}

function formatCurrency(value: number): string {
	return new Intl.NumberFormat("de-DE", {
		style: "currency",
		currency: "EUR",
	}).format(value);
}

export default function CategoryBarChart({
	startDate,
	endDate,
	accountId,
}: CategoryBarChartProps) {
	const [data, setData] = useState<CategoryBreakdownResponse["data"] | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const fetchData = async () => {
			try {
				setLoading(true);
				const params = new URLSearchParams();
				if (startDate) params.set("startDate", startDate);
				if (endDate) params.set("endDate", endDate);
				if (accountId !== null && accountId !== undefined) {
					params.set("accountId", String(accountId));
				}

				const response = await fetch(
					`/api/statistics/by-category?${params.toString()}`,
				);
				if (!response.ok) {
					throw new Error("Failed to fetch category breakdown");
				}
				const result: CategoryBreakdownResponse = await response.json();
				setData(result.data);
				setError(null);
			} catch (err) {
				console.error("Error fetching category breakdown:", err);
				setError("Failed to load category breakdown");
			} finally {
				setLoading(false);
			}
		};

		fetchData();
	}, [startDate, endDate, accountId]);

	if (loading) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="text-lg">Spending by Category</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="flex items-center justify-center py-8">
						<div className="flex items-center gap-2">
							<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
							<span className="text-muted-foreground">
								Loading category breakdown...
							</span>
						</div>
					</div>
				</CardContent>
			</Card>
		);
	}

	if (error) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="text-lg">Spending by Category</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="flex items-center justify-center py-8">
						<div className="text-destructive">{error}</div>
					</div>
				</CardContent>
			</Card>
		);
	}

	if (!data || data.items.length === 0) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="text-lg">Spending by Category</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="flex flex-col items-center justify-center py-8 gap-4">
						<PieChart className="h-12 w-12 text-muted-foreground" />
						<div className="text-muted-foreground text-center">
							<p>No spending data for the selected period.</p>
							<p className="text-sm mt-1">
								Try adjusting your date range or account filter.
							</p>
						</div>
					</div>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-lg">Spending by Category</CardTitle>
				<p className="text-sm text-muted-foreground">
					Total: {formatCurrency(data.totalSpent)}
				</p>
			</CardHeader>
			<CardContent>
				<div className="h-[300px]">
					<ResponsiveContainer width="100%" height="100%">
						<BarChart
							data={data.items}
							layout="vertical"
							margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
						>
							<CartesianGrid
								strokeDasharray="3 3"
								className="stroke-border"
								horizontal={false}
							/>
							<XAxis
								type="number"
								tickFormatter={(value) => `€${value}`}
								stroke="currentColor"
								className="text-muted-foreground text-xs"
							/>
							<YAxis
								type="category"
								dataKey="label"
								stroke="currentColor"
								className="text-muted-foreground text-xs"
								width={120}
							/>
							<Tooltip
								contentStyle={{
									backgroundColor: "hsl(var(--card))",
									border: "1px solid hsl(var(--border))",
									borderRadius: "6px",
								}}
								labelStyle={{ color: "hsl(var(--foreground))" }}
								formatter={(value: number) => [
									formatCurrency(value),
									"Amount",
								]}
								labelFormatter={(label: string) => label}
							/>
							<Bar
								dataKey="amount"
								name="Amount"
								radius={[0, 4, 4, 0]}
								barSize={24}
							>
								{data.items.map((entry) => (
									<Cell
										key={entry.category}
										fill={
											CATEGORY_COLORS[entry.category] ??
											CATEGORY_COLORS.other
										}
									/>
								))}
							</Bar>
						</BarChart>
					</ResponsiveContainer>
				</div>
				<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-4">
					{data.items.map((item) => (
						<div key={item.category} className="flex items-center gap-2">
							<div
								className="h-3 w-3 rounded-sm flex-shrink-0"
								style={{
									backgroundColor:
										CATEGORY_COLORS[item.category] ??
										CATEGORY_COLORS.other,
								}}
							/>
							<span className="text-xs text-muted-foreground">
								{item.label}
							</span>
							<span className="text-xs font-medium ml-auto">
								{item.percentage}%
							</span>
						</div>
					))}
				</div>
			</CardContent>
		</Card>
	);
}
