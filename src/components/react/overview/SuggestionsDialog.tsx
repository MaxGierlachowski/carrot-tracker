import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t, tn } from "@/lib/i18n";
import { formatShortDay, frequencyLabel } from "@/lib/transactionDisplay";
import type { RecurringSuggestion } from "@/shared/types";

interface SuggestionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestions: RecurringSuggestion[];
}

/** Payments that look recurring: turn each into a series, or stop suggesting it. */
export function SuggestionsDialog({ open, onOpenChange, suggestions }: SuggestionsDialogProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const run = async (suggestion: RecurringSuggestion, action: "accept" | "dismiss") => {
    setBusyId(suggestion.id);
    try {
      if (action === "accept") {
        await api.post("/api/recurring/suggestions/accept", { id: suggestion.id });
        toast.success(t("{description} is now a series", { description: suggestion.description }));
        emit("transactions-changed");
      } else {
        await api.post("/api/recurring/suggestions/dismiss", {
          merchantKey: suggestion.merchantKey,
          type: suggestion.type,
          amount: suggestion.amount,
        });
      }
      emit("recurring-changed");
      if (suggestions.length === 1) onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err, t("That did not work")));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("Recurring payments found")}
      description={t(
        "These came back regularly. Add one as a series to see it coming and to group its bookings.",
      )}
    >
      <ul className="-mx-2 grid gap-1">
        {suggestions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg px-2 py-2">
            <MerchantAvatar name={s.description} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.description}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[
                  frequencyLabel(s.frequency, s.interval),
                  tn("{count} booking", "{count} bookings", s.occurrences),
                  s.nextExpectedDate &&
                    t("next {date}", { date: formatShortDay(s.nextExpectedDate) }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Amount value={s.amount} kind={s.type} />
            <div className="flex w-full justify-end gap-2 sm:w-auto">
              <Button
                variant="ghost"
                size="sm"
                disabled={busyId !== null}
                onClick={() => run(s, "dismiss")}
              >
                {t("Dismiss")}
              </Button>
              <Button size="sm" disabled={busyId !== null} onClick={() => run(s, "accept")}>
                {busyId === s.id && <Loader2 className="animate-spin" />}
                {t("Add series")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </ResponsiveDialog>
  );
}
