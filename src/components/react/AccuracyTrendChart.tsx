import { LineChart as LineChartIcon } from "lucide-react";
import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi } from "@/hooks/useApi";
import { formatDateLabel, formatPercent } from "@/lib/format";
import type { AiAccuracyStats } from "@/shared/types";

interface AccuracyTrendChartProps {
  trackerId: string;
}

const periods = [7, 30, 90] as const;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** How often the AI's category was kept, per day, with the period's totals. */
export default function AccuracyTrendChart({ trackerId }: AccuracyTrendChartProps) {
  const [days, setDays] = useState<number>(30);
  const { data, error, isLoading, refetch } = useApi<AiAccuracyStats>(
    `/api/tracker-settings/${trackerId}/ai-stats`,
    { params: { days } },
  );

  const points = (data?.series ?? [])
    .filter((d) => d.total > 0)
    .map((d) => ({ label: formatDateLabel(d.date.slice(0, 10), "days"), accuracy: d.accuracy }));
  const s = data?.summary;

  return (
    <SectionCard
      title="Accuracy trend"
      description="Share of AI categories you kept, per day."
      action={
        <ToggleGroup
          type="single"
          value={String(days)}
          onValueChange={(v) => v && setDays(Number(v))}
          aria-label="Period"
          className="inline-flex gap-0.5 rounded-lg bg-muted p-[3px] text-sm font-medium"
        >
          {periods.map((p) => (
            <ToggleGroupItem key={p} value={String(p)} aria-label={`Last ${p} days`}>
              {p}d
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      {isLoading ? (
        <LoadingSkeleton variant="text" count={4} label="Loading accuracy" />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : !s || s.total === 0 ? (
        <EmptyState
          icon={LineChartIcon}
          iconKind="ai"
          title="No AI categorizations yet"
          description="The trend appears once the model has categorized bookings."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Categorized" value={String(s.total)} />
            <Stat label="Changed by you" value={String(s.corrected)} />
            <Stat label="Kept" value={`${Math.round(s.accuracy)}%`} />
            <Stat label="Avg. confidence" value={formatPercent(s.averageConfidence)} />
          </dl>
          <figure
            aria-label={`Kept ${Math.round(s.accuracy)}% over the last ${days} days`}
            className="h-[220px]"
          >
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    color: "var(--popover-foreground)",
                  }}
                  formatter={(value) => [`${Number(value).toFixed(1)}%`, "Kept"]}
                />
                <Line
                  type="monotone"
                  dataKey="accuracy"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "var(--chart-1)" }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </figure>
        </div>
      )}
    </SectionCard>
  );
}
