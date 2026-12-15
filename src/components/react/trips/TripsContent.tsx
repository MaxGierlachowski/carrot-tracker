import { Plane, Plus } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useTrips } from "@/hooks/useTrips";
import { toDateString } from "@/lib/format";
import { tripPhase } from "@/lib/trips";

import { NewTripCard } from "./NewTripCard";
import { TripCard } from "./TripCard";
import { TripFormDialog } from "./TripFormDialog";

type TripFilter = "all" | "upcoming" | "past";

/** The trips grid with its All / Upcoming / Past filter. */
export default function TripsContent() {
  const { trips, totals, isLoading, error, refetch } = useTrips();
  const [filter, setFilter] = useState<TripFilter>("all");
  const [isCreating, setIsCreating] = useState(false);

  const today = toDateString(new Date());
  // Newest first; trips without dates go last.
  const withPhase = [...trips]
    .sort((a, b) => (b.startDate ?? "").localeCompare(a.startDate ?? ""))
    .map((trip) => ({ trip, phase: tripPhase(trip, today) }));
  // A trip under way counts as upcoming: it still has days ahead.
  const upcoming = withPhase.filter((t) => t.phase === "upcoming" || t.phase === "current");
  const past = withPhase.filter((t) => t.phase === "past");
  const shown = filter === "upcoming" ? upcoming : filter === "past" ? past : withPhase;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trips"
        description="Group bookings by trip to see what a holiday really cost."
        actions={
          <Button onClick={() => setIsCreating(true)}>
            <Plus />
            New trip
          </Button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingSkeleton variant="cards" count={4} label="Loading trips" />
      ) : trips.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={Plane}
            title="No trips yet"
            description="Create a trip, then add its bookings to see what it really cost."
            action={
              <Button onClick={() => setIsCreating(true)}>
                <Plus />
                New trip
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <ToggleGroup
            type="single"
            aria-label="Show trips"
            value={filter}
            onValueChange={(value) => value && setFilter(value as TripFilter)}
            className="max-sm:w-full"
          >
            <ToggleGroupItem value="all">All {withPhase.length}</ToggleGroupItem>
            <ToggleGroupItem value="upcoming">Upcoming {upcoming.length}</ToggleGroupItem>
            <ToggleGroupItem value="past">Past {past.length}</ToggleGroupItem>
          </ToggleGroup>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {shown.map(({ trip, phase }) => (
              <TripCard key={trip.id} trip={trip} phase={phase} totals={totals.get(trip.id)} />
            ))}
            <NewTripCard onClick={() => setIsCreating(true)} />
          </div>
        </>
      )}
      <TripFormDialog
        open={isCreating}
        onOpenChange={setIsCreating}
        onSaved={(trip) => {
          window.location.href = `/dashboard/trips/${trip.id}`;
        }}
      />
    </div>
  );
}
