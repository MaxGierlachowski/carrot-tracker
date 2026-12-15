import { format } from "date-fns";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatCurrency, parseDateString } from "@/lib/format";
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
  for (const t of expenses) byDay.set(t.date, (byDay.get(t.date) ?? 0) + cents(t.amount));
  // Every day of a short trip, quiet ones included; a long one lists booked days.
  const days = tripDates(trip, 21) ?? [...byDay.keys()].sort();
  const rows = days.map((date) => ({ date, amount: (byDay.get(date) ?? 0) / 100 }));
  const largest = Math.max(...rows.map((r) => r.amount), 0);

  const byCategory = new Map<string, number>();
  for (const t of expenses)
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
  const total = expenses.reduce((sum, t) => sum + t.amount, 0);
  const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <SectionCard title="Spending by day" contentClassName="flex flex-col gap-4">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No spending linked yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li
              key={r.date}
              className="grid grid-cols-[64px_minmax(0,1fr)_90px] items-center gap-3 text-sm"
            >
              <span>{format(parseDateString(r.date), "EEE d")}</span>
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
          By category:{" "}
          {top
            .map(
              ([name, amount]) =>
                `${getCategoryEmoji(name)} ${getCategoryLabel(name)} ${Math.round((amount / total) * 100)}%`,
            )
            .join(", ")}
        </p>
      )}
    </SectionCard>
  );
}
