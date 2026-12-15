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
import { api, errorMessage } from "@/lib/api-client";
import { onAppEvent } from "@/lib/events";
import { formatCurrency, formatDate, formatDateLabel, toDateString } from "@/lib/format";
import type { CostCategory, Statistics } from "@/shared/types";

import CategoryBarChart from "./CategoryBarChart";

interface StatisticsContentProps {
  startDate?: string;
  endDate?: string;
  accountId?: string | null;
}

type Granularity = "days" | "months";

interface ChartDataPoint {
  date: string;
  expenses: number;
  income: number;
}

/** How many months back the statistics endpoints look when no range is picked. */
const DEFAULT_WINDOW_MONTHS = 12;

/**
 * The window the statistics endpoints fall back to, computed here so the page
 * can name it and send it explicitly.
 *
 * The tracker's summary cards are all-time while statistics are clamped to a
 * year, which read as the same filter producing two very different totals. The
 * range is now always spelled out on screen and always sent on the wire, so the
 * server's fallback can never silently pick a different period than the one
 * shown. Mirrors `defaultWindow()` in `@/server/services/recurring`.
 */
function defaultWindow(today = new Date()): { start: string; end: string } {
  const start = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - DEFAULT_WINDOW_MONTHS, 1),
  );
  // Day 0 of the next month is the last day of this one.
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export default function StatisticsContent({
  startDate: initialStartDate,
  endDate: initialEndDate,
  accountId: initialAccountId,
}: StatisticsContentProps) {
  const [data, setData] = useState<Statistics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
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

  // The date range and account pickers live in the layout header, in a separate
  // island, so they announce their changes rather than passing props down.
  useEffect(
    () =>
      onAppEvent(["filters-changed"], (detail) => {
        const filters = detail as { accountId?: string | null; dateRange?: DateRange };
        if (filters.accountId !== undefined) setCurrentAccountId(filters.accountId);
        if ("dateRange" in filters) setDateRange(filters.dateRange);
      }),
    [],
  );

  // Derived values for API calls
  const pickedStart = dateRange?.from ? toDateString(dateRange.from) : initialStartDate;
  const pickedEnd = dateRange?.to ? toDateString(dateRange.to) : initialEndDate;
  const isDefaultPeriod = !pickedStart || !pickedEnd;
  const fallback = defaultWindow();
  const startDate = pickedStart || fallback.start;
  const endDate = pickedEnd || fallback.end;
  const effectiveAccountId = currentAccountId ?? initialAccountId;

  const fetchStatistics = useCallback(async () => {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      params.set("granularity", granularity);
      params.set("startDate", startDate);
      params.set("endDate", endDate);
      if (effectiveAccountId !== null && effectiveAccountId !== undefined) {
        params.set("accountId", String(effectiveAccountId));
      }

      setData(await api.get<Statistics>(`/api/statistics?${params.toString()}`));
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Failed to load statistics"));
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, effectiveAccountId, granularity]);

  useEffect(() => {
    fetchStatistics();
    // A transaction or series edit changes these numbers, so the page refetches
    // on those too; it used to react to the filter header alone and go stale.
    return onAppEvent(["transactions-changed", "recurring-changed"], fetchStatistics);
  }, [fetchStatistics]);

  const periodLabel = `${formatDate(startDate)} – ${formatDate(endDate)}`;

  // Helper to merge data for a specific category
  const mergeChartData = (categoryData: CostCategory): ChartDataPoint[] => {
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

  if (isLoading) {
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

  // Naming the window is the point: without it the "last 12 months" default
  // reads as all time and quietly contradicts the tracker's all-time totals.
  const periodNote = (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {isDefaultPeriod ? `Last 12 months: ${periodLabel}` : periodLabel}
      {isDefaultPeriod && (
        <span className="ml-1">— pick a date range in the header to change it.</span>
      )}
    </p>
  );

  if (!hasAnyData) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-12">
        <div className="text-center text-muted-foreground">
          <p>No data available for the selected period.</p>
          {periodNote}
          <p className="mt-1 text-sm">Try adjusting your date range or account filter.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Effective period + granularity selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {periodNote}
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
              <p className="mt-1 text-xs text-muted-foreground">Recurring expenses</p>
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
              <p className="mt-1 text-xs text-muted-foreground">Recurring income</p>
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
              {/* An explicit pixel height: with height="100%" recharts measures
                  -1 on the first render and warns before the observer fires. */}
              <ResponsiveContainer width="100%" height={300} minWidth={0}>
                <LineChart data={staticChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value) => formatDateLabel(value, granularity)}
                    stroke="currentColor"
                    className="text-xs text-muted-foreground"
                  />
                  <YAxis
                    tickFormatter={(value) =>
                      formatCurrency(Number(value ?? 0), { decimals: false })
                    }
                    stroke="currentColor"
                    className="text-xs text-muted-foreground"
                  />
                  <Tooltip
                    contentStyle={{
                      // Tailwind v4 tokens are complete oklch colours, so they
                      // go in bare: hsl(var(--card)) is invalid and renders black.
                      backgroundColor: "var(--card)",
                      border: "1px solid var(--border)",
                      borderRadius: "6px",
                    }}
                    labelStyle={{ color: "var(--foreground)" }}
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
              <p className="mt-1 text-xs text-muted-foreground">One-time expenses</p>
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
              <p className="mt-1 text-xs text-muted-foreground">One-time income</p>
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
              {/* An explicit pixel height: with height="100%" recharts measures
                  -1 on the first render and warns before the observer fires. */}
              <ResponsiveContainer width="100%" height={300} minWidth={0}>
                <LineChart data={dynamicChartData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(value) => formatDateLabel(value, granularity)}
                    stroke="currentColor"
                    className="text-xs text-muted-foreground"
                  />
                  <YAxis
                    tickFormatter={(value) =>
                      formatCurrency(Number(value ?? 0), { decimals: false })
                    }
                    stroke="currentColor"
                    className="text-xs text-muted-foreground"
                  />
                  <Tooltip
                    contentStyle={{
                      // Tailwind v4 tokens are complete oklch colours, so they
                      // go in bare: hsl(var(--card)) is invalid and renders black.
                      backgroundColor: "var(--card)",
                      border: "1px solid var(--border)",
                      borderRadius: "6px",
                    }}
                    labelStyle={{ color: "var(--foreground)" }}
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
