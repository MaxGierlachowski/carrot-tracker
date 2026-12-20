import { formatCurrency } from "@/lib/format";
import type { Budget, BudgetStatus } from "@/shared/types";

/** "412 € of 500 €". */
export const spentLabel = (budget: Budget, status: BudgetStatus, decimals = false) =>
  `${formatCurrency(status.spent, { decimals })} of ${formatCurrency(budget.amount, { decimals })}`;

/** "88 € left" or "64 € over". */
export const leftLabel = (status: BudgetStatus, decimals = false) =>
  status.left < 0
    ? `${formatCurrency(-status.left, { decimals })} over`
    : `${formatCurrency(status.left, { decimals })} left`;

/** The reminder line: "88 € of 500 € left, 14 days to go". */
export function reminderLine(budget: Pick<Budget, "amount">, status: BudgetStatus): string {
  if (status.left < 0) {
    return `${formatCurrency(-status.left)} over the ${formatCurrency(budget.amount)} budget`;
  }
  const days = status.daysLeft;
  return `${formatCurrency(status.left)} of ${formatCurrency(budget.amount)} left, ${days} ${
    days === 1 ? "day" : "days"
  } to go`;
}

export const budgetIcon = (budget: Pick<Budget, "emoji">) => budget.emoji || "💰";
