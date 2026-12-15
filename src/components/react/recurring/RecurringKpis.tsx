import { StatCard } from "@/components/react/shared/StatCard";
import { isSeriesActive, monthlyEquivalent } from "@/lib/recurring/summary";
import type { RecurringTemplate, UpcomingPayment } from "@/shared/types";

interface RecurringKpisProps {
  series: RecurringTemplate[];
  upcoming: UpcomingPayment[];
  today: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
    <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <StatCard
        label="Fixed costs per month"
        value={perMonth(expenses)}
        kind="expense"
        caption={`${expenses.length} active expense series`}
      />
      <StatCard
        label="Recurring income per month"
        value={perMonth(incomes)}
        kind="income"
        caption={
          incomes.length
            ? incomes
                .slice(0, 3)
                .map((s) => s.description)
                .join(", ")
            : "No income series yet"
        }
      />
      <StatCard
        className="col-span-2 sm:col-span-1"
        label="Next 14 days"
        value={dueExpenses.reduce((sum, u) => sum + u.amount, 0)}
        kind="expense"
        caption={`${plural(dueExpenses.length, "payment due", "payments due")}${
          dueIncome ? `, ${plural(dueIncome, "income expected", "incomes expected")}` : ""
        }`}
      />
    </section>
  );
}
