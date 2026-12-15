import { useApi } from "@/hooks/useApi";
import type { Tracker } from "@/shared/types";

interface TrackerList {
  data: Tracker[];
  currentTrackerId: string | null;
}

/** Every tracker the user belongs to, and which one is active. */
export function useTrackers() {
  const { data, ...rest } = useApi<TrackerList>("/api/trackers", {
    refreshOn: ["tracker-changed"],
  });
  const trackers = data?.data ?? [];
  const currentTracker =
    trackers.find((t) => t.id === data?.currentTrackerId) ?? trackers[0] ?? null;
  return { trackers, currentTracker, ...rest };
}

/** The active tracker alone. Shares the request with `useTrackers`. */
export function useCurrentTracker() {
  const { currentTracker, isLoading, error } = useTrackers();
  return { tracker: currentTracker, isLoading, error };
}
