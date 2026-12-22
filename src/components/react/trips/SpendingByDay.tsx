import { SectionCard } from "@/components/react/shared/SectionCard";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatCurrency, formatPattern, formatPercent, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { tripDates } from "@/lib/trips";
import type { Transaction, Trip } from "@/shared/types";

interface SpendingByDayProps {
  trip: Trip;
  expenses: Transaction[];
}

const cents = (n: number) => Math.round(n * 100);

/** One bar per trip day, and the top categories in a footnote. */
export function SpendingByDay({ trip, expenses }: SpendingByDayProps) {
  const byDay = new Map<string, number>();
  for (const tx of expenses) byDay.set(tx.date, (byDay.get(tx.date) ?? 0) + cents(tx.amount));
  // Every day of a short trip, quiet ones included; a long one lists booked days.
  const days = tripDates(trip, 21) ?? [...byDay.keys()].sort();
  const rows = days.map((date) => ({ date, amount: (byDay.get(date) ?? 0) / 100 }));
  const largest = Math.max(...rows.map((r) => r.amount), 0);

  const byCategory = new Map<string, number>();
  for (const tx of expenses)
    byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + tx.amount);
  const total = expenses.reduce((sum, tx) => sum + tx.amount, 0);
  const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <SectionCard title={t("Spending by day")} contentClassName="flex flex-col gap-4">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("No spending linked yet.")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li
              key={r.date}
              className="grid grid-cols-[64px_minmax(0,1fr)_90px] items-center gap-3 text-sm"
            >
              <span>{formatPattern(parseDateString(r.date), "EEE d")}</span>
              <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full bg-chart-1"
                  style={{ width: `${largest ? (r.amount / largest) * 100 : 0}%` }}
                />
              </span>
              <span className="text-right font-semibold tabular-nums">
                {formatCurrency(r.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {top.length > 0 && total > 0 && (
        <p className="text-xs text-muted-foreground">
          {t("By category: {categories}", {
            categories: top
              .map(
                ([name, amount]) =>
                  `${getCategoryEmoji(name)} ${getCategoryLabel(name)} ${formatPercent(amount / total)}`,
              )
              .join(", "),
          })}
        </p>
      )}
    </SectionCard>
  );
}
