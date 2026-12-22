import { Sparkles } from "lucide-react";
import { useMemo } from "react";
import { Line, LineChart, ResponsiveContainer, YAxis } from "recharts";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/hooks/useApi";
import { useCurrentTracker } from "@/hooks/useTrackers";
import { formatPattern, formatPercent, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { tRich } from "@/lib/i18n/rich";
import type { AiAccuracyStats } from "@/shared/types";

interface MonthPoint {
  month: string;
  accuracy: number;
}

/** The daily series in calendar months: correct over total, as a percentage. */
function byMonth(stats: AiAccuracyStats): MonthPoint[] {
  const months = new Map<string, { correct: number; total: number }>();
  for (const p of stats.series) {
    const key = p.date.slice(0, 7);
    const m = months.get(key) ?? { correct: 0, total: 0 };
    m.correct += p.correct;
    m.total += p.total;
    months.set(key, m);
  }
  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([, m]) => m.total > 0)
    .map(([key, m]) => ({ month: key, accuracy: Math.round((m.correct / m.total) * 100) }));
}

const monthName = (key: string) => formatPattern(parseDateString(`${key}-01`), "MMMM");

/** How often the tracker kept the AI's category over the last six months. */
export function AiAccuracyCard() {
  const { tracker } = useCurrentTracker();
  const { data, isLoading, error } = useApi<AiAccuracyStats>(
    tracker ? `/api/tracker-settings/${tracker.id}/ai-stats` : null,
    { params: { days: 183 }, refreshOn: ["transactions-changed", "tracker-changed"] },
  );
  const points = useMemo(() => (data ? byMonth(data) : []), [data]);
  const first = points[0];
  const last = points.at(-1);
  const change = first && last && points.length > 1 ? last.accuracy - first.accuracy : null;

  return (
    <SectionCard title={t("AI accuracy")} description={t("How often you kept the AI's category")}>
      {isLoading || (!tracker && !error) ? (
        <LoadingSkeleton variant="text" count={3} label={t("Loading AI accuracy")} />
      ) : error || !data || data.summary.total === 0 ? (
        <EmptyState
          icon={Sparkles}
          iconKind="ai"
          title={t("No AI categories yet")}
          description={
            <>
              {tRich("Turn on AI categorization in {settings} to see how well it does.", {
                settings: (
                  <a
                    href="/dashboard/settings/ai"
                    className="font-medium text-foreground underline"
                  >
                    {t("Settings")}
                  </a>
                ),
              })}
            </>
          }
          className="py-4"
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <p className="text-2xl font-semibold tabular-nums">
              {formatPercent(data.summary.accuracy / 100)}
            </p>
            {change !== null && first && (
              <Badge variant={change >= 0 ? "income" : "warning"}>
                {t("{change} pts since {month}", {
                  change: `${change >= 0 ? "+" : "−"}${Math.abs(change)}`,
                  month: monthName(first.month),
                })}
              </Badge>
            )}
          </div>
          <div
            role="img"
            aria-label={t("AI accuracy by month: {months}", {
              months: points
                .map((p) => `${monthName(p.month)} ${formatPercent(p.accuracy / 100)}`)
                .join(", "),
            })}
          >
            <ResponsiveContainer width="100%" height={90} minWidth={0}>
              <LineChart
                data={points}
                margin={{ top: 6, right: 6, bottom: 6, left: 6 }}
                accessibilityLayer={false}
              >
                <YAxis hide domain={["dataMin - 5", "dataMax + 5"]} />
                <Line
                  type="linear"
                  dataKey="accuracy"
                  stroke="var(--ai)"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                  dot={(props: { cx?: number; cy?: number; index?: number }) =>
                    props.index === points.length - 1 ? (
                      <circle key="end" cx={props.cx} cy={props.cy} r={4} fill="var(--ai)" />
                    ) : (
                      <g key={props.index} />
                    )
                  }
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
