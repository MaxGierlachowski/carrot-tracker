import { ArrowLeftRight, Euro, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api-client";
import { onAppEvent } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import type { Summary } from "@/shared/types";

interface SummaryCardsProps {
  startDate?: string;
  endDate?: string;
  accountId?: string | null;
}

export default function SummaryCards({ startDate, endDate, accountId }: SummaryCardsProps) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      setSummary(
        await api.get<Summary>("/api/summary", {
          startDate,
          endDate,
          accountId: accountId ?? undefined,
        }),
      );
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Failed to load summary"));
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate, accountId]);

  useEffect(() => {
    fetchSummary();

    const handleRefresh = () => fetchSummary();

    // A recurring series materializes rows into these totals, so editing or
    // deleting one changes them just as much as editing a transaction does.
    return onAppEvent(["transactions-changed", "recurring-changed"], handleRefresh);
  }, [fetchSummary]);

  const isPositiveRemaining = (summary?.balance ?? 0) >= 0;

  // `/api/summary` with no range means every transaction ever, which is a very
  // different period from the statistics page's default -- so say which it is.
  const periodLabel = startDate && endDate ? "Selected period" : "All time";

  return (
    <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
          {/* The app is single-currency EUR; a dollar glyph contradicted every
              amount under it. */}
          <Euro className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-sm text-destructive">{error}</div>
          ) : (
            <>
              <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                {formatCurrency(summary?.totalExpenses ?? 0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{periodLabel}</p>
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
          {isLoading ? (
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
              <p className="mt-1 text-xs text-muted-foreground">{periodLabel}</p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Transferred</CardTitle>
          <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-sm text-destructive">{error}</div>
          ) : (
            <>
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {formatCurrency(summary?.transferAmount ?? 0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{periodLabel}</p>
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
          {isLoading ? (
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
                {formatCurrency(summary?.balance ?? 0)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {isPositiveRemaining ? "Available" : "Over budget"}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
