import { formatSignedCurrency } from "@/lib/format";

interface ChartTooltipProps {
  series: ReadonlyArray<{ key: string; label: string; color: string }>;
  /** Filled in by Recharts. */
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{ dataKey?: unknown; value?: unknown }>;
}

/** The hover card of the expense chart, in the card's own tokens. */
export function ChartTooltip({ series, active, label, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const values = new Map(payload.map((p) => [String(p.dataKey), Number(p.value ?? 0)]));
  const total = [...values.values()].reduce((sum, v) => sum + v, 0);
  return (
    <div className="min-w-40 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-semibold">{label}</p>
      {series.map((s) => (
        <p key={s.key} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-[2px]" style={{ backgroundColor: s.color }} />
            {s.label}
          </span>
          <span className="font-medium tabular-nums">
            {formatSignedCurrency(values.get(s.key) ?? 0, "expense")}
          </span>
        </p>
      ))}
      <p className="mt-1 flex justify-between gap-4 border-t pt-1 font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{formatSignedCurrency(total, "expense")}</span>
      </p>
    </div>
  );
}
