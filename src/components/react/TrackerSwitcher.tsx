"use client";

import { useState, useEffect, useCallback } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  ChevronDown, 
  Check, 
  Plus, 
  Users, 
  User, 
  Loader2,
  Building2,
  Settings
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Tracker {
  id: number;
  name: string;
  role: "owner" | "member";
  isDefault?: boolean;
}

interface TrackerSwitcherProps {
  currentTrackerId?: number;
  onTrackerChange?: (trackerId: number) => void;
}

export default function TrackerSwitcher({ 
  currentTrackerId, 
  onTrackerChange 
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
      const activeTracker = data.trackers?.find(
        (t: Tracker) => t.id === data.currentTrackerId
      ) || data.trackers?.[0] || null;
      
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

  const handleSwitchTracker = async (trackerId: number) => {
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

      const newTracker = trackers.find(t => t.id === trackerId);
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

  const ownTrackers = trackers.filter(t => t.role === "owner");
  const sharedTrackers = trackers.filter(t => t.role === "member");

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
      <Button 
        variant="ghost" 
        size="sm" 
        onClick={fetchTrackers}
        className="gap-2 text-destructive"
      >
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
          className="gap-2 h-9 px-3 justify-start"
          disabled={isSwitching}
        >
          <Building2 className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline font-medium truncate max-w-[120px] lg:max-w-[180px]">
            {currentTracker.name}
          </span>
          <Badge 
            variant={currentTracker.role === "owner" ? "default" : "secondary"}
            className="hidden sm:flex text-[10px] px-1.5 py-0 h-4"
          >
            {currentTracker.role === "owner" ? "Owner" : "Member"}
          </Badge>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          {isSwitching && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        </Button>
      </PopoverTrigger>
      
      <PopoverContent className="w-72 p-0" align="start">
        <div className="p-3 border-b">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Current Tracker
          </p>
          <div className="flex items-center gap-2 mt-2">
            <Building2 className="h-5 w-5 text-primary" />
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{currentTracker.name}</p>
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
              <p className="text-xs font-medium text-muted-foreground px-2 py-1.5">
                Your Trackers
              </p>
              {ownTrackers.map((tracker) => (
                <button
                  key={tracker.id}
                  onClick={() => handleSwitchTracker(tracker.id)}
                  disabled={isSwitching}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-2 rounded-md text-sm transition-colors",
                    "hover:bg-accent hover:text-accent-foreground",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    tracker.id === currentTracker.id && "bg-accent/50"
                  )}
                >
                  <User className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 text-left truncate">{tracker.name}</span>
                  {tracker.id === currentTracker.id && (
                    <Check className="h-4 w-4 shrink-0 text-primary" />
                  )}
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 shrink-0">
                    Owner
                  </Badge>
                </button>
              ))}
            </div>
          )}

          {/* Shared Trackers Section */}
          {sharedTrackers.length > 0 && (
            <div className={cn("p-2", ownTrackers.length > 0 && "border-t")}>
              <p className="text-xs font-medium text-muted-foreground px-2 py-1.5">
                Shared With You
              </p>
              {sharedTrackers.map((tracker) => (
                <button
                  key={tracker.id}
                  onClick={() => handleSwitchTracker(tracker.id)}
                  disabled={isSwitching}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-2 rounded-md text-sm transition-colors",
                    "hover:bg-accent hover:text-accent-foreground",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    tracker.id === currentTracker.id && "bg-accent/50"
                  )}
                >
                  <Users className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 text-left truncate">{tracker.name}</span>
                  {tracker.id === currentTracker.id && (
                    <Check className="h-4 w-4 shrink-0 text-primary" />
                  )}
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 shrink-0">
                    Member
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="p-2 border-t space-y-1">
          <a
            href="/dashboard/settings"
            className={cn(
              "flex items-center gap-2 px-2 py-2 rounded-md text-sm transition-colors",
              "hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Tracker Settings</span>
          </a>
          
          {currentTracker.role === "owner" && (
            <a
              href="/dashboard/settings?tab=members"
              className={cn(
                "flex items-center gap-2 px-2 py-2 rounded-md text-sm transition-colors",
                "hover:bg-accent hover:text-accent-foreground"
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
