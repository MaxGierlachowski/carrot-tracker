import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import { isSeriesActive } from "@/lib/recurring/summary";
import type { RecurringTemplate } from "@/shared/types";

import { type Choice as ChoiceCard, ChoiceCards } from "./ChoiceCards";

interface EndSeriesDialogProps {
  series: RecurringTemplate | null;
  today: string;
  onOpenChange: (open: boolean) => void;
}

type Choice = "end" | "delete";

/** End a series today, or delete it while keeping the bookings it made. */
export function EndSeriesDialog({ series, today, onOpenChange }: EndSeriesDialogProps) {
  const canEnd = series ? isSeriesActive(series, today) : false;
  const [choice, setChoice] = useState<Choice>("end");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setChoice(canEnd ? "end" : "delete");
    setError(null);
  }, [series, canEnd]);

  const confirm = async () => {
    if (!series) return;
    setIsBusy(true);
    setError(null);
    try {
      if (choice === "end") {
        await api.put(`/api/recurring/${series.id}`, { endDate: today });
        toast.success(t("{description} ends today", { description: series.description }));
      } else {
        await api.delete(`/api/recurring/${series.id}`);
        toast.success(
          t("{description} deleted, its bookings are kept", { description: series.description }),
        );
      }
      emit("recurring-changed");
      emit("transactions-changed");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not change the series")));
    } finally {
      setIsBusy(false);
    }
  };

  const options: ChoiceCard<Choice>[] = [
    ...(canEnd
      ? [
          {
            value: "end" as const,
            title: t("End it today"),
            hint: t("No new bookings from tomorrow. It stays in the list under Ended."),
          },
        ]
      : []),
    {
      value: "delete",
      title: t("Delete the series"),
      hint: t("The bookings it already created are kept as single bookings."),
    },
  ];

  return (
    <ResponsiveDialog
      open={series !== null}
      onOpenChange={onOpenChange}
      title={series ? t("End or delete {description}?", { description: series.description }) : ""}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
            {t("Cancel")}
          </Button>
          <Button
            variant={choice === "delete" ? "destructive" : "default"}
            onClick={confirm}
            disabled={isBusy}
          >
            {isBusy && <Loader2 className="animate-spin" />}
            {choice === "delete" ? t("Delete series") : t("End series")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorState message={error} />}
        <ChoiceCards
          label={t("What to do")}
          idPrefix="end"
          value={choice}
          onChange={setChoice}
          choices={options}
        />
      </div>
    </ResponsiveDialog>
  );
}
