import { ArrowLeftRight } from "lucide-react";

import { type AmountKind, formatSignedCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export type AmountSize = "list" | "kpi" | "hero";

interface AmountProps {
  /** Expenses and incomes may be passed as stored (positive); the kind decides the sign. */
  value: number;
  kind: AmountKind;
  size?: AmountSize;
  /** Colour an expense red. Lists keep expenses in ink. */
  tint?: boolean;
  /** Drop the cents, e.g. on chart labels. */
  decimals?: boolean;
  className?: string;
}

const sizeClasses: Record<AmountSize, string> = {
  list: "text-sm font-semibold",
  kpi: "text-xl font-semibold tracking-[-0.02em] sm:text-2xl",
  hero: "text-3xl font-bold tracking-[-0.03em]",
};

const kindClasses: Record<AmountKind, string> = {
  expense: "",
  income: "text-income",
  transfer: "text-transfer",
  neutral: "",
};

/**
 * A money amount: always signed (true minus U+2212), tabular figures, coloured
 * by kind. A transfer carries an arrow instead of a sign.
 */
export function Amount({
  value,
  kind,
  size = "list",
  tint = false,
  decimals,
  className,
}: AmountProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 leading-[1.2] whitespace-nowrap tabular-nums",
        sizeClasses[size],
        // A zero carries no sign, so it carries no colour either: a green
        // "0,00 €" reads as money coming in.
        value !== 0 && kindClasses[kind],
        tint && kind === "expense" && value !== 0 && "text-expense",
        className,
      )}
    >
      {kind === "transfer" && (
        <ArrowLeftRight
          aria-label="Transfer"
          className="size-[0.9em] shrink-0"
          strokeWidth={2.25}
        />
      )}
      {formatSignedCurrency(value, kind, { decimals })}
    </span>
  );
}
