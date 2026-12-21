/**
 * The app's version of the web's budget toasts after saving a booking:
 * "88 € of 500 € left, 14 days to go", or "Part of Christmas gifts?" with a
 * button that counts it. The notes themselves come from src/lib/budgetView.
 */
import { t } from "@/lib/i18n";
import { Alert } from "react-native";

import { type BudgetNote, budgetNotes } from "@/lib/budgetView";
import type { BudgetCheck } from "@/shared/types";

import { api } from "./api";
import { notify, notifyError } from "./feedback";
import { invalidateMoney } from "./queryClient";

function show(note: BudgetNote) {
  if (!note.include) {
    if (note.tone === "ok") notify(`${note.title}: ${note.description}`);
    else Alert.alert(note.title, note.description);
    return;
  }
  const { budgetId, transactionId } = note.include;
  Alert.alert(note.title, note.description, [
    { text: t("Not this time"), style: "cancel" },
    {
      text: t("Count it"),
      onPress: () =>
        api
          .post(`/api/budgets/${budgetId}/transactions`, { transactionIds: [transactionId] })
          .then(() => {
            invalidateMoney();
            notify(t("Counted in the budget"));
          })
          .catch((err) => notifyError(err, t("Could not add it to the budget"))),
    },
  ]);
}

/** Asks which budgets the saved booking counts for, and reminds. Never throws. */
export async function remindBudgets(transactionId: string): Promise<void> {
  try {
    const check = await api.get<BudgetCheck>("/api/budgets/check", { transactionId });
    budgetNotes(check).forEach(show);
  } catch {
    // A reminder is a courtesy; the booking is saved either way.
  }
}
