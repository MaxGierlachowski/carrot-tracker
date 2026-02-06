import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, TrendingDown, DollarSign, Loader2 } from "lucide-react";

interface SummaryData {
	totalSpent: number;
	totalIncome: number;
	remaining: number;
	month: string;
}

function formatCurrency(value: number): string {
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
	}).format(value);
}

function formatMonth(monthStr: string): string {
	// monthStr is "YYYY-MM", e.g. "2026-02"
	const [year, month] = monthStr.split("-");
	const date = new Date(Number(year), Number(month) - 1);
	return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export default function SummaryCards() {
	const [summary, setSummary] = useState<SummaryData | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const fetchSummary = useCallback(async () => {
		try {
			const response = await fetch("/api/summary");
			if (!response.ok) {
				throw new Error("Failed to fetch summary");
			}
			const result = await response.json();
			setSummary(result.data);
			setError(null);
		} catch (err) {
			console.error("Error fetching summary:", err);
			setError("Failed to load summary");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		fetchSummary();

		// Listen for expense/income changes to refresh the summary
		const handleRefresh = () => fetchSummary();

		window.addEventListener("expense-created", handleRefresh);
		window.addEventListener("expense-deleted", handleRefresh);
		window.addEventListener("income-created", handleRefresh);
		window.addEventListener("income-deleted", handleRefresh);

		return () => {
			window.removeEventListener("expense-created", handleRefresh);
			window.removeEventListener("expense-deleted", handleRefresh);
			window.removeEventListener("income-created", handleRefresh);
			window.removeEventListener("income-deleted", handleRefresh);
		};
	}, [fetchSummary]);

	const monthLabel = summary ? formatMonth(summary.month) : "This month";
	const isPositiveRemaining = (summary?.remaining ?? 0) >= 0;

	return (
		<div className="grid gap-4 md:grid-cols-3 mb-8">
			<Card>
				<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
					<CardTitle className="text-sm font-medium">Total Spent</CardTitle>
					<DollarSign className="h-4 w-4 text-muted-foreground" />
				</CardHeader>
				<CardContent>
					{loading ? (
						<div className="flex items-center gap-2">
							<Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
							<span className="text-sm text-muted-foreground">Loading...</span>
						</div>
					) : error ? (
						<div className="text-sm text-destructive">{error}</div>
					) : (
						<>
							<div className="text-2xl font-bold text-red-600 dark:text-red-400">
								{formatCurrency(summary?.totalSpent ?? 0)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">{monthLabel}</p>
						</>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
					<CardTitle className="text-sm font-medium">Income</CardTitle>
					<TrendingUp className="h-4 w-4 text-muted-foreground" />
				</CardHeader>
				<CardContent>
					{loading ? (
						<div className="flex items-center gap-2">
							<Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
							<span className="text-sm text-muted-foreground">Loading...</span>
						</div>
					) : error ? (
						<div className="text-sm text-destructive">{error}</div>
					) : (
						<>
							<div className="text-2xl font-bold text-green-600 dark:text-green-400">
								{formatCurrency(summary?.totalIncome ?? 0)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">{monthLabel}</p>
						</>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
					<CardTitle className="text-sm font-medium">Remaining</CardTitle>
					{isPositiveRemaining ? (
						<TrendingUp className="h-4 w-4 text-muted-foreground" />
					) : (
						<TrendingDown className="h-4 w-4 text-muted-foreground" />
					)}
				</CardHeader>
				<CardContent>
					{loading ? (
						<div className="flex items-center gap-2">
							<Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
							<span className="text-sm text-muted-foreground">Loading...</span>
						</div>
					) : error ? (
						<div className="text-sm text-destructive">{error}</div>
					) : (
						<>
							<div
								className={`text-2xl font-bold ${
									isPositiveRemaining
										? "text-green-600 dark:text-green-400"
										: "text-red-600 dark:text-red-400"
								}`}
							>
								{formatCurrency(summary?.remaining ?? 0)}
							</div>
							<p className="text-xs text-muted-foreground mt-1">
								{isPositiveRemaining ? "Available" : "Over budget"}
							</p>
						</>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
