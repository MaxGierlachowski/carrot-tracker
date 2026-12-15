import { format } from "date-fns";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { EmptyState } from "@/components/react/shared/EmptyState";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { parseDateString } from "@/lib/format";
import { repeatLabel } from "@/lib/recurring/summary";
import type { UpcomingPayment } from "@/shared/types";

interface UpcomingPaymentsProps {
  upcoming: UpcomingPayment[];
}

const previewCount = 5;

function when(p: UpcomingPayment): string {
  if (p.daysUntil <= 0) return "Today";
  if (p.daysUntil === 1) return "Tomorrow";
  return format(parseDateString(p.date), "EEE d MMM");
}

/** The next 30 days of expected payments. None of them count until booked. */
export function UpcomingPayments({ upcoming }: UpcomingPaymentsProps) {
  const [isAll, setIsAll] = useState(false);
  const shown = isAll ? upcoming : upcoming.slice(0, previewCount);

  return (
    <SectionCard
      title="Coming up"
      description="Expected in the next 30 days. They count once booked."
      flush
      action={
        upcoming.length > previewCount && (
          <Button variant="outline" size="sm" onClick={() => setIsAll((all) => !all)}>
            {isAll ? "Show fewer" : `Show all ${upcoming.length}`}
          </Button>
        )
      }
    >
      {upcoming.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          iconKind="neutral"
          title="Nothing due in the next 30 days"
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
                  {when(p)} · {repeatLabel(p.frequency, p.interval).toLowerCase()}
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
