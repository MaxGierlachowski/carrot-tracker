import { Building2, Check, ChevronDown, Loader2, Settings, User, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface Tracker {
  id: string;
  name: string;
  role: "owner" | "member";
  isDefault?: boolean;
}

interface TrackerSwitcherProps {
  currentTrackerId?: string;
  onTrackerChange?: (trackerId: string) => void;
}

export default function TrackerSwitcher({
  currentTrackerId,
  onTrackerChange,
}: TrackerSwitcherProps) {
  const [trackers, setTrackers] = useState<Tracker[]>([]);
  const [currentTracker, setCurrentTracker] = useState<Tracker | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSwitching, setIsSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const fetchTrackers = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch("/api/trackers");

      if (!response.ok) {
        throw new Error("Failed to fetch trackers");
      }

      const data = await response.json();
      setTrackers(data.trackers || []);

      // Set current tracker from API or fallback to first tracker
      const activeTracker =
        data.trackers?.find((t: Tracker) => t.id === data.currentTrackerId) ||
        data.trackers?.[0] ||
        null;

      setCurrentTracker(activeTracker);

      // Notify parent if tracker changed
      if (activeTracker && activeTracker.id !== currentTrackerId) {
        onTrackerChange?.(activeTracker.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trackers");
    } finally {
      setIsLoading(false);
    }
  }, [currentTrackerId, onTrackerChange]);

  useEffect(() => {
    fetchTrackers();
  }, [fetchTrackers]);

  const handleSwitchTracker = async (trackerId: string) => {
    if (trackerId === currentTracker?.id) {
      setOpen(false);
      return;
    }

    try {
      setIsSwitching(true);

      const response = await fetch(`/api/trackers/${trackerId}/switch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        throw new Error("Failed to switch tracker");
      }

      const newTracker = trackers.find((t) => t.id === trackerId);
      if (newTracker) {
        setCurrentTracker(newTracker);
        onTrackerChange?.(trackerId);
      }

      setOpen(false);

      // Refresh page to load new tracker data
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch tracker");
    } finally {
      setIsSwitching(false);
    }
  };

  const ownTrackers = trackers.filter((t) => t.role === "owner");
  const sharedTrackers = trackers.filter((t) => t.role === "member");

  if (isLoading) {
    return (
      <Button variant="ghost" size="sm" disabled className="gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="hidden sm:inline">Loading...</span>
      </Button>
    );
  }

  if (error) {
    return (
      <Button variant="ghost" size="sm" onClick={fetchTrackers} className="text-destructive gap-2">
        <Building2 className="h-4 w-4" />
        <span className="hidden sm:inline">Error</span>
      </Button>
    );
  }

  if (!currentTracker) {
    return (
      <Button variant="ghost" size="sm" className="gap-2">
        <Building2 className="h-4 w-4" />
        <span className="hidden sm:inline">No Tracker</span>
      </Button>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 justify-start gap-2 px-3"
          disabled={isSwitching}
        >
          <Building2 className="h-4 w-4 shrink-0" />
          <span className="hidden max-w-[120px] truncate font-medium sm:inline lg:max-w-[180px]">
            {currentTracker.name}
          </span>
          <Badge
            variant={currentTracker.role === "owner" ? "default" : "secondary"}
            className="hidden h-4 px-1.5 py-0 text-[10px] sm:flex"
          >
            {currentTracker.role === "owner" ? "Owner" : "Member"}
          </Badge>
          <ChevronDown className="text-muted-foreground h-4 w-4 shrink-0" />
          {isSwitching && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-72 p-0" align="start">
        <div className="border-b p-3">
          <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Current Tracker
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Building2 className="text-primary h-5 w-5" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{currentTracker.name}</p>
              <p className="text-muted-foreground text-xs">
                {currentTracker.role === "owner" ? "Your tracker" : "Shared with you"}
              </p>
            </div>
          </div>
        </div>

        <div className="max-h-[300px] overflow-auto">
          {/* Own Trackers Section */}
          {ownTrackers.length > 0 && (
            <div className="p-2">
              <p className="text-muted-foreground px-2 py-1.5 text-xs font-medium">Your Trackers</p>
              {ownTrackers.map((tracker) => (
                <button
                  key={tracker.id}
                  onClick={() => handleSwitchTracker(tracker.id)}
                  disabled={isSwitching}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                    "hover:bg-accent hover:text-accent-foreground",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    tracker.id === currentTracker.id && "bg-accent/50",
                  )}
                >
                  <User className="text-muted-foreground h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate text-left">{tracker.name}</span>
                  {tracker.id === currentTracker.id && (
                    <Check className="text-primary h-4 w-4 shrink-0" />
                  )}
                  <Badge variant="outline" className="h-4 shrink-0 px-1.5 py-0 text-[10px]">
                    Owner
                  </Badge>
                </button>
              ))}
            </div>
          )}

          {/* Shared Trackers Section */}
          {sharedTrackers.length > 0 && (
            <div className={cn("p-2", ownTrackers.length > 0 && "border-t")}>
              <p className="text-muted-foreground px-2 py-1.5 text-xs font-medium">
                Shared With You
              </p>
              {sharedTrackers.map((tracker) => (
                <button
                  key={tracker.id}
                  onClick={() => handleSwitchTracker(tracker.id)}
                  disabled={isSwitching}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                    "hover:bg-accent hover:text-accent-foreground",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    tracker.id === currentTracker.id && "bg-accent/50",
                  )}
                >
                  <Users className="text-muted-foreground h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate text-left">{tracker.name}</span>
                  {tracker.id === currentTracker.id && (
                    <Check className="text-primary h-4 w-4 shrink-0" />
                  )}
                  <Badge variant="secondary" className="h-4 shrink-0 px-1.5 py-0 text-[10px]">
                    Member
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-1 border-t p-2">
          <a
            href="/dashboard/settings"
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
              "hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Tracker Settings</span>
          </a>

          {currentTracker.role === "owner" && (
            <a
              href="/dashboard/settings?tab=members"
              className={cn(
                "flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                "hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span>Invite Members</span>
            </a>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
