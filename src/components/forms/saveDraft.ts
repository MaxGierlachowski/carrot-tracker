import { parseAmountInput } from "@/lib/amountInput";
import { api } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { RecurringTemplate, Transaction, TransactionType } from "@/shared/types";

import type { TransactionDraft } from "./useTransactionDraft";

/** The fallback a row gets until the pipeline picks a category. */
const pendingCategory = "other";

/**
 * Saves the draft as a booking or, when it repeats, as a series (whose
 * bookings materialize as their dates come). A booking without a category is
 * handed to the categorization pipeline right after. Resolves to the booking
 * (null for a series), so the caller can check it against the budgets.
 */
export async function saveDraft(
  type: TransactionType,
  draft: TransactionDraft,
): Promise<Transaction | null> {
  const common = {
    type,
    description: draft.description.trim(),
    amount: parseAmountInput(draft.amount),
    category: draft.category || pendingCategory,
    accountId: draft.accountId || null,
  };

  if (draft.isRecurring) {
    await api.post<RecurringTemplate>("/api/recurring", {
      ...common,
      frequency: draft.frequency,
      interval: Number(draft.interval),
      startDate: draft.date,
      endDate: draft.endDate || null,
    });
    emit("recurring-changed");
    emit("transactions-changed");
    return null;
  }

  const created = await api.post<Transaction>("/api/transactions", {
    ...common,
    date: draft.date,
    categorySource: draft.category ? "manual" : "keyword",
    surpriseUntil: draft.surpriseUntil || null,
  });
  if (!draft.category) {
    try {
      await api.post("/api/ai/categorize", { transactionIds: [created.id] });
    } catch {
      // The booking is saved; it keeps "Other" and can be categorized later.
    }
  }
  emit("transactions-changed");
  return created;
}
