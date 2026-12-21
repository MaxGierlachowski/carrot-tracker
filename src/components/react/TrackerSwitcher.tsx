import {
  Check,
  ChevronDown,
  ChevronsUpDown,
  Loader2,
  Plus,
  Settings,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useTrackers } from "@/hooks/useTrackers";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { withoutTrackerFilters } from "@/lib/filters";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Tracker } from "@/shared/types";

interface TrackerSwitcherProps {
  /** `sidebar`: the bordered card in the desktop sidebar, opens a popover.
   *  `header`: the ghost button in the mobile header, opens a sheet. */
  variant?: "sidebar" | "header";
}

/**
 * Reloads rather than refreshing islands in place: several pages read the
 * active tracker from its cookie on the server (settings, the tracker id passed
 * to TransactionList), and the account and date filters belong to the tracker
 * being left, so they are dropped from the URL.
 */
function reloadForTracker(): void {
  window.location.href = withoutTrackerFilters(window.location.href);
}

function roleLabel(tracker: Tracker): string {
  return tracker.role === "owner" ? t("You own this tracker") : t("Shared with you");
}

function TrackerAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-soft text-sm font-semibold text-brand-ink"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

export default function TrackerSwitcher({ variant = "sidebar" }: TrackerSwitcherProps) {
  const { trackers, currentTracker, isLoading, error, refetch } = useTrackers();
  const [isOpen, setIsOpen] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const switchTo = async (trackerId: string) => {
    if (trackerId === currentTracker?.id) {
      setIsOpen(false);
      return;
    }
    try {
      setSwitchingTo(trackerId);
      await api.post(`/api/trackers/${trackerId}/switch`);
      emit("tracker-changed", { trackerId });
      reloadForTracker();
    } catch (err) {
      toast.error(errorMessage(err, t("Could not switch tracker")));
      setSwitchingTo(null);
    }
  };

  const create = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      setIsCreating(true);
      setCreateError(null);
      // The route makes the new tracker active, so the reload lands on it.
      await api.post<Tracker>("/api/trackers", { name });
      reloadForTracker();
    } catch (err) {
      setCreateError(errorMessage(err, t("Could not create the tracker")));
      setIsCreating(false);
    }
  };

  const openCreate = () => {
    setIsOpen(false);
    setCreateError(null);
    setNewName("");
    setIsCreateOpen(true);
  };

  const itemClass =
    "flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-left text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 max-lg:min-h-11";

  const list = (
    <div className="flex flex-col gap-1 p-1">
      <p className="px-2 pt-1 pb-0.5 text-xs font-medium text-muted-foreground">{t("Trackers")}</p>
      <ul className="flex flex-col gap-0.5">
        {trackers.map((tracker) => {
          const isCurrent = tracker.id === currentTracker?.id;
          return (
            <li key={tracker.id}>
              <button
                type="button"
                className={itemClass}
                aria-current={isCurrent ? "true" : undefined}
                disabled={switchingTo !== null}
                onClick={() => switchTo(tracker.id)}
              >
                <TrackerAvatar name={tracker.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{tracker.name}</span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">
                    {roleLabel(tracker)}
                  </span>
                </span>
                {switchingTo === tracker.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  isCurrent && <Check className="size-4 text-brand" aria-label={t("Current")} />
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 flex flex-col gap-0.5 border-t pt-1">
        <button type="button" className={itemClass} onClick={openCreate}>
          <Plus className="size-4 text-muted-foreground" />
          {t("New tracker")}
        </button>
        <a href="/dashboard/settings/general" className={itemClass}>
          <Settings className="size-4 text-muted-foreground" />
          {t("Tracker settings")}
        </a>
        {currentTracker?.role === "owner" && (
          <a href="/dashboard/settings/members" className={itemClass}>
            <UserPlus className="size-4 text-muted-foreground" />
            {t("Invite members")}
          </a>
        )}
      </div>
    </div>
  );

  const createDialog = (
    <ResponsiveDialog
      open={isCreateOpen}
      onOpenChange={setIsCreateOpen}
      title={t("New tracker")}
      description={t(
        "A tracker keeps its own accounts, categories and transactions. You can invite others to it later.",
      )}
    >
      <form onSubmit={create} className="flex flex-col gap-4">
        <Field id="tracker-name" label={t("Name")}>
          <Input
            id="tracker-name"
            placeholder={t("e.g. Household")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={isCreating}
            maxLength={100}
          />
        </Field>
        {createError && <ErrorState title={t("Not created")} message={createError} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)}>
            {t("Cancel")}
          </Button>
          <Button type="submit" disabled={isCreating || !newName.trim()}>
            {isCreating && <Loader2 className="animate-spin" />}
            {t("Create tracker")}
          </Button>
        </div>
      </form>
    </ResponsiveDialog>
  );

  if (isLoading) {
    return variant === "sidebar" ? (
      <Skeleton className="h-[50px] w-full rounded-lg" />
    ) : (
      <Skeleton className="h-8 w-36" />
    );
  }

  if (error) {
    return (
      <Button variant="ghost" className="justify-start text-destructive" onClick={refetch}>
        {t("Trackers unavailable. Retry")}
      </Button>
    );
  }

  if (!currentTracker) {
    return (
      <>
        <Button variant="outline" className="w-full" onClick={openCreate}>
          <Plus />
          {t("New tracker")}
        </Button>
        {createDialog}
      </>
    );
  }

  if (variant === "header") {
    return (
      <>
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <Button
            variant="ghost"
            aria-haspopup="dialog"
            className="h-11 min-w-0 gap-2 px-1.5"
            onClick={() => setIsOpen(true)}
          >
            <TrackerAvatar name={currentTracker.name} />
            <span className="truncate text-base font-semibold">{currentTracker.name}</span>
            <span className="sr-only">{t(", switch tracker")}</span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>{t("Switch tracker")}</SheetTitle>
              <SheetDescription className="sr-only">
                {t("Pick the tracker to work in.")}
              </SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-3 pb-4">{list}</div>
          </SheetContent>
        </Sheet>
        {createDialog}
      </>
    );
  }

  return (
    <>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex w-full items-center gap-3 rounded-lg border bg-card p-2 text-left transition-colors outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            )}
          >
            <TrackerAvatar name={currentTracker.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{currentTracker.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {roleLabel(currentTracker)}
              </span>
              <span className="sr-only">{t(", switch tracker")}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-64 p-1"
        >
          {list}
        </PopoverContent>
      </Popover>
      {createDialog}
    </>
  );
}
