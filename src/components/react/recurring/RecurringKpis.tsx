import { StatCard } from "@/components/react/shared/StatCard";
import { t, tn } from "@/lib/i18n";
import { isSeriesActive, monthlyEquivalent } from "@/lib/recurring/summary";
import type { RecurringTemplate, UpcomingPayment } from "@/shared/types";

interface RecurringKpisProps {
  series: RecurringTemplate[];
  upcoming: UpcomingPayment[];
  today: string;
}

/** What the active series cost and bring in per month, and what is due soon. */
export function RecurringKpis({ series, upcoming, today }: RecurringKpisProps) {
  const active = series.filter((s) => isSeriesActive(s, today));
  const expenses = active.filter((s) => s.type === "expense");
  const incomes = active.filter((s) => s.type === "income");
  const perMonth = (list: RecurringTemplate[]) =>
    list.reduce((sum, s) => sum + monthlyEquivalent(s), 0);

  const soon = upcoming.filter((u) => u.daysUntil <= 14);
  const dueExpenses = soon.filter((u) => u.type === "expense");
  const dueIncome = soon.length - dueExpenses.length;

  return (
    <section aria-label={t("Totals")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <StatCard
        label={t("Fixed costs per month")}
        value={perMonth(expenses)}
        kind="expense"
        caption={t("{count} active expense series", { count: expenses.length })}
      />
      <StatCard
        label={t("Recurring income per month")}
        value={perMonth(incomes)}
        kind="income"
        caption={
          incomes.length
            ? incomes
                .slice(0, 3)
                .map((s) => s.description)
                .join(", ")
            : t("No income series yet")
        }
      />
      <StatCard
        className="col-span-2 sm:col-span-1"
        label={t("Next 14 days")}
        value={dueExpenses.reduce((sum, u) => sum + u.amount, 0)}
        kind="expense"
        caption={`${tn("{count} payment due", "{count} payments due", dueExpenses.length)}${
          dueIncome
            ? `, ${tn("{count} income expected", "{count} incomes expected", dueIncome)}`
            : ""
        }`}
      />
    </section>
  );
}
