import { Loader2, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Amount } from "@/components/react/shared/Amount";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatPattern, parseDateString } from "@/lib/format";
import { t, tn } from "@/lib/i18n";
import { formatTripDates } from "@/lib/trips";
import type { Transaction, Trip } from "@/shared/types";

interface LinkBookingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A budget passes its current period and counted bookings in the same shape. */
  trip: Pick<Trip, "id" | "title" | "startDate" | "endDate" | "transactionIds">;
  /** Where the selection is posted; the trip's own route by default. */
  endpoint?: string;
}

type TypeFilter = "all" | "expense" | "income";

interface TransactionPage {
  data: Transaction[];
  total: number;
}

const perPage = 50;

/** Search the tracker's bookings, by default within the trip's dates, and add a selection. */
export function LinkBookingsDialog({
  open,
  onOpenChange,
  trip,
  endpoint = `/api/trips/${trip.id}/transactions`,
}: LinkBookingsDialogProps) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [isInDates, setIsInDates] = useState(Boolean(trip.startDate));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSearch("");
    setSelected(new Set());
    setError(null);
    setIsInDates(Boolean(trip.startDate));
  }, [open, trip.startDate]);

  // Typing settles for a moment before the list asks again.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, isLoading } = useApi<TransactionPage>(open ? "/api/transactions" : null, {
    params: {
      search,
      type: type === "all" ? undefined : type,
      startDate: isInDates ? trip.startDate : undefined,
      endDate: isInDates ? (trip.endDate ?? trip.startDate) : undefined,
      perPage,
      sortBy: "date",
      sortOrder: "desc",
    },
  });
  const linked = new Set(trip.transactionIds);
  const rows = (data?.data ?? []).filter((tx) => !linked.has(tx.id));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const add = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await api.post(endpoint, { transactionIds: [...selected] });
      emit("transactions-changed");
      toast.success(tn("{count} booking added", "{count} bookings added", selected.size));
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not add those bookings")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("Add bookings")}
      description={t("Pick the bookings that belong to {title}.", { title: trip.title })}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            {t("Cancel")}
          </Button>
          <Button onClick={add} disabled={isSaving || selected.size === 0}>
            {isSaving && <Loader2 className="animate-spin" />}
            {selected.size === 0
              ? t("Add bookings")
              : tn("Add {count} booking", "Add {count} bookings", selected.size)}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={t("Search bookings")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search by name, e.g. Deutsche Bahn")}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ToggleGroup
            type="single"
            aria-label={t("Booking type")}
            value={type}
            onValueChange={(value) => value && setType(value as TypeFilter)}
          >
            <ToggleGroupItem value="all">{t("All")}</ToggleGroupItem>
            <ToggleGroupItem value="expense">{t("Expenses")}</ToggleGroupItem>
            <ToggleGroupItem value="income">{t("Income")}</ToggleGroupItem>
          </ToggleGroup>
          {trip.startDate && (
            <Label htmlFor="link-in-dates" className="flex min-h-10 items-center gap-2 font-normal">
              <Checkbox
                id="link-in-dates"
                checked={isInDates}
                onCheckedChange={(checked) => setIsInDates(checked === true)}
              />
              {t("Only {date}", { date: formatTripDates(trip) })}
            </Label>
          )}
        </div>
        {error && <p className="text-sm font-medium text-expense">{error}</p>}
        <div aria-live="polite" aria-busy={isLoading} className="min-h-40 rounded-lg border">
          {isLoading && !data ? (
            <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {t("Loading bookings…")}
            </p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {isInDates
                ? t("No bookings in these dates match. Untick the date filter to search all.")
                : t("No bookings match.")}
            </p>
          ) : (
            <ul className="max-h-[45dvh] overflow-y-auto">
              {rows.map((tx) => (
                <li key={tx.id} className="border-b last:border-b-0">
                  <label
                    htmlFor={`link-${tx.id}`}
                    className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/60"
                  >
                    <Checkbox
                      id={`link-${tx.id}`}
                      checked={selected.has(tx.id)}
                      onCheckedChange={() => toggle(tx.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{tx.description}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatPattern(parseDateString(tx.date), "d MMM yyyy")}
                        {tx.accountName && ` · ${tx.accountName}`}
                      </span>
                    </span>
                    <Amount value={tx.amount} kind={tx.type} />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        {data && data.total > perPage && (
          <p className="text-xs text-muted-foreground">
            {t("Showing the newest {perPage} of {total}. Search to narrow it down.", {
              perPage,
              total: data.total,
            })}
          </p>
        )}
      </div>
    </ResponsiveDialog>
  );
}
