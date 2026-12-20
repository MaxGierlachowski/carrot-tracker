/**
 * The budget reminder after saving a booking: "88 € of 500 € left, 14 days to
 * go", or "A Christmas gift?" with a button to count it.
 *
 * The add page usually navigates away right after saving, which would drop a
 * toast. So the notes go to sessionStorage first and are shown from there;
 * the Toaster replays what is left on the next page and a note is cleared
 * once it closes.
 */
import { toast } from "sonner";

import { api } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { BudgetCheck, BudgetTone } from "@/shared/types";

import { budgetIcon, reminderLine } from "./labels";

const storageKey = "carrot:budget-notes";

interface BudgetNote {
  id: string;
  title: string;
  description: string;
  tone: BudgetTone;
  /** Set when the booking might belong to the budget: the button counts it. */
  include?: { budgetId: string; transactionId: string };
}

function read(): BudgetNote[] {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey) ?? "[]") as BudgetNote[];
  } catch {
    return [];
  }
}

function write(notes: BudgetNote[]) {
  if (notes.length) sessionStorage.setItem(storageKey, JSON.stringify(notes));
  else sessionStorage.removeItem(storageKey);
}

const forget = (id: string) => write(read().filter((n) => n.id !== id));

function notesOf(check: BudgetCheck): BudgetNote[] {
  const counted = check.counted.map((s) => ({
    id: `counted-${s.budgetId}-${s.transaction.id}`,
    title: `${budgetIcon({ emoji: s.budgetEmoji })} ${s.budgetTitle}`,
    description: reminderLine({ amount: s.status.spent + s.status.left }, s.status),
    tone: s.status.tone,
  }));
  const suggested = check.suggested.map((s) => ({
    id: `suggested-${s.budgetId}-${s.transaction.id}`,
    title: `Part of ${s.budgetTitle}?`,
    description: `If it counts: ${reminderLine({ amount: s.status.spent + s.status.left }, s.status)}`,
    tone: "ok" as const,
    include: { budgetId: s.budgetId, transactionId: s.transaction.id },
  }));
  return [...counted, ...suggested];
}

function show(note: BudgetNote) {
  const options = {
    id: note.id,
    description: note.description,
    duration: note.include ? 12_000 : 8_000,
    onDismiss: () => forget(note.id),
    onAutoClose: () => forget(note.id),
    action: note.include && {
      label: "Count it",
      onClick: () => {
        const { budgetId, transactionId } = note.include!;
        forget(note.id);
        void api
          .post(`/api/budgets/${budgetId}/transactions`, { transactionIds: [transactionId] })
          .then(() => {
            emit("transactions-changed");
            toast.success("Counted in the budget");
          })
          .catch(() => toast.error("Could not add it to the budget"));
      },
    },
  };
  if (note.tone === "over") toast.error(note.title, options);
  else if (note.tone === "warn") toast.warning(note.title, options);
  else toast.info(note.title, options);
}

/** Shows what is still queued, e.g. after the add page moved on. */
export function showPendingBudgetNotes() {
  if (typeof sessionStorage === "undefined") return;
  read().forEach(show);
}

/** Asks which budgets the saved booking counts for, and reminds. Never throws. */
export async function remindBudgets(transactionId: string): Promise<void> {
  try {
    const check = await api.get<BudgetCheck>("/api/budgets/check", { transactionId });
    const notes = notesOf(check);
    if (!notes.length) return;
    write([...read(), ...notes]);
    notes.forEach(show);
  } catch {
    // A reminder is a courtesy; the booking is saved either way.
  }
}
