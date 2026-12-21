import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/useApi";
import { t, tn } from "@/lib/i18n";
import { formatDue, frequencyLabel } from "@/lib/transactionDisplay";
import type { RecurringSuggestion, UpcomingPayment } from "@/shared/types";

import { SuggestionsDialog } from "./SuggestionsDialog";

/** How far ahead the card looks, and how many payments it lists. */
const days = 14;
const maxRows = 5;

/** "Coming up": the series' next payments, and any series the history suggests. */
export function ComingUpCard() {
  const [isReviewing, setIsReviewing] = useState(false);
  const refreshOn = ["recurring-changed", "transactions-changed", "tracker-changed"] as const;
  const { data, isLoading, error } = useApi<UpcomingPayment[]>("/api/recurring/upcoming", {
    params: { days },
    refreshOn,
  });
  const { data: suggestions } = useApi<RecurringSuggestion[]>("/api/recurring/suggestions", {
    refreshOn,
  });
  const payments = (data ?? []).slice(0, maxRows);
  const suggestionCount = suggestions?.length ?? 0;

  return (
    <SectionCard
      flush
      title={t("Coming up")}
      description={t("Recurring bookings in the next {days} days", { days })}
      action={
        <Button variant="outline" size="sm" asChild>
          <a href="/dashboard/recurring">{t("All series")}</a>
        </Button>
      }
      className="flex flex-col"
      contentClassName="flex flex-1 flex-col"
    >
      {isLoading ? (
        <LoadingSkeleton count={3} label={t("Loading upcoming payments")} />
      ) : error ? (
        <p className="px-5 py-4 text-sm text-expense">{error}</p>
      ) : payments.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          {t("Nothing due in the next {days} days.", { days })}
        </p>
      ) : (
        <ul className="flex-1">
          {payments.map((payment) => (
            <li
              key={`${payment.seriesId}-${payment.date}`}
              className="flex min-h-16 items-center gap-3 px-4 py-2"
            >
              <MerchantAvatar
                name={payment.merchant?.name ?? payment.description}
                logoUrl={payment.merchant?.logoUrl}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{payment.description}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {formatDue(payment.date, payment.daysUntil)} ·{" "}
                  {frequencyLabel(payment.frequency, payment.interval)}
                </p>
              </div>
              <Amount value={payment.amount} kind={payment.type} />
            </li>
          ))}
        </ul>
      )}
      {suggestionCount > 0 && (
        <button
          type="button"
          onClick={() => setIsReviewing(true)}
          className="flex min-h-12 w-full items-center gap-2 border-t px-5 text-left text-sm font-medium outline-none hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="size-2 rounded-full bg-brand" aria-hidden="true" />
          <span className="flex-1">
            {tn(
              "{count} recurring payment found in your history",
              "{count} recurring payments found in your history",
              suggestionCount,
            )}
          </span>
          <span className="text-muted-foreground">{t("Review")}</span>
          <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
        </button>
      )}
      <SuggestionsDialog
        open={isReviewing}
        onOpenChange={setIsReviewing}
        suggestions={suggestions ?? []}
      />
    </SectionCard>
  );
}
