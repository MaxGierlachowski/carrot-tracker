import { ChevronRight, Search } from "lucide-react";
import { useState } from "react";

import { ReviewBanner } from "@/components/react/transactions/ReviewBanner";
import { TransactionList } from "@/components/react/transactions/TransactionList";
import { type TypeFilter, TypeTabs } from "@/components/react/transactions/TypeTabs";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useTransactions } from "@/hooks/useTransactions";
import type { Filters } from "@/lib/filters";
import { t } from "@/lib/i18n";

interface RecentTransactionsProps {
  filters: Filters;
  /** The period and account query, carried over to Transactions. */
  query: string;
}

/** The newest bookings of the period, with the AI review hint and a way to all of them. */
export function RecentTransactions({ filters, query }: RecentTransactionsProps) {
  const isDesktop = useIsDesktop();
  const [type, setType] = useState<TypeFilter>("all");
  const list = useTransactions(
    {
      startDate: filters.startDate,
      endDate: filters.endDate,
      accountId: filters.accountId,
      type: type === "all" ? undefined : type,
    },
    { pageSize: isDesktop ? 6 : 8 },
  );
  const allHref = `/dashboard/transactions${query}`;
  const reviewHref = `${allHref}${query ? "&" : "?"}review=1`;
  const tabs = <TypeTabs value={type} onChange={setType} block={!isDesktop} />;

  if (!isDesktop) {
    return (
      <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
        <ReviewBanner stacked reviewHref={reviewHref} />
        <div className="flex items-center justify-between pt-3">
          <h2 id="recent-heading" className="text-xl font-semibold">
            {t("Transactions")}
          </h2>
          <Button variant="ghost" size="icon-lg" asChild>
            <a href={allHref} aria-label={t("Search transactions")}>
              <Search />
            </a>
          </Button>
        </div>
        {tabs}
        <TransactionList list={list} variant="compact" />
        {list.total > list.transactions.length && (
          <Button variant="outline" size="lg" asChild>
            <a href={allHref}>{t("View all {total} transactions", { total: list.total })}</a>
          </Button>
        )}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="recent-heading"
      className="overflow-hidden rounded-xl border bg-card text-card-foreground"
    >
      <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 id="recent-heading" className="text-base font-semibold">
          {t("Recent transactions")}
        </h2>
        {tabs}
      </div>
      <ReviewBanner reviewHref={reviewHref} className="mx-5 mt-4 mb-1" />
      <TransactionList
        list={list}
        variant="compact"
        footer={
          list.total > 0 && (
            <a
              href={allHref}
              className="flex h-12 items-center justify-center gap-1 border-t text-sm font-medium outline-none hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              {t("View all {total} transactions", { total: list.total })}
              <ChevronRight aria-hidden="true" className="size-4" />
            </a>
          )
        }
      />
    </section>
  );
}
