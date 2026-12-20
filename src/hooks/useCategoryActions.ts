import { useCallback } from "react";
import { toast } from "sonner";

import { api, errorMessage } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import { acceptCategories, similarOffer } from "@/lib/categoryActions";
import { emit } from "@/lib/events";
import type { Id } from "@/shared/types";

/**
 * What follows a hand-picked category: an Undo, and the offer to give the
 * same merchant's other unconfirmed rows that category too.
 */
export function useCategoryActions() {
  const offerApplySimilar = useCallback(async (transactionId: Id) => {
    try {
      const offer = await similarOffer(api, transactionId);
      if (!offer) return;
      toast(offer.title, {
        description: offer.description,
        duration: 10_000,
        action: {
          label: offer.actionLabel,
          onClick: async () => {
            try {
              const done = await offer.apply();
              emit("transactions-changed");
              toast.success(done);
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
      const message = await acceptCategories(api, transactionIds);
      emit("transactions-changed");
      toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err, "Could not confirm the category"));
    }
  }, []);

  return { categoryChanged, offerApplySimilar, accept };
}
