import { AlertCircle, BarChart3, Loader2, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api-client";
import { LOCALE } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One day of AI categorizations, as `ai-stats` reports it. */
interface DailyPoint {
  date: string;
  total: number;
  correct: number;
  accuracy: number;
  averageConfidence: number;
}

interface AIStatsResponse {
  series: DailyPoint[];
  summary: {
    total: number;
    correct: number;
    accuracy: number;
    averageConfidence: number;
  };
}

interface AccuracyTrendChartProps {
  trackerId: string;
}

function formatChartDate(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  if (days <= 7) return d.toLocaleDateString(LOCALE, { weekday: "short" });
  if (days <= 30) return d.toLocaleDateString(LOCALE, { month: "short", day: "numeric" });
  return d.toLocaleDateString(LOCALE, { month: "short", day: "numeric" });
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
            : "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
      )}
    >
      {accuracy.toFixed(1)}%
    </Badge>
  );
}

export default function AccuracyTrendChart({ trackerId }: AccuracyTrendChartProps) {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AIStatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      setData(
        await api.get<AIStatsResponse>(`/api/tracker-settings/${trackerId}/ai-stats`, { days }),
      );
    } catch (err) {
      setError(errorMessage(err, "Failed to load stats"));
      setData(null);
    } finally {
      setIsLoading(false);
    }
  }, [trackerId, days]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const chartData = (data?.series ?? [])
    .filter((d) => d.total > 0)
    .map((d) => ({
      date: formatChartDate(d.date, days),
      accuracy: d.accuracy,
      categorized: d.total,
    }));

  const hasData = data !== null && data.summary.total > 0;
  // Anything the user did not correct counts as an accepted suggestion, so a
  // corrected one is the difference.
  const hasAccuracyData = data !== null && data.summary.total - data.summary.correct > 0;
  const chartHasLines = chartData.some((d) => d.accuracy !== undefined);

  const TrendIcon = !hasAccuracyData
    ? Minus
    : (data?.summary.accuracy ?? 0) >= 80
      ? TrendingUp
      : (data?.summary.accuracy ?? 0) >= 60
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
                disabled={isLoading}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && !isLoading && (
          <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {!isLoading && !error && !hasData && (
          <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
            <BarChart3 className="h-10 w-10 opacity-30" />
            <p className="text-sm">No AI categorization data yet.</p>
            <p className="text-xs">Data will appear after transactions are categorized with AI.</p>
          </div>
        )}

        {!isLoading && !error && hasData && (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Categorized</p>
                <p className="text-xl font-semibold">{data!.summary.total}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Corrected</p>
                <p className="text-xl font-semibold">
                  {data!.summary.total - data!.summary.correct}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">AI Correct</p>
                <p className="text-xl font-semibold text-green-600 dark:text-green-400">
                  {data!.summary.correct}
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
                    data!.summary.accuracy >= 80
                      ? "text-green-600 dark:text-green-400"
                      : data!.summary.accuracy >= 60
                        ? "text-yellow-600 dark:text-yellow-400"
                        : "text-destructive",
                  )}
                >
                  {`${data!.summary.accuracy}%`}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  Avg confidence: {(data!.summary.averageConfidence * 100).toFixed(0)}%
                </Badge>
                {hasAccuracyData && <AccuracyBadge accuracy={data!.summary.accuracy} />}
              </div>

              <div className="h-[250px]">
                {chartHasLines ? (
                  // An explicit pixel height: with height="100%" recharts
                  // measures -1 on the first render and warns in the console.
                  <ResponsiveContainer width="100%" height={250} minWidth={0}>
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis
                        dataKey="date"
                        stroke="currentColor"
                        className="text-xs text-muted-foreground"
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v: number) => `${v}%`}
                        stroke="currentColor"
                        className="text-xs text-muted-foreground"
                      />
                      <Tooltip
                        contentStyle={{
                          // Tailwind v4 tokens are complete oklch colours, so
                          // they go in bare: hsl(var(--card)) renders black.
                          backgroundColor: "var(--card)",
                          border: "1px solid var(--border)",
                          borderRadius: "6px",
                        }}
                        labelStyle={{ color: "var(--foreground)" }}
                        formatter={(value, name) => {
                          const n = Number(value);
                          if (name === "accuracy" && !isNaN(n))
                            return [`${n.toFixed(1)}%`, "Accuracy"];
                          return [value, name];
                        }}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="accuracy"
                        name="Accuracy"
                        stroke="var(--ai)"
                        strokeWidth={2}
                        dot={{ r: 3, fill: "var(--ai)" }}
                        activeDot={{ r: 5, fill: "var(--ai)" }}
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
