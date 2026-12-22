/**
 * The create/edit form of a recurring series: its values as the inputs hold
 * them (strings), the first problem with them, and the request body they make.
 */
import { toDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { CreateRecurringBody } from "@/shared/schemas";
import type { Frequency, RecurringTemplate, TransactionType, WeekendRoll } from "@/shared/types";

export interface SeriesDraft {
  /** The series being edited, or null for a new one. */
  id: string | null;
  type: TransactionType;
  description: string;
  amount: string;
  category: string;
  frequency: Frequency;
  interval: number;
  startDate: string;
  endDate: string;
  accountId: string;
  /** Day of the month; empty means the start date's day. */
  anchorDay: string;
  weekendRoll: WeekendRoll;
  /** Empty means automatic. */
  toleranceDays: string;
  amountTolerance: string;
}

export function emptyDraft(type: TransactionType = "expense", today = new Date()): SeriesDraft {
  return {
    id: null,
    type,
    description: "",
    amount: "",
    category: "",
    frequency: "monthly",
    interval: 1,
    startDate: toDateString(today),
    endDate: "",
    accountId: "",
    anchorDay: "",
    weekendRoll: "none",
    toleranceDays: "",
    amountTolerance: "",
  };
}

const text = (value: number | null) => (value === null ? "" : String(value));

export function draftFromSeries(s: RecurringTemplate): SeriesDraft {
  return {
    id: s.id,
    type: s.type,
    description: s.description,
    amount: String(s.amount),
    category: s.category,
    frequency: s.frequency,
    interval: s.interval,
    startDate: s.startDate,
    endDate: s.endDate ?? "",
    accountId: s.accountId ?? "",
    anchorDay: text(s.anchorDay),
    weekendRoll: s.weekendRoll,
    toleranceDays: text(s.toleranceDays),
    amountTolerance: text(s.amountTolerance),
  };
}

/** Empty is null; anything else must be a number in range. */
function optionalNumber(value: string, min: number, max: number, integer: boolean) {
  if (value.trim() === "") return { ok: true as const, value: null };
  const n = Number(value.replace(",", "."));
  const valid = Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n));
  return valid ? { ok: true as const, value: n } : { ok: false as const };
}

/** The first problem with the draft, as the user should read it, or null. */
export function validateDraft(draft: SeriesDraft): string | null {
  if (!draft.description.trim()) return t("Give the series a name.");
  const amount = Number(draft.amount.replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) return t("Enter an amount greater than zero.");
  if (!draft.category) return t("Choose a category.");
  if (!draft.startDate) return t("Choose a start date.");
  if (draft.endDate && draft.endDate < draft.startDate) {
    return t("The end date cannot be before the start date.");
  }
  if (!optionalNumber(draft.anchorDay, 1, 31, true).ok)
    return t("The day must be between 1 and 31.");
  if (!optionalNumber(draft.toleranceDays, 0, 15, true).ok) {
    return t("Days early or late must be a whole number from 0 to 15.");
  }
  if (!optionalNumber(draft.amountTolerance, 0, 99_999_999, false).ok) {
    return t("The amount difference must be zero or more.");
  }
  return null;
}

/** The request body for POST /api/recurring; PUT takes the same minus `type`. */
export function draftToBody(draft: SeriesDraft): CreateRecurringBody {
  const usesDay = draft.frequency === "monthly" || draft.frequency === "yearly";
  return {
    type: draft.type,
    description: draft.description.trim(),
    amount: Number(draft.amount.replace(",", ".")),
    category: draft.category,
    frequency: draft.frequency,
    interval: draft.interval,
    startDate: draft.startDate,
    endDate: draft.endDate || null,
    accountId: draft.accountId || null,
    anchorDay: usesDay ? optionalNumber(draft.anchorDay, 1, 31, true).value : null,
    weekendRoll: draft.weekendRoll,
    toleranceDays: optionalNumber(draft.toleranceDays, 0, 15, true).value,
    amountTolerance: optionalNumber(draft.amountTolerance, 0, 99_999_999, false).value,
  };
}
