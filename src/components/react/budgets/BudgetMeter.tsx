import { cn } from "@/lib/utils";
import type { BudgetStatus } from "@/shared/types";

interface BudgetMeterProps {
  status: Pick<BudgetStatus, "share" | "pace" | "tone" | "isActive">;
  /** Left label, e.g. "412 € of 500 €". */
  spentLabel: string;
  /** Right label, e.g. "88 € left". */
  leftLabel: string;
  size?: "default" | "lg";
  /** Draws the pace line while the period runs. */
  showPace?: boolean;
  className?: string;
}

const barTone = { ok: "bg-brand", warn: "bg-warning", over: "bg-expense" } as const;
const labelTone = {
  ok: "text-muted-foreground",
  warn: "font-medium text-warning",
  over: "font-semibold text-expense",
} as const;

/**
 * How much of a budget is used. The thin line marks where spending would be
 * today if the budget were spread evenly over its period.
 */
export function BudgetMeter({
  status,
  spentLabel,
  leftLabel,
  size = "default",
  showPace = true,
  className,
}: BudgetMeterProps) {
  const percent = Math.round(Math.min(status.share, 1) * 100);
  return (
    <div className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <div className="flex justify-between gap-2 tabular-nums">
        <span className="font-semibold">{spentLabel}</span>
        <span className={labelTone[status.tone]}>{leftLabel}</span>
      </div>
      <div
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className={cn("relative rounded-full bg-muted", size === "lg" ? "h-3.5" : "h-2.5")}
      >
        <div
          className={cn("h-full rounded-full", barTone[status.tone])}
          style={{ width: `${percent}%` }}
        />
        {showPace && status.isActive && (
          <div
            aria-hidden="true"
            className="absolute -top-[3px] -bottom-[3px] w-0.5 rounded-sm bg-foreground/55"
            style={{ left: `${Math.round(status.pace * 100)}%` }}
          />
        )}
      </div>
    </div>
  );
}
