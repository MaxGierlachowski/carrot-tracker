/**
 * "Where the money went": the largest categories of a period as bars, the
 * rest folded into one. Shared by the web Overview and the native app.
 */
import { t } from "@/lib/i18n";
import type { DescribeCategory } from "@/lib/rowDisplay";
import type { CategoryTotal } from "@/shared/types";

/** The four largest categories take a chart colour each; the rest share one bar. */
const barColors = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4"];
const topCount = 4;

export interface SpendingBar {
  key: string;
  label: string;
  emoji?: string;
  amount: number;
  /** A background class from the design tokens. */
  color: string;
  /** Share of the largest bar, 0 to 1. */
  fill: number;
  isRest?: boolean;
}

export function spendingBars(totals: CategoryTotal[], describe: DescribeCategory): SpendingBar[] {
  const spent = totals.filter((tx) => tx.amount > 0);
  const rest = spent.slice(topCount);
  const bars: Omit<SpendingBar, "fill">[] = spent.slice(0, topCount).map((tx, i) => {
    const category = describe(tx.category);
    return {
      key: tx.category,
      label: category.label,
      emoji: category.emoji,
      amount: tx.amount,
      color: barColors[i]!,
    };
  });
  if (rest.length) {
    bars.push({
      key: "rest",
      label: t("{count} more", { count: rest.length }),
      amount: rest.reduce((sum, tx) => sum + tx.amount, 0),
      color: "bg-input",
      isRest: true,
    });
  }
  const largest = Math.max(...bars.map((b) => b.amount), 1);
  return bars.map((bar) => ({ ...bar, fill: bar.amount / largest }));
}
