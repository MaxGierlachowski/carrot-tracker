import { useApi } from "@/hooks/useApi";
import type { Transaction, Trip, TripTotals } from "@/shared/types";

export const tripEvents = ["transactions-changed", "tracker-changed"] as const;

/** The tracker's trips (shared by all members) with their booking totals. */
export function useTrips() {
  const trips = useApi<Trip[]>("/api/trips", { refreshOn: tripEvents });
  const totals = useApi<TripTotals[]>("/api/trips/totals", { refreshOn: tripEvents });
  return {
    trips: trips.data ?? [],
    totals: new Map((totals.data ?? []).map((t) => [t.tripId, t])),
    isLoading: trips.isLoading,
    error: trips.error,
    refetch: () => Promise.all([trips.refetch(), totals.refetch()]).then(() => undefined),
  };
}

interface TripData {
  trip: Trip;
  transactions: Transaction[];
}

/** One trip and its linked bookings. */
export function useTrip(id: string) {
  const { data, ...rest } = useApi<TripData>(`/api/trips/${id}`, { refreshOn: tripEvents });
  return { trip: data?.trip ?? null, transactions: data?.transactions ?? [], ...rest };
}
