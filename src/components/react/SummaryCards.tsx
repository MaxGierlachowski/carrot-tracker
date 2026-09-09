import { ArrowLeftRight, DollarSign, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SummaryData {
  totalSpent: number;
  totalIncome: number;
  remaining: number;
  label: string;
  transferAmount?: number;
}

interface SummaryCardsProps {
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

export default function SummaryCards({ startDate, endDate, accountId }: SummaryCardsProps) {
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (accountId) params.set("accountId", String(accountId));
      const qs = params.toString();
      const response = await fetch(`/api/summary${qs ? `?${qs}` : ""}`);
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
  }, [startDate, endDate, accountId]);

  useEffect(() => {
    fetchSummary();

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

  const periodLabel = summary?.label ?? "Selected period";
  const isPositiveRemaining = (summary?.remaining ?? 0) >= 0;

  return (
    <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
          <DollarSign className="text-muted-foreground h-4 w-4" />
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
              <span className="text-muted-foreground text-sm">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-destructive text-sm">{error}</div>
          ) : (
            <>
              <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                {formatCurrency(summary?.totalSpent ?? 0)}
              </div>
              <p className="text-muted-foreground mt-1 text-xs">{periodLabel}</p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Income</CardTitle>
          <TrendingUp className="text-muted-foreground h-4 w-4" />
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
              <span className="text-muted-foreground text-sm">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-destructive text-sm">{error}</div>
          ) : (
            <>
              <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                {formatCurrency(summary?.totalIncome ?? 0)}
              </div>
              <p className="text-muted-foreground mt-1 text-xs">{periodLabel}</p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Transferred</CardTitle>
          <ArrowLeftRight className="text-muted-foreground h-4 w-4" />
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
              <span className="text-muted-foreground text-sm">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-destructive text-sm">{error}</div>
          ) : (
            <>
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {formatCurrency(summary?.transferAmount ?? 0)}
              </div>
              <p className="text-muted-foreground mt-1 text-xs">{periodLabel}</p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Remaining</CardTitle>
          {isPositiveRemaining ? (
            <TrendingUp className="text-muted-foreground h-4 w-4" />
          ) : (
            <TrendingDown className="text-muted-foreground h-4 w-4" />
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
              <span className="text-muted-foreground text-sm">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-destructive text-sm">{error}</div>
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
              <p className="text-muted-foreground mt-1 text-xs">
                {isPositiveRemaining ? "Available" : "Over budget"}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
