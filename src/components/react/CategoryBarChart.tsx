import { Loader2, PieChart } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import { onAppEvent } from "@/lib/events";
import { formatCurrency } from "@/lib/format";

const CATEGORY_COLORS: Record<string, string> = {
  food: "#ef4444",
  transport: "#f97316",
  shopping: "#eab308",
  bills: "#3b82f6",
  entertainment: "#8b5cf6",
  health: "#22c55e",
  other: "#6b7280",
};

/** One category's share, as `statistics/by-category` reports it. */
interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
  percentage: number;
}

interface CategoryBreakdown {
  categories: CategoryBreakdownItem[];
  total: number;
}

interface CategoryBarChartProps {
  startDate?: string;
  endDate?: string;
  accountId?: string | null;
}

export default function CategoryBarChart({ startDate, endDate, accountId }: CategoryBarChartProps) {
  const [data, setData] = useState<CategoryBreakdown | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      setData(
        await api.get<CategoryBreakdown>("/api/statistics/by-category", {
          startDate,
          endDate,
          accountId: accountId ?? undefined,
        }),
      );
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Failed to load category breakdown"));
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, accountId]);

  useEffect(() => {
    fetchData();
    // Editing a transaction or a series changes what this chart shows, so it
    // has to refetch on those too -- it used to go stale until a hard reload.
    return onAppEvent(["transactions-changed", "recurring-changed"], fetchData);
  }, [fetchData]);

  // The axis needs a field to read; the API answers with the bare category key.
  const chartData = useMemo(
    () => (data?.categories ?? []).map((c) => ({ ...c, label: getCategoryLabel(c.category) })),
    [data],
  );

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Spending by Category</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">Loading category breakdown...</span>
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

  if (!data || data.categories.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Spending by Category</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center gap-4 py-8">
            <PieChart className="h-12 w-12 text-muted-foreground" />
            <div className="text-center text-muted-foreground">
              <p>No spending data for the selected period.</p>
              <p className="mt-1 text-sm">Try adjusting your date range or account filter.</p>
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
        <p className="text-sm text-muted-foreground">Total: {formatCurrency(data.total)}</p>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          {/* An explicit pixel height: with height="100%" recharts measures -1
              on the first render and warns before the ResizeObserver fires. */}
          <ResponsiveContainer width="100%" height={300} minWidth={0}>
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(value) => formatCurrency(Number(value ?? 0), { decimals: false })}
                stroke="currentColor"
                className="text-xs text-muted-foreground"
              />
              <YAxis
                type="category"
                dataKey="label"
                stroke="currentColor"
                className="text-xs text-muted-foreground"
                width={120}
              />
              <Tooltip
                contentStyle={{
                  // The design tokens are complete oklch colours, so they go in
                  // bare: hsl(var(--card)) would wrap one in hsl() and render black.
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                }}
                labelStyle={{ color: "var(--foreground)" }}
                formatter={(value) => [formatCurrency(Number(value ?? 0)), "Amount"]}
                labelFormatter={(label) => String(label ?? "")}
              />
              <Bar dataKey="amount" name="Amount" radius={[0, 4, 4, 0]} barSize={24}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={CATEGORY_COLORS[entry.category] ?? CATEGORY_COLORS.other}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {data.categories.map((item) => (
            <div key={item.category} className="flex items-center gap-2">
              <div
                className="h-3 w-3 flex-shrink-0 rounded-sm"
                style={{
                  backgroundColor: CATEGORY_COLORS[item.category] ?? CATEGORY_COLORS.other,
                }}
              />
              <span className="text-xs text-muted-foreground">
                {getCategoryLabel(item.category)}
              </span>
              <span className="ml-auto text-xs font-medium">{item.percentage}%</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
