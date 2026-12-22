import { Plane } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { Badge } from "@/components/ui/badge";
import { useImageFallback } from "@/hooks/useImageFallback";
import { t, tn } from "@/lib/i18n";
import { formatTripSpan, type TripPhase } from "@/lib/trips";
import type { Trip, TripTotals } from "@/shared/types";

interface TripCardProps {
  trip: Trip;
  totals?: TripTotals;
  phase: TripPhase;
}

/** A trip in the grid: cover, title, dates and what it cost. Links to the trip. */
export function TripCard({ trip, totals, phase }: TripCardProps) {
  const count = totals?.count ?? trip.transactionIds.length;
  const cover = useImageFallback(trip.coverPhotoUrl);
  return (
    <a
      href={`/dashboard/trips/${trip.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground transition-colors outline-none hover:border-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="relative h-[130px] overflow-hidden bg-brand-soft">
        {cover.hasImage ? (
          <img
            src={trip.coverPhotoUrl ?? undefined}
            alt=""
            onError={cover.onError}
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-brand-ink">
            <Plane aria-hidden="true" className="size-10 opacity-60" />
          </div>
        )}
        {phase === "current" && (
          <Badge variant="brand" className="absolute top-3 left-3">
            {t("Happening now")}
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h2 className="truncate text-base font-semibold">{trip.title}</h2>
        <p className="text-sm text-muted-foreground">{formatTripSpan(trip)}</p>
        <div className="mt-auto flex items-center justify-between gap-3 border-t pt-3 text-sm">
          <span className="text-muted-foreground">
            {tn("{count} booking", "{count} bookings", count)}
          </span>
          {totals && totals.expenses > 0 && <Amount value={totals.expenses} kind="expense" />}
        </div>
      </div>
    </a>
  );
}
