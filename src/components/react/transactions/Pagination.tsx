import { Button } from "@/components/ui/button";
import type { useTransactions } from "@/hooks/useTransactions";
import { t } from "@/lib/i18n";

interface PaginationProps {
  list: ReturnType<typeof useTransactions>;
}

/** "Showing 1 to 20 of 48" with Previous and Next. */
export function Pagination({ list }: PaginationProps) {
  if (list.total === 0) return null;
  const first = (list.page - 1) * list.pageSize + 1;
  const last = Math.min(list.total, list.page * list.pageSize);
  return (
    <nav
      aria-label={t("Pages")}
      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-muted-foreground max-lg:px-0 lg:border-t"
    >
      <p aria-live="polite">
        {t("Showing {first} to {last} of {total}", { first, last, total: list.total })}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="max-lg:h-11"
          disabled={list.page <= 1}
          onClick={() => list.setPage(list.page - 1)}
        >
          {t("Previous")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="max-lg:h-11"
          disabled={list.page >= list.totalPages}
          onClick={() => list.setPage(list.page + 1)}
        >
          {t("Next")}
        </Button>
      </div>
    </nav>
  );
}
