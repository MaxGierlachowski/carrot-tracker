import { AlertCircle, Check, Database, Image, Loader2, Play, RefreshCw, Store } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface BackfillStatus {
  total: number;
  remaining: number;
  done: number;
}

interface BackfillResult {
  processed: number;
  updated: number;
  failed: number;
  newMerchants: number;
  logosFetched: number;
  remaining: number;
  isComplete: boolean;
  errors: string[];
}

interface MerchantBackfillPanelProps {
  className?: string;
}

export default function MerchantBackfillPanel({ className }: MerchantBackfillPanelProps) {
  const [status, setStatus] = useState<BackfillStatus | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [batchResult, setBatchResult] = useState<BackfillResult | null>(null);
  const [totalStats, setTotalStats] = useState({
    totalProcessed: 0,
    totalUpdated: 0,
    totalFailed: 0,
    totalNewMerchants: 0,
    totalLogosFetched: 0,
  });

  const fetchStatus = useCallback(async () => {
    try {
      setIsLoadingStatus(true);
      const data = await api.get<BackfillStatus>("/api/admin/backfill-merchants");
      setStatus(data);
    } catch (err) {
      console.error("Error fetching backfill status:", err);
    } finally {
      setIsLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const runBackfillBatch = async () => {
    try {
      setIsRunning(true);

      const result = await api.post<BackfillResult>("/api/admin/backfill-merchants");

      setBatchResult(result);
      setTotalStats((prev) => ({
        totalProcessed: prev.totalProcessed + result.processed,
        totalUpdated: prev.totalUpdated + result.updated,
        totalFailed: prev.totalFailed + result.failed,
        totalNewMerchants: prev.totalNewMerchants + result.newMerchants,
        totalLogosFetched: prev.totalLogosFetched + result.logosFetched,
      }));

      // Refresh status to get updated counts
      await fetchStatus();

      // If not complete and no failures, continue automatically
      if (!result.isComplete && result.processed > 0) {
        // Small delay before next batch
        setTimeout(() => {
          if (!result.isComplete) {
            runBackfillBatch();
          }
        }, 500);
      }
    } catch (err) {
      console.error("Error running backfill:", err);
    } finally {
      setIsRunning(false);
    }
  };

  const handleStartBackfill = () => {
    setTotalStats({
      totalProcessed: 0,
      totalUpdated: 0,
      totalFailed: 0,
      totalNewMerchants: 0,
      totalLogosFetched: 0,
    });
    setBatchResult(null);
    runBackfillBatch();
  };

  const totalTransactionsNeedingMerchants = status?.remaining ?? 0;

  const progressPercentage =
    !status || status.total === 0 ? 100 : Math.round((status.done / status.total) * 100);

  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Store className="h-5 w-5" />
          Merchant Backfill
        </CardTitle>
        <CardDescription>
          Process existing transactions to add merchant data and logos.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Expenses and incomes are one collection, so this is a single count. */}
        <div className="bg-muted rounded-lg p-3">
          <div className="text-muted-foreground mb-1 flex items-center gap-2 text-sm">
            <Database className="h-4 w-4" />
            <span>Transactions</span>
          </div>
          <div className="text-2xl font-semibold">
            {isLoadingStatus ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <span className={cn(status?.remaining ? "text-amber-600" : "text-green-600")}>
                {status?.remaining ?? 0}
              </span>
            )}
            <span className="text-muted-foreground text-sm font-normal">
              /{status?.total ?? 0} still need a merchant
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        {totalStats.totalProcessed > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Progress</span>
              <span className="font-medium">{progressPercentage}%</span>
            </div>
            <Progress value={progressPercentage} className="h-2" />
          </div>
        )}

        {/* Action Button */}
        {totalTransactionsNeedingMerchants > 0 && !isRunning && (
          <Button onClick={handleStartBackfill} disabled={isRunning} className="w-full">
            {totalStats.totalProcessed > 0 ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Continue Backfill
              </>
            ) : (
              <>
                <Play className="mr-2 h-4 w-4" />
                Start Backfill
              </>
            )}
          </Button>
        )}

        {isRunning && (
          <div className="flex items-center justify-center py-4">
            <div className="text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Processing batch...</span>
            </div>
          </div>
        )}

        {/* Completion State */}
        {status?.remaining === 0 && (
          <div className="flex items-start gap-3 rounded-lg bg-green-50 p-4 dark:bg-green-950">
            <Check className="mt-0.5 h-5 w-5 text-green-600" />
            <div>
              <p className="font-medium text-green-900 dark:text-green-100">
                All transactions have merchant data
              </p>
              <p className="mt-1 text-sm text-green-700 dark:text-green-300">
                Your transaction history is fully enhanced with merchant information.
              </p>
            </div>
          </div>
        )}

        {/* Current Batch Results */}
        {batchResult && !isRunning && (
          <div className="bg-muted space-y-3 rounded-lg p-4">
            <p className="text-sm font-medium">Last Batch Results</p>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Processed:</span>
                <span className="font-medium">{batchResult.processed}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Updated:</span>
                <span className="font-medium text-green-600">{batchResult.updated}</span>
              </div>
              <div className="flex items-center gap-2">
                <Store className="text-muted-foreground h-3.5 w-3.5" />
                <span className="text-muted-foreground">New Merchants:</span>
                <span className="font-medium">{batchResult.newMerchants}</span>
              </div>
              <div className="flex items-center gap-2">
                <Image className="text-muted-foreground h-3.5 w-3.5" />
                <span className="text-muted-foreground">Logos Fetched:</span>
                <span className="font-medium">{batchResult.logosFetched}</span>
              </div>
            </div>
            {batchResult.failed > 0 && (
              <div className="flex items-center gap-2 text-sm text-amber-600">
                <AlertCircle className="h-4 w-4" />
                <span>{batchResult.failed} failed</span>
              </div>
            )}
            {batchResult.isComplete && (
              <Badge variant="default" className="mt-2">
                <Check className="mr-1 h-3 w-3" />
                Complete
              </Badge>
            )}
          </div>
        )}

        {/* Total Stats */}
        {totalStats.totalProcessed > 0 && (
          <div className="rounded-lg border p-4">
            <p className="mb-3 text-sm font-medium">Total Progress</p>
            <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
              <div>
                <p className="text-muted-foreground text-xs">Processed</p>
                <p className="text-xl font-semibold">{totalStats.totalProcessed}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Updated</p>
                <p className="text-xl font-semibold text-green-600">{totalStats.totalUpdated}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Failed</p>
                <p className="text-xl font-semibold text-red-600">{totalStats.totalFailed}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">New Merchants</p>
                <p className="text-xl font-semibold">{totalStats.totalNewMerchants}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Logos</p>
                <p className="text-xl font-semibold">{totalStats.totalLogosFetched}</p>
              </div>
            </div>
          </div>
        )}

        {batchResult && batchResult.errors.length > 0 && (
          <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950">
            <p className="mb-2 text-sm font-medium text-amber-900 dark:text-amber-100">Errors</p>
            <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-amber-800 dark:text-amber-200">
              {batchResult.errors.map((error, i) => (
                <li key={i} className="font-mono">
                  {error}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
