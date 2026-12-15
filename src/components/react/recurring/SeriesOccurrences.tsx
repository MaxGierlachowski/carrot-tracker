import { format } from "date-fns";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { useApi } from "@/hooks/useApi";
import { parseDateString } from "@/lib/format";
import type { RecurringTemplate, Transaction } from "@/shared/types";

interface SeriesOccurrencesProps {
  id: string;
  series: RecurringTemplate;
  onEdit: () => void;
  onEnd: () => void;
}

interface SeriesDetail {
  series: RecurringTemplate;
  occurrences: Transaction[];
}

/** Shown before "Show all". */
const previewCount = 3;

const linkClass =
  "inline-flex h-10 items-center rounded-sm font-medium underline underline-offset-4 outline-none hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** The bookings a series produced, newest first, with its edit and end actions. */
export function SeriesOccurrences({ id, series, onEdit, onEnd }: SeriesOccurrencesProps) {
  const [isAll, setIsAll] = useState(false);
  const { data, isLoading, error } = useApi<SeriesDetail>(`/api/recurring/${series.id}`, {
    refreshOn: ["recurring-changed", "transactions-changed"],
  });
  const rows = [...(data?.occurrences ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const shown = isAll ? rows : rows.slice(0, previewCount);

  return (
    <div id={id} className="border-t bg-muted/50 pt-1 pr-5 pb-1 pl-4 text-sm sm:pl-[68px]">
      {isLoading ? (
        <p className="py-3 text-muted-foreground">Loading bookings…</p>
      ) : error ? (
        <p className="py-3 text-expense">{error}</p>
      ) : rows.length === 0 ? (
        <p className="py-3 text-muted-foreground">No bookings yet.</p>
      ) : (
        <ul aria-label={`Bookings of ${series.description}`}>
          {shown.map((t, i) => {
            // Newest first, so the older neighbour is the next row.
            const older = rows[rows.indexOf(t) + 1];
            const isChange = older !== undefined && older.amount !== t.amount;
            return (
              <li
                key={t.id}
                className={
                  i === 0
                    ? "flex justify-between gap-4 py-1.5"
                    : "flex justify-between gap-4 border-t border-dashed py-1.5"
                }
              >
                <span>
                  {format(parseDateString(t.date), "d MMM yyyy")}
                  {isChange && (
                    <span className="text-muted-foreground"> · price change from here</span>
                  )}
                </span>
                <Amount value={t.amount} kind={t.type} />
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-4 border-t border-dashed">
        {rows.length > previewCount && (
          <button type="button" className={linkClass} onClick={() => setIsAll((all) => !all)}>
            {isAll ? "Show fewer" : `Show all ${rows.length}`}
          </button>
        )}
        <button type="button" className={linkClass} onClick={onEdit}>
          Edit series
        </button>
        <button type="button" className={`${linkClass} text-expense`} onClick={onEnd}>
          End or delete series
        </button>
      </div>
    </div>
  );
}
