import { Amount } from "@/components/react/shared/Amount";
import { Checkbox } from "@/components/ui/checkbox";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import type { Category } from "@/lib/category-types";
import { formatDateLabel, formatSignedCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { ReviewRow } from "@/lib/statementImport";
import { cn } from "@/lib/utils";

import { ResultBadge } from "./ResultBadge";
import { ReviewCategory } from "./ReviewCategory";

interface ReviewTableProps {
  rows: ReviewRow[];
  selected: Set<string>;
  categories: Category[];
  onToggle: (key: string) => void;
  onToggleAll: (checked: boolean) => void;
  onCategoryChange: (key: string, category: string) => void;
}

/** The second line under a row's description. */
function subline(row: ReviewRow): string | null {
  if (row.result === "duplicate") {
    return row.matched?.synced ? t("Already imported by bank sync") : t("Already imported");
  }
  return row.remittance ?? null;
}

/** The booking's old amount, when the statement changes it. */
function previousAmount(row: ReviewRow): string | null {
  const m = row.matched;
  if (!m || row.result === "duplicate" || Math.abs(m.amount - row.amount) < 0.005) return null;
  return t("was {amount}", { amount: formatSignedCurrency(m.amount, m.type) });
}

function RowAmount({ row }: { row: ReviewRow }) {
  const was = previousAmount(row);
  return (
    <span className="flex flex-col items-end">
      <Amount
        value={row.amount}
        kind={row.type}
        className={cn(row.result === "duplicate" && "text-muted-foreground")}
      />
      {was && <span className="text-xs text-muted-foreground tabular-nums">{was}</span>}
    </span>
  );
}

/** The review rows: a table from `lg`, a list below it. */
export function ReviewTable({
  rows,
  selected,
  categories,
  onToggle,
  onToggleAll,
  onCategoryChange,
}: ReviewTableProps) {
  const isDesktop = useIsDesktop();
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.key));
  const someChecked = rows.some((r) => selected.has(r.key));
  const categoriesOf = (row: ReviewRow) => categories.filter((c) => c.type === row.type);

  const checkbox = (row: ReviewRow) => (
    <Checkbox
      className="size-[18px] rounded-[5px]"
      checked={selected.has(row.key)}
      onCheckedChange={() => onToggle(row.key)}
      aria-label={t("Import {description} on {date}", {
        description: row.description,
        date: formatDateLabel(row.date, "days"),
      })}
    />
  );

  if (!isDesktop) {
    return (
      <ul className="divide-y">
        {rows.map((row) => {
          const muted = row.result === "duplicate";
          return (
            <li key={row.key} className="flex items-start gap-3 px-4 py-3">
              <span className="-my-2 -ml-3 flex size-11 shrink-0 items-center justify-center">
                {checkbox(row)}
              </span>
              <div
                className={cn(
                  "flex min-w-0 flex-1 flex-col gap-1.5",
                  muted && "text-muted-foreground",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{row.description}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatDateLabel(row.date, "days")}
                      {subline(row) && ` · ${subline(row)}`}
                    </p>
                  </div>
                  <RowAmount row={row} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ReviewCategory
                    row={row}
                    categories={categoriesOf(row)}
                    onChange={(c) => onCategoryChange(row.key, c)}
                  />
                  <ResultBadge row={row} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  const th = "px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground";
  return (
    <table className="w-full table-fixed text-sm">
      <caption className="sr-only">{t("Statement rows to import")}</caption>
      <thead className="border-b bg-muted">
        <tr>
          <th scope="col" className="w-11 py-2.5 pl-4">
            <Checkbox
              className="size-[18px] rounded-[5px]"
              checked={allChecked ? true : someChecked ? "indeterminate" : false}
              onCheckedChange={(checked) => onToggleAll(checked === true)}
              aria-label={t("Select all rows shown")}
            />
          </th>
          <th scope="col" className={cn(th, "w-24")}>
            {t("Date")}
          </th>
          <th scope="col" className={th}>
            {t("Description")}
          </th>
          <th scope="col" className={cn(th, "w-[26%]")}>
            {t("Category")}
          </th>
          <th scope="col" className={cn(th, "w-[24%]")}>
            {t("Result")}
          </th>
          <th scope="col" className={cn(th, "w-32 pr-4 text-right")}>
            {t("Amount")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const muted = row.result === "duplicate";
          const sub = subline(row);
          return (
            <tr
              key={row.key}
              className={cn("border-b last:border-b-0", muted && "text-muted-foreground")}
            >
              <td className="py-2.5 pl-4">{checkbox(row)}</td>
              <td className="px-3 py-2.5 tabular-nums">{formatDateLabel(row.date, "days")}</td>
              <td className="min-w-0 px-3 py-2.5">
                <p className="truncate" title={row.description}>
                  {row.description}
                </p>
                {sub && (
                  <p className="truncate text-xs text-muted-foreground" title={sub}>
                    {sub}
                  </p>
                )}
              </td>
              <td className="px-3 py-2.5">
                <ReviewCategory
                  row={row}
                  categories={categoriesOf(row)}
                  onChange={(c) => onCategoryChange(row.key, c)}
                />
              </td>
              <td className="px-3 py-2.5">
                <ResultBadge row={row} />
              </td>
              <td className="py-2.5 pr-4 pl-3 text-right">
                <RowAmount row={row} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
