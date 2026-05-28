"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Loader2, TrendingUp, TrendingDown, Minus, AlertCircle, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

interface DailyPoint {
  date: string;
  categorized: number;
  corrected: number;
  correct: number;
  accuracy: number | null;
  avgConfidence: number | null;
}

interface AIStatsResponse {
  tracker_id: number;
  period_days: number;
  overall: {
    total_categorized: number;
    total_corrected: number;
    total_correct: number;
    accuracy: number | null;
    avg_confidence: number | null;
  };
  daily: DailyPoint[];
}

interface AccuracyTrendChartProps {
  trackerId: number;
}

function formatChartDate(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  if (days <= 7) return d.toLocaleDateString("en-US", { weekday: "short" });
  if (days <= 30) return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const PERIOD_OPTIONS = [
  { label: "7d", value: 7 },
  { label: "30d", value: 30 },
  { label: "90d", value: 90 },
] as const;

function AccuracyBadge({ accuracy }: { accuracy: number | null }) {
  if (accuracy === null) return null;

  return (
    <Badge
      className={cn(
        "text-xs font-medium",
        accuracy >= 80
          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
          : accuracy >= 60
            ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
            : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
      )}
    >
      {accuracy.toFixed(1)}%
    </Badge>
  );
}

export default function AccuracyTrendChart({ trackerId }: AccuracyTrendChartProps) {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AIStatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`/api/tracker-settings/${trackerId}/ai-stats?days=${days}`);

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Failed to fetch AI stats");
      }

      const json = await response.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stats");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [trackerId, days]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const chartData = (data?.daily ?? [])
    .filter((d) => d.categorized > 0)
    .map((d) => ({
      date: formatChartDate(d.date, days),
      accuracy: d.accuracy ?? undefined,
      categorized: d.categorized,
    }));

  const hasData = data !== null && data.overall.total_categorized > 0;
  const hasAccuracyData = data !== null && data.overall.total_corrected > 0;
  const chartHasLines = chartData.some((d) => d.accuracy !== undefined);

  const TrendIcon = !hasAccuracyData
    ? Minus
    : (data?.overall.accuracy ?? 0) >= 80
      ? TrendingUp
      : (data?.overall.accuracy ?? 0) >= 60
        ? Minus
        : TrendingDown;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-lg">
              <BarChart3 className="h-5 w-5" />
              AI Accuracy
            </CardTitle>
            <CardDescription>
              How often the AI categorization matches user corrections.
            </CardDescription>
          </div>
          <div className="flex gap-1">
            {PERIOD_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                variant={days === opt.value ? "default" : "outline"}
                size="sm"
                onClick={() => setDays(opt.value)}
                disabled={loading}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && !loading && (
          <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {!loading && !error && !hasData && (
          <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
            <BarChart3 className="h-10 w-10 opacity-30" />
            <p className="text-sm">No AI categorization data yet.</p>
            <p className="text-xs">
              Data will appear after transactions are categorized with AI.
            </p>
          </div>
        )}

        {!loading && !error && hasData && (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Categorized</p>
                <p className="text-xl font-semibold">{data!.overall.total_categorized}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Reviewed</p>
                <p className="text-xl font-semibold">{data!.overall.total_corrected}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">AI Correct</p>
                <p className="text-xl font-semibold text-green-600 dark:text-green-400">
                  {data!.overall.total_correct}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs text-muted-foreground">Accuracy</p>
                  <TrendIcon className="h-3 w-3 text-muted-foreground" />
                </div>
                <p
                  className={cn(
                    "text-xl font-semibold",
                    (data!.overall.accuracy ?? 0) >= 80
                      ? "text-green-600 dark:text-green-400"
                      : (data!.overall.accuracy ?? 0) >= 60
                        ? "text-yellow-600 dark:text-yellow-400"
                        : "text-destructive"
                  )}
                >
                  {data!.overall.accuracy !== null ? `${data!.overall.accuracy}%` : "—"}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {data!.overall.avg_confidence !== null && (
                  <Badge variant="outline" className="text-xs">
                    Avg confidence: {(data!.overall.avg_confidence * 100).toFixed(0)}%
                  </Badge>
                )}
                {hasAccuracyData && (
                  <AccuracyBadge accuracy={data!.overall.accuracy} />
                )}
              </div>

              <div className="h-[250px]">
                {chartHasLines ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis
                        dataKey="date"
                        stroke="currentColor"
                        className="text-muted-foreground text-xs"
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v: number) => `${v}%`}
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
                        formatter={(value, name) => {
                          const n = Number(value);
                          if (name === "accuracy" && !isNaN(n)) return [`${n.toFixed(1)}%`, "Accuracy"];
                          return [value, name];
                        }}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="accuracy"
                        name="Accuracy"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        dot={{ r: 3, fill: "#3b82f6" }}
                        activeDot={{ r: 5, fill: "#3b82f6" }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No corrections yet — accuracy data will appear after users review categories.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
