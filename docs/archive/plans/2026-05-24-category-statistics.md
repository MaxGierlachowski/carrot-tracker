# Category-Based Spending Distribution Implementation Plan

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a bar chart to the Statistics page showing total spending broken down by expense category.

**Architecture:** New `/api/statistics/by-category` endpoint queries the `expenses` table grouped by category with SUM(amount). New `CategoryBarChart.tsx` React component renders a Recharts BarChart. Integrated into the existing `StatisticsContent.tsx` below the Dynamic Costs chart. Reuses existing filter infrastructure (date range, account).

**Tech Stack:** Astro (API route), Supabase JS client, React 19, Recharts, shadcn/ui (Card), Tailwind CSS v4

**Spec:** `docs/specs/2026-05-24-category-statistics-design.md`

---

### Task 1: Create API endpoint

**Files:**
- Create: `src/pages/api/statistics/by-category.ts`

- [ ] **Step 1: Create the API endpoint file**

```typescript
import type { APIRoute } from "astro";
import { materializeExpenses } from "@/lib/recurring";

const CATEGORY_LABELS: Record<string, string> = {
	food: "Food & Dining",
	transport: "Transportation",
	shopping: "Shopping",
	bills: "Bills & Utilities",
	entertainment: "Entertainment",
	health: "Health & Fitness",
	other: "Other",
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

export const GET: APIRoute = async ({ locals, url }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	const startDateParam = url.searchParams.get("startDate");
	const endDateParam = url.searchParams.get("endDate");
	const accountIdParam = url.searchParams.get("accountId");

	const hasDateFilter = startDateParam && endDateParam;
	const hasAccountFilter = accountIdParam && accountIdParam !== "null";

	try {
		if (hasDateFilter) {
			await materializeExpenses(supabase, user.id, startDateParam, endDateParam);
		}

		let query = supabase.from("expenses").select("category, amount");

		if (hasDateFilter) {
			query = query
				.gte("expense_date", startDateParam)
				.lte("expense_date", endDateParam);
		}

		if (hasAccountFilter) {
			query = query.eq("account_id", parseInt(accountIdParam, 10));
		}

		const { data, error } = await query;

		if (error) throw error;

		// Group by category
		const categoryTotals = new Map<string, number>();
		for (const row of data ?? []) {
			const current = categoryTotals.get(row.category) ?? 0;
			categoryTotals.set(row.category, current + Number(row.amount));
		}

		const totalSpent = Array.from(categoryTotals.values()).reduce(
			(sum, amount) => sum + amount, 0,
		);

		// Build sorted items (descending by amount, "other" last)
		const items: CategoryBreakdownItem[] = Array.from(categoryTotals.entries())
			.map(([category, amount]) => ({
				category,
				label: CATEGORY_LABELS[category] ?? category,
				amount,
				percentage: totalSpent > 0
					? Math.round((amount / totalSpent) * 1000) / 10
					: 0,
			}))
			.sort((a, b) => {
				if (a.category === "other") return 1;
				if (b.category === "other") return -1;
				return b.amount - a.amount;
			});

		const response: CategoryBreakdownResponse = {
			data: { items, totalSpent },
		};

		return new Response(JSON.stringify(response), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	} catch (error) {
		console.error("Error fetching category breakdown:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};
```

- [ ] **Step 2: Verify file exists and has no syntax errors**

Run: `cd /paperclip/workspace/carrot-tracker && npx astro check 2>&1 | head -20`
Expected: No TypeScript errors

- [ ] **Step 3: Commit**

```bash
git add src/pages/api/statistics/by-category.ts
git commit -m "feat: add category breakdown statistics API endpoint"
```

---

### Task 2: Create CategoryBarChart component

**Files:**
- Create: `src/components/react/CategoryBarChart.tsx`

- [ ] **Step 1: Create the CategoryBarChart component**

```typescript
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
				{/* Category legend with percentages */}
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
```

- [ ] **Step 2: Verify file compiles**

Run: `cd /paperclip/workspace/carrot-tracker && npx astro check 2>&1 | head -20`
Expected: No TypeScript errors

- [ ] **Step 3: Commit**

```bash
git add src/components/react/CategoryBarChart.tsx
git commit -m "feat: add CategoryBarChart component for spending breakdown"
```

---

### Task 3: Integrate into StatisticsContent

**Files:**
- Modify: `src/components/react/StatisticsContent.tsx`

- [ ] **Step 1: Add CategoryBarChart import**

Add after the existing imports at the top of the file:

```typescript
import CategoryBarChart from "./CategoryBarChart";
```

- [ ] **Step 2: Add CategoryBarChart to the rendering**

Add before the closing `</div>` of the main container (after the Dynamic Costs chart section, around line 464):

```tsx
			{/* Spending by Category */}
			<div className="pt-4">
				<CategoryBarChart
					startDate={startDate}
					endDate={endDate}
					accountId={effectiveAccountId}
				/>
			</div>
```

- [ ] **Step 3: Verify the build compiles**

Run: `cd /paperclip/workspace/carrot-tracker && npx astro check 2>&1 | head -30`
Expected: No TypeScript errors

- [ ] **Step 4: Commit**

```bash
git add src/components/react/StatisticsContent.tsx
git commit -m "feat: integrate CategoryBarChart into statistics page"
```

---

### Task 4: Commit plan and spec documents

- [ ] **Step 1: Add all doc files and commit**

```bash
git add docs/specs/2026-05-24-category-statistics-design.md docs/plans/2026-05-24-category-statistics.md
git commit -m "docs: add category statistics design spec and implementation plan"
```

---

### Task 5: Create feature branch, push, and open PR

- [ ] **Step 1: Create and switch to a new feature branch from main**

```bash
cd /paperclip/workspace/carrot-tracker
git stash  # if needed
git checkout main
git pull origin main
git checkout -b feat/SUP-28-category-statistics
git stash pop  # if needed
```

- [ ] **Step 2: Commit any remaining changes, push, and open PR**

```bash
git push origin feat/SUP-28-category-statistics
gh pr create \
  --base main \
  --head feat/SUP-28-category-statistics \
  --title "feat: add category-based spending distribution chart" \
  --body "## Summary

Adds a new bar chart to the Statistics page showing spending broken down by expense category.

## Changes

- New \`GET /api/statistics/by-category\` endpoint — groups expenses by category with SUM(amount)
- New \`CategoryBarChart.tsx\` — horizontal BarChart with per-category colors, tooltips, and percentage legend
- Integration into \`StatisticsContent.tsx\` below existing charts

## Design

See \`docs/specs/2026-05-24-category-statistics-design.md\`

Closes SUP-28"
```

- [ ] **Step 3: Verify each commit includes Co-Authored-By**

```bash
git log --format="%h %s%n%b" --all | head -30
```

---
