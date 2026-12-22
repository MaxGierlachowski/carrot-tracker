import { ArrowUpRight, CalendarClock } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { EmptyState } from "@/components/react/shared/EmptyState";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { frequencyLabel } from "@/lib/transactionDisplay";
import type { UpcomingPayment } from "@/shared/types";

interface UpcomingPaymentsProps {
  upcoming: UpcomingPayment[];
}

const previewCount = 5;

function when(p: UpcomingPayment): string {
  if (p.daysUntil <= 0) return t("Today");
  if (p.daysUntil === 1) return t("Tomorrow");
  return formatPattern(parseDateString(p.date), "EEE d MMM");
}

/** The next 30 days of expected payments. None of them count until booked. */
export function UpcomingPayments({ upcoming }: UpcomingPaymentsProps) {
  const [isAll, setIsAll] = useState(false);
  const shown = isAll ? upcoming : upcoming.slice(0, previewCount);

  return (
    <SectionCard
      title={t("Coming up")}
      description={t("Expected in the next 30 days. They count once booked.")}
      flush
      action={
        upcoming.length > previewCount && (
          <Button variant="outline" size="sm" onClick={() => setIsAll((all) => !all)}>
            {isAll ? t("Show fewer") : t("Show all {count}", { count: upcoming.length })}
          </Button>
        )
      }
    >
      {upcoming.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          iconKind="neutral"
          title={t("Nothing due in the next 30 days")}
          className="py-6"
        />
      ) : (
        <ul>
          {shown.map((p) => (
            <li
              key={`${p.seriesId}-${p.date}`}
              className="flex min-h-16 items-center gap-3 border-b px-5 py-2 last:border-b-0"
            >
              {p.type === "income" ? (
                <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
              ) : (
                <MerchantAvatar
                  name={p.merchant?.name ?? p.description}
                  logoUrl={p.merchant?.logoUrl}
                />
              )}
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium">{p.description}</p>
                <p className="text-xs text-muted-foreground">
                  {when(p)} · {frequencyLabel(p.frequency, p.interval)}
                </p>
              </div>
              <Amount value={p.amount} kind={p.type} />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
