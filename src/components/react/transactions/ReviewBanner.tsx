import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AiBanner } from "@/components/react/shared/AiBanner";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/useApi";
import type { TransactionPage } from "@/hooks/useTransactions";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { CategorizeResponse, TrackerSettings } from "@/shared/types";

interface ReviewBannerProps {
  stacked?: boolean;
  /** Where "review them yourself" goes; omitted on the page that already filters. */
  reviewHref?: string;
  className?: string;
}

const dismissKey = "review-banner-dismissed";

/**
 * Rows whose category the AI was unsure about, with the offer to try again.
 * Without AI it suggests turning it on instead. Dismissed for the session.
 */
export function ReviewBanner({ stacked, reviewHref, className }: ReviewBannerProps) {
  const [isDismissed, setIsDismissed] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(dismissKey) === "1",
  );
  const [isRunning, setIsRunning] = useState(false);
  const { data: review } = useApi<TransactionPage>("/api/transactions", {
    params: { categoryStatus: "review", perPage: 100 },
    refreshOn: ["transactions-changed", "tracker-changed"],
  });
  const { data: settings } = useApi<TrackerSettings>("/api/tracker-settings", {
    refreshOn: ["tracker-changed"],
  });

  if (isDismissed || !review || !settings) return null;
  const dismiss = () => {
    sessionStorage.setItem(dismissKey, "1");
    setIsDismissed(true);
  };

  const count = review.total;
  if (count === 0) {
    if (settings.aiEnabled) return null;
    return (
      <AiBanner
        stacked={stacked}
        className={className}
        title="Let the AI sort your bookings"
        description="Turn on AI categorization and new bookings get a category on their own."
        action={
          <Button variant="outline" size="sm" asChild>
            <a href="/dashboard/settings/ai">Open AI settings</a>
          </Button>
        }
        onDismiss={dismiss}
      />
    );
  }

  const categorize = async () => {
    setIsRunning(true);
    try {
      const { results, aiStatus } = await api.post<CategorizeResponse>("/api/ai/categorize", {
        transactionIds: review.data.map((t) => t.id),
      });
      const stillUnsure = results.filter((r) => r.categoryStatus === "review").length;
      if (aiStatus === "failed") {
        toast.warning("AI unavailable", {
          description: `${results.length} sorted by rules and keywords instead. They stay marked for review.`,
        });
      } else {
        toast.success(`Categorized ${results.length}`, {
          description: stillUnsure ? `${stillUnsure} still need a check.` : undefined,
        });
      }
      emit("transactions-changed");
    } catch (err) {
      toast.error(errorMessage(err, "Categorization failed"));
    } finally {
      setIsRunning(false);
    }
  };

  const noun = count === 1 ? "transaction needs" : "transactions need";
  return (
    <AiBanner
      stacked={stacked}
      className={className}
      title={`${count} ${noun} a category check`}
      description={
        <>
          The AI was unsure. Let it try again
          {reviewHref ? (
            <>
              , or{" "}
              <a href={reviewHref} className="text-foreground underline underline-offset-4">
                check them yourself
              </a>
            </>
          ) : null}
          . You can change any of them afterwards.
        </>
      }
      action={
        <Button
          variant="outline"
          size="sm"
          className="shadow-[inset_0_0_0_1px_var(--input)]"
          onClick={categorize}
          disabled={isRunning}
        >
          {isRunning && <Loader2 className="animate-spin" />}
          Categorize {count}
        </Button>
      }
      onDismiss={dismiss}
    />
  );
}
