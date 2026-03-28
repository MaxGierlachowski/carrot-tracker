"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";

export default function DebugDataView() {
	const [data, setData] = useState<any>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	const fetchData = async () => {
		setLoading(true);
		try {
			const response = await fetch("/api/admin/debug-data");
			const result = await response.json();
			if (response.ok) {
				setData(result.data);
				setError(null);
			} else {
				setError(result.error || "Failed to fetch data");
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error");
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, []);

	if (loading) {
		return (
			<Card>
				<CardContent className="pt-6 text-center">
					<Loader2 className="mx-auto h-6 w-6 animate-spin" />
					<p className="text-sm text-muted-foreground mt-2">Loading...</p>
				</CardContent>
			</Card>
		);
	}

	if (error) {
		return (
			<Card>
				<CardContent className="pt-6">
					<p className="text-sm text-destructive">Error: {error}</p>
					<Button onClick={fetchData} variant="outline" size="sm" className="mt-2">
						Retry
					</Button>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between">
				<CardTitle>Debug: Current Data</CardTitle>
				<Button onClick={fetchData} variant="outline" size="sm">
					<RefreshCw className="h-4 w-4 mr-2" />
					Refresh
				</Button>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="rounded-lg bg-muted p-3">
					<p className="font-mono text-sm">{data?.calculation}</p>
					<p className="text-lg font-bold mt-1">Remaining: €{data?.remaining}</p>
				</div>

				<div>
					<h4 className="font-semibold mb-2">Expenses ({data?.expenses?.length || 0}):</h4>
					{data?.expenses?.length === 0 ? (
						<p className="text-sm text-muted-foreground">No expenses</p>
					) : (
						<ul className="space-y-1 text-sm">
							{data?.expenses?.map((e: any, i: number) => (
								<li key={i} className="flex justify-between">
									<span>{e.description}</span>
									<span className="text-orange-600">-€{e.amount}</span>
								</li>
							))}
							<li className="font-semibold border-t pt-1 mt-2">
								<span>Total:</span>
								<span>€{data?.totalExpenses}</span>
							</li>
						</ul>
					)}
				</div>

				<div>
					<h4 className="font-semibold mb-2">Incomes ({data?.incomes?.length || 0}):</h4>
					{data?.incomes?.length === 0 ? (
						<p className="text-sm text-muted-foreground">No incomes</p>
					) : (
						<ul className="space-y-1 text-sm">
							{data?.incomes?.map((inc: any, i: number) => (
								<li key={i} className="flex justify-between">
									<span>{inc.description}</span>
									<span className="text-green-600">+€{inc.amount}</span>
								</li>
							))}
							<li className="font-semibold border-t pt-1 mt-2">
								<span>Total:</span>
								<span>€{data?.totalIncomes}</span>
							</li>
						</ul>
					)}
				</div>
			</CardContent>
		</Card>
	);
}
