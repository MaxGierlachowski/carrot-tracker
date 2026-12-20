import { useEffect } from "react";
import { Toaster as Sonner } from "sonner";

import { showPendingBudgetNotes } from "@/components/react/budgets/budgetReminders";

/**
 * Mounts the toast surface. One instance, rendered by the base layout, is
 * enough for every island: `toast()` from anywhere finds it.
 *
 * Styled with the app's tokens rather than sonner's palette, so toasts follow
 * the theme. On mobile they sit above the tab bar.
 */
export default function Toaster() {
  // Budget reminders queued by the page before (the add page navigates on save).
  useEffect(() => showPendingBudgetNotes(), []);

  return (
    <Sonner
      position="bottom-right"
      mobileOffset={{ bottom: "calc(88px + env(safe-area-inset-bottom))" }}
      toastOptions={{
        classNames: {
          toast:
            "bg-card text-card-foreground border border-border rounded-xl shadow-[0_12px_32px_rgb(0_0_0/.14)] font-sans",
          title: "font-semibold",
          description: "text-muted-foreground",
          actionButton: "bg-primary text-primary-foreground",
          cancelButton: "bg-muted text-foreground",
          success: "[&_[data-icon]]:text-income",
          error: "bg-expense-soft text-expense border-expense/30",
          warning: "[&_[data-icon]]:text-warning",
          info: "[&_[data-icon]]:text-transfer",
        },
      }}
    />
  );
}
