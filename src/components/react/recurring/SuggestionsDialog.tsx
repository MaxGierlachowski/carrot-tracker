import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { RecurringSuggestion } from "@/shared/types";

import { SuggestionItem } from "./SuggestionItem";

interface SuggestionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestions: RecurringSuggestion[];
}

/** Every suggestion with its Add and Not recurring choices. */
export function SuggestionsDialog({ open, onOpenChange, suggestions }: SuggestionsDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("Recurring payments we found")}
      description={t("Found in your bookings. Nothing changes until you add one.")}
      footer={
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          {t("Done")}
        </Button>
      }
    >
      {suggestions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t("All done. New patterns show up here as bookings come in.")}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {suggestions.map((s) => (
            <SuggestionItem key={s.id} suggestion={s} />
          ))}
        </ul>
      )}
    </ResponsiveDialog>
  );
}
