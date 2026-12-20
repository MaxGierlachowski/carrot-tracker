import { useReducer } from "react";

import { parseAmountInput } from "@/lib/amountInput";
import { toDateString } from "@/lib/format";
import type { Frequency } from "@/shared/types";

/** What the add form holds before it is saved. */
export interface TransactionDraft {
  amount: string;
  description: string;
  /** Empty: let the categorization pipeline pick one after saving. */
  category: string;
  date: string;
  accountId: string;
  isRecurring: boolean;
  frequency: Frequency;
  /** Every N of the frequency: weekly x2 is biweekly. As typed. */
  interval: string;
  /** Empty: no end. The series starts on `date`. */
  endDate: string;
  /** Reveal day of a surprise gift; empty when it is none. */
  surpriseUntil: string;
}

type DraftEvent =
  | { type: "set"; field: keyof TransactionDraft; value: string | boolean }
  /** After "Save and add another": keep date, account and schedule, clear the rest. */
  | { type: "next" };

function today(): string {
  return toDateString(new Date());
}

export function emptyDraft(): TransactionDraft {
  return {
    amount: "",
    description: "",
    category: "",
    date: today(),
    accountId: "",
    isRecurring: false,
    frequency: "monthly",
    interval: "1",
    endDate: "",
    surpriseUntil: "",
  };
}

function draftReducer(draft: TransactionDraft, event: DraftEvent): TransactionDraft {
  if (event.type === "next") return { ...draft, amount: "", description: "", category: "" };
  return { ...draft, [event.field]: event.value };
}

/** The form's state, with a setter per field. */
export function useTransactionDraft() {
  const [draft, dispatch] = useReducer(draftReducer, undefined, emptyDraft);
  const set =
    <K extends keyof TransactionDraft>(field: K) =>
    (value: TransactionDraft[K]) =>
      dispatch({ type: "set", field, value });
  return { draft, set, next: () => dispatch({ type: "next" }) };
}

/** The first problem with the draft, in words, or null when it can be saved. */
export function draftProblem(draft: TransactionDraft, hasAccounts: boolean): string | null {
  const amount = parseAmountInput(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) return "Enter an amount above zero, e.g. 42,90.";
  if (!draft.description.trim()) return "Add a description.";
  if (hasAccounts && !draft.accountId) return "Choose an account.";
  if (draft.isRecurring) {
    const interval = Number(draft.interval);
    if (!Number.isInteger(interval) || interval < 1 || interval > 52) {
      return "Repeat every 1 to 52 periods.";
    }
    if (draft.endDate && draft.endDate < draft.date) return "The end cannot be before the start.";
  }
  return null;
}
