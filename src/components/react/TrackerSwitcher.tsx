import { Building2, Check, ChevronDown, Loader2, Plus, Settings, User, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { Tracker } from "@/shared/types";

interface TrackerSwitcherProps {
  currentTrackerId?: string;
  onTrackerChange?: (trackerId: string) => void;
}

/**
 * Account and date filters are scoped to the tracker they were chosen in, so a
 * reload that kept them would query a foreign account id. Written out here
 * rather than imported so the switcher does not pull in the other islands.
 * Keep in sync with `AccountSwitcher` and `DateRangePicker`.
 */
const trackerScopedParams = ["account_id", "account_scope", "start_date", "end_date"];

/** The same page without the previous tracker's account and date filters. */
export function withoutTrackerFilters(href: string): string {
  const url = new URL(href);
  for (const param of trackerScopedParams) url.searchParams.delete(param);
  return url.toString();
}

function reloadWithoutTrackerFilters(): void {
  window.location.href = withoutTrackerFilters(window.location.href);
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

  // Create dialog state
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newTrackerName, setNewTrackerName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchTrackers = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const { data, currentTrackerId: activeId } = await api.get<{
        data: Tracker[];
        currentTrackerId: string | null;
      }>("/api/trackers");
      setTrackers(data || []);

      // Set current tracker from API or fallback to first tracker
      const activeTracker = data.find((t: Tracker) => t.id === activeId) || data?.[0] || null;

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

      // Refresh page to load new tracker data, minus the old tracker's filters.
      reloadWithoutTrackerFilters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch tracker");
    } finally {
      setIsSwitching(false);
    }
  };

  const handleCreateTracker = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = newTrackerName.trim();
    if (!name) return;

    try {
      setIsCreating(true);
      setCreateError(null);

      // The route makes the new tracker active, so the reload lands on it.
      await api.post<Tracker>("/api/trackers", { name });

      setNewTrackerName("");
      setIsCreateDialogOpen(false);
      setOpen(false);
      reloadWithoutTrackerFilters();
    } catch (err) {
      setCreateError(errorMessage(err, "Failed to create tracker"));
    } finally {
      setIsCreating(false);
    }
  };

  const createTrackerDialog = (
    <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
      <DialogContent>
        <form onSubmit={handleCreateTracker}>
          <DialogHeader>
            <DialogTitle>New Tracker</DialogTitle>
            <DialogDescription>
              A tracker keeps its own accounts, categories and transactions. You can invite others
              to it later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <Label htmlFor="tracker-name">Tracker Name</Label>
            <Input
              id="tracker-name"
              placeholder="e.g., Household, Side Business"
              value={newTrackerName}
              onChange={(event) => setNewTrackerName(event.target.value)}
              disabled={isCreating}
              maxLength={100}
            />
            {createError && <p className="text-sm text-destructive">{createError}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCreateDialogOpen(false)}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isCreating || !newTrackerName.trim()}>
              {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Tracker
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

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
      <Button variant="ghost" size="sm" onClick={fetchTrackers} className="gap-2 text-destructive">
        <Building2 className="h-4 w-4" />
        <span className="hidden sm:inline">Error</span>
      </Button>
    );
  }

  if (!currentTracker) {
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          className="gap-2"
          onClick={() => setIsCreateDialogOpen(true)}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Tracker</span>
        </Button>
        {createTrackerDialog}
      </>
    );
  }

  return (
    <>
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
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            {isSwitching && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
          </Button>
        </PopoverTrigger>

        <PopoverContent className="w-72 p-0" align="start">
          <div className="border-b p-3">
            <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              Current Tracker
            </p>
            <div className="mt-2 flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{currentTracker.name}</p>
                <p className="text-xs text-muted-foreground">
                  {currentTracker.role === "owner" ? "Your tracker" : "Shared with you"}
                </p>
              </div>
            </div>
          </div>

          <div className="max-h-[300px] overflow-auto">
            {/* Own Trackers Section */}
            {ownTrackers.length > 0 && (
              <div className="p-2">
                <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                  Your Trackers
                </p>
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
                    <User className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate text-left">{tracker.name}</span>
                    {tracker.id === currentTracker.id && (
                      <Check className="h-4 w-4 shrink-0 text-primary" />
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
                <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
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
                    <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate text-left">{tracker.name}</span>
                    {tracker.id === currentTracker.id && (
                      <Check className="h-4 w-4 shrink-0 text-primary" />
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
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                // Close the popover first: the dialog is a sibling of it, so it
                // would be unmounted the moment the popover dismissed itself.
                setOpen(false);
                setIsCreateDialogOpen(true);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                "hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>New Tracker</span>
            </button>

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

      {createTrackerDialog}
    </>
  );
}
