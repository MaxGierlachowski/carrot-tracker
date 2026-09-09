import { Loader2, PieChart } from "lucide-react";
import { useEffect, useState } from "react";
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
  accountId?: string | null;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

export default function CategoryBarChart({ startDate, endDate, accountId }: CategoryBarChartProps) {
  const [data, setData] = useState<CategoryBreakdownResponse["data"] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const params = new URLSearchParams();
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
        if (accountId !== null && accountId !== undefined) {
          params.set("accountId", String(accountId));
        }

        const response = await fetch(`/api/statistics/by-category?${params.toString()}`);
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
        setIsLoading(false);
      }
    };

    fetchData();
  }, [startDate, endDate, accountId]);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Spending by Category</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="flex items-center gap-2">
              <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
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

  if (!data || data.items.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Spending by Category</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center gap-4 py-8">
            <PieChart className="text-muted-foreground h-12 w-12" />
            <div className="text-muted-foreground text-center">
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
        <p className="text-muted-foreground text-sm">Total: {formatCurrency(data.totalSpent)}</p>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.items}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" horizontal={false} />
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
                formatter={(value) => [formatCurrency(Number(value ?? 0)), "Amount"]}
                labelFormatter={(label) => String(label ?? "")}
              />
              <Bar dataKey="amount" name="Amount" radius={[0, 4, 4, 0]} barSize={24}>
                {data.items.map((entry) => (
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
          {data.items.map((item) => (
            <div key={item.category} className="flex items-center gap-2">
              <div
                className="h-3 w-3 flex-shrink-0 rounded-sm"
                style={{
                  backgroundColor: CATEGORY_COLORS[item.category] ?? CATEGORY_COLORS.other,
                }}
              />
              <span className="text-muted-foreground text-xs">{item.label}</span>
              <span className="ml-auto text-xs font-medium">{item.percentage}%</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
