/** Turning an expense into an income or back: the texts, for the web and the app. */
import { t } from "@/lib/i18n";
import type { TransactionType } from "@/shared/types";

/** `next` is the type the booking changes to. */
export function changeTypeTexts(next: TransactionType, description: string) {
  if (next === "income") {
    return {
      title: t("Change to income?"),
      description: t(
        "{description} becomes an income. Its category resets to Other, since categories belong to one direction.",
        { description },
      ),
      action: t("Change to income"),
      done: t("Changed to income"),
    };
  }
  return {
    title: t("Change to expense?"),
    description: t(
      "{description} becomes an expense. Its category resets to Other, since categories belong to one direction.",
      { description },
    ),
    action: t("Change to expense"),
    done: t("Changed to expense"),
  };
}
