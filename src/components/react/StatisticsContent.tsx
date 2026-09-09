import { Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import CategoryBarChart from "./CategoryBarChart";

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
  accountId?: string | null;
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
  const [_year, month, day] = date.split("-");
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
  const [granularity, setGranularity] = useState<Granularity>("months");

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
  const [currentAccountId, setCurrentAccountId] = useState<string | null>(initialAccountId ?? null);

  // Listen for filter changes from header components
  useEffect(() => {
    const handleFiltersChanged = (e: CustomEvent) => {
      if (e.detail?.accountId !== undefined) {
        setCurrentAccountId(e.detail.accountId);
      }
      if ("dateRange" in e.detail) {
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
        expenses: categoryData.expenses.find((d) => d.date === date)?.amount ?? 0,
        income: categoryData.income.find((d) => d.date === date)?.amount ?? 0,
      }));
  };

  const staticChartData = data ? mergeChartData(data.static) : [];
  const dynamicChartData = data ? mergeChartData(data.dynamic) : [];

  const hasStaticData = data && (data.static.expenses.length > 0 || data.static.income.length > 0);
  const hasDynamicData =
    data && (data.dynamic.expenses.length > 0 || data.dynamic.income.length > 0);
  const hasAnyData = hasStaticData || hasDynamicData;

  const staticTotalExpenses =
    data?.static.expenses.reduce((sum, item) => sum + item.amount, 0) ?? 0;
  const staticTotalIncome = data?.static.income.reduce((sum, item) => sum + item.amount, 0) ?? 0;
  const dynamicTotalExpenses =
    data?.dynamic.expenses.reduce((sum, item) => sum + item.amount, 0) ?? 0;
  const dynamicTotalIncome = data?.dynamic.income.reduce((sum, item) => sum + item.amount, 0) ?? 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex items-center gap-2">
          <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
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
      <div className="flex flex-col items-center justify-center gap-4 py-12">
        <div className="text-muted-foreground text-center">
          <p>No data available for the selected period.</p>
          <p className="mt-1 text-sm">Try adjusting your date range or account filter.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Granularity Selector */}
      <div className="flex items-center justify-end gap-2">
        <span className="text-muted-foreground text-sm">Group by:</span>
        <Select value={granularity} onValueChange={(value) => setGranularity(value as Granularity)}>
          <SelectTrigger className="w-[120px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="days">Days</SelectItem>
            <SelectItem value="months">Months</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Summary Cards - Static Costs */}
      <div className="space-y-2">
        <h3 className="text-muted-foreground text-lg font-semibold">Static Costs (Recurring)</h3>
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
              <p className="text-muted-foreground mt-1 text-xs">Recurring expenses</p>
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
              <p className="text-muted-foreground mt-1 text-xs">Recurring income</p>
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
                    formatter={(value, name) => [
                      formatCurrency(Number(value ?? 0)),
                      String(name ?? ""),
                    ]}
                    labelFormatter={(label) => formatDateLabel(String(label ?? ""), granularity)}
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
        <h3 className="text-muted-foreground text-lg font-semibold">Dynamic Costs (One-time)</h3>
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
              <p className="text-muted-foreground mt-1 text-xs">One-time expenses</p>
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
              <p className="text-muted-foreground mt-1 text-xs">One-time income</p>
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
                    formatter={(value, name) => [
                      formatCurrency(Number(value ?? 0)),
                      String(name ?? ""),
                    ]}
                    labelFormatter={(label) => formatDateLabel(String(label ?? ""), granularity)}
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

      {/* Spending by Category */}
      <div className="pt-4">
        <CategoryBarChart startDate={startDate} endDate={endDate} accountId={effectiveAccountId} />
      </div>
    </div>
  );
}
