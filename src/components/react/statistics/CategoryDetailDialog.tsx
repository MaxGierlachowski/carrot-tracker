import { CreditCard, Repeat } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/useApi";
import { formatCurrency, formatDate } from "@/lib/format";
import { formatShortDay } from "@/lib/transactionDisplay";
import type { CategoryDetail, CategoryShare } from "@/shared/types";

interface CategoryDetailDialogProps {
  /** The category to show; null keeps the dialog closed. */
  category: { key: string; label: string; emoji: string | null } | null;
  startDate: string;
  endDate: string;
  accountId: string | null;
  onClose: () => void;
}

/** Bookings shown before "Show all". */
const firstBookings = 15;
/** Accounts and merchants shown per ranking. */
const topShares = 5;

interface RankingProps {
  title: string;
  shares: CategoryShare[];
}

function Ranking({ title, shares }: RankingProps) {
  const top = shares.slice(0, topShares);
  const largest = top[0]?.amount ?? 0;
  return (
    <section aria-label={title} className="flex flex-col gap-2.5">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <ul className="flex flex-col gap-2.5">
        {top.map((share) => (
          <li key={`${share.id}:${share.name}`} className="flex flex-col gap-1 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate">{share.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">
                {formatCurrency(share.amount, { decimals: false })}
              </span>
            </div>
            <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full bg-chart-1"
                style={{ width: `${largest ? (share.amount / largest) * 100 : 0}%` }}
              />
            </span>
            <span className="text-xs text-muted-foreground">
              {share.count === 1 ? "1 booking" : `${share.count} bookings`} ·{" "}
              {Math.round(share.percentage)}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One category of the statistics page, opened from its bar: what it cost in
 * the chosen period, where the money went and every booking, largest first.
 */
export function CategoryDetailDialog({
  category,
  startDate,
  endDate,
  accountId,
  onClose,
}: CategoryDetailDialogProps) {
  const [isShowingAll, setIsShowingAll] = useState(false);
  const { data, error, isLoading, refetch } = useApi<CategoryDetail>(
    category ? "/api/statistics/category" : null,
    {
      params: { category: category?.key, startDate, endDate, accountId },
      refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
    },
  );

  const close = () => {
    setIsShowingAll(false);
    onClose();
  };
  const bookings = data?.transactions ?? [];
  const shown = isShowingAll ? bookings : bookings.slice(0, firstBookings);

  return (
    <ResponsiveDialog
      open={category !== null}
      onOpenChange={(open) => !open && close()}
      title={
        <>
          {category?.emoji && <span aria-hidden="true">{category.emoji} </span>}
          {category?.label}
        </>
      }
      description={`${formatDate(startDate)} to ${formatDate(endDate)}`}
      className="sm:max-w-[640px]"
    >
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <LoadingSkeleton variant="text" count={5} label="Loading category" />
      ) : (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-[minmax(0,1.7fr)_1fr_1fr] gap-3 rounded-lg bg-muted/60 p-3 text-sm">
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Spent</dt>
              <dd>
                <Amount value={data.total} kind="expense" size="kpi" />
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Bookings</dt>
              <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{data.count}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-muted-foreground">Share</dt>
              <dd className="text-xl font-semibold tabular-nums sm:text-2xl">
                {Math.round(data.percentage)}%
              </dd>
            </div>
          </dl>

          {data.count > 0 && (
            <div className="grid gap-6 sm:grid-cols-2">
              <Ranking title="Top merchants" shares={data.merchants} />
              <Ranking title="Top accounts" shares={data.accounts} />
            </div>
          )}

          <section aria-label="Bookings" className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Bookings, largest first
            </h3>
            {bookings.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bookings in this period.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {shown.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                    {t.merchant ? (
                      <MerchantAvatar name={t.merchant.name} logoUrl={t.merchant.logoUrl} />
                    ) : (
                      <MerchantAvatar fallbackIcon={CreditCard} />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">
                        {t.merchant?.name ?? t.description}
                      </span>
                      <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                        {formatShortDay(t.date)}
                        {t.accountName && ` · ${t.accountName}`}
                        {t.recurringId && (
                          <Repeat aria-label="Recurring" className="size-3 shrink-0" />
                        )}
                      </span>
                    </div>
                    <Amount value={t.amount} kind="expense" />
                  </li>
                ))}
              </ul>
            )}
            {bookings.length > firstBookings && (
              <Button variant="outline" onClick={() => setIsShowingAll(!isShowingAll)}>
                {isShowingAll ? "Show fewer" : `Show all ${bookings.length}`}
              </Button>
            )}
          </section>
        </div>
      )}
    </ResponsiveDialog>
  );
}
