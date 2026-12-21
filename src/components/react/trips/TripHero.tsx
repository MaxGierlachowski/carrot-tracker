import { ArrowLeft, Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useImageFallback } from "@/hooks/useImageFallback";
import { t } from "@/lib/i18n";
import { formatTripDates } from "@/lib/trips";
import { cn } from "@/lib/utils";
import type { Trip } from "@/shared/types";

interface TripHeroProps {
  trip: Trip;
  onEdit: () => void;
}

/**
 * The cover across the top of the page with the title on it. Over a photo the
 * text is white on a dark gradient; without one it sits on the brand tint.
 */
export function TripHero({ trip, onEdit }: TripHeroProps) {
  const cover = useImageFallback(trip.coverPhotoUrl);
  const hasCover = cover.hasImage;
  const subtitle = [formatTripDates(trip), trip.description].filter(Boolean).join(" · ");

  return (
    <header
      className={cn(
        "relative isolate -mx-4 -mt-1 flex min-h-[200px] flex-col justify-between gap-6 overflow-hidden px-4 py-5 lg:-mx-10 lg:-mt-8 lg:rounded-t-xl lg:px-10 lg:py-6",
        hasCover ? "text-white" : "bg-brand-soft text-foreground",
      )}
    >
      {hasCover && (
        <>
          <img
            src={trip.coverPhotoUrl ?? undefined}
            alt=""
            onError={cover.onError}
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/75 via-black/30 to-black/10" />
        </>
      )}
      <a
        href="/dashboard/trips"
        className={cn(
          "inline-flex h-10 w-fit items-center gap-1.5 rounded-md px-3 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2",
          hasCover
            ? "bg-white/15 backdrop-blur-sm hover:bg-white/25 focus-visible:outline-white"
            : "bg-card hover:bg-muted focus-visible:outline-ring",
        )}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("All trips")}
      </a>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl leading-[1.15] font-semibold tracking-[-0.02em]">{trip.title}</h1>
          <p className={cn("mt-1 text-sm", hasCover ? "text-white/90" : "text-muted-foreground")}>
            {subtitle}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={onEdit}
          className={cn(hasCover && "border-transparent bg-white text-black hover:bg-white/90")}
        >
          <Pencil />
          {t("Edit trip")}
        </Button>
      </div>
    </header>
  );
}
