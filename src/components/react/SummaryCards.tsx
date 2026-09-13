import { ArrowLeftRight, DollarSign, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api-client";
import { onAppEvent } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import type { Summary } from "@/shared/types";

/** The cards describe whatever range the dashboard filter is on. */
const periodLabel = "Selected period";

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

    return onAppEvent(["transactions-changed"], handleRefresh);
  }, [fetchSummary]);

  const isPositiveRemaining = (summary?.balance ?? 0) >= 0;

  return (
    <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
          <DollarSign className="text-muted-foreground h-4 w-4" />
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
              <span className="text-muted-foreground text-sm">Loading...</span>
            </div>
          ) : error ? (
            <div className="text-destructive text-sm">{error}</div>
          ) : (
            <>
              <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                {formatCurrency(summary?.totalExpenses ?? 0)}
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
          {isLoading ? (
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
          {isLoading ? (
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
          {isLoading ? (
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
                {formatCurrency(summary?.balance ?? 0)}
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
