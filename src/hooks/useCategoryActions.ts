import { useCallback } from "react";
import { toast } from "sonner";

import { api, errorMessage } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import { emit } from "@/lib/events";
import type { ApplySimilarResponse, CorrectionResult, Id } from "@/shared/types";

/**
 * What follows a hand-picked category: an Undo, and the offer to give the
 * same merchant's other unconfirmed rows that category too.
 */
export function useCategoryActions() {
  const offerApplySimilar = useCallback(async (transactionId: Id) => {
    try {
      const preview = await api.post<ApplySimilarResponse>("/api/ai/apply-similar", {
        transactionId,
        dryRun: true,
      });
      if (preview.count === 0) return;
      const label = getCategoryLabel(preview.category);
      toast(`${preview.count} similar ${preview.count === 1 ? "booking" : "bookings"} found`, {
        description: `Same merchant, not yet confirmed. File them under ${label} too?`,
        duration: 10_000,
        action: {
          label: `Apply to ${preview.count} similar`,
          onClick: async () => {
            try {
              const done = await api.post<ApplySimilarResponse>("/api/ai/apply-similar", {
                transactionId,
                dryRun: false,
              });
              emit("transactions-changed");
              toast.success(`${done.count} more filed under ${label}`);
            } catch (err) {
              toast.error(errorMessage(err, "Could not apply the category"));
            }
          },
        },
      });
    } catch {
      // The offer is a convenience; the change itself already succeeded.
    }
  }, []);

  const categoryChanged = useCallback(
    (transactionId: Id, previous: string, next: string) => {
      emit("transactions-changed");
      toast.success(`Category set to ${getCategoryLabel(next)}`, {
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await api.patch(`/api/transactions/${transactionId}`, { category: previous });
              emit("transactions-changed");
            } catch (err) {
              toast.error(errorMessage(err, "Could not undo the change"));
            }
          },
        },
      });
      void offerApplySimilar(transactionId);
    },
    [offerApplySimilar],
  );

  /** Confirms the categories the AI suggested for these rows. */
  const accept = useCallback(async (transactionIds: Id[]) => {
    try {
      const result = await api.post<CorrectionResult>("/api/ai/accept", { transactionIds });
      emit("transactions-changed");
      const count = result.confirmed.length;
      toast.success(count === 1 ? "Category confirmed" : `${count} categories confirmed`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not confirm the category"));
    }
  }, []);

  return { categoryChanged, offerApplySimilar, accept };
}
