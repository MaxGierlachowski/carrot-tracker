/**
 * Everything the web and the app show about a budget, in one place: labels,
 * the item list maths, the reminders after a booking, and the form rules.
 * Screens only lay these out.
 */

import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import type { ApiClient } from "@/lib/api-client";
import { countedAmount } from "@/lib/budgets";
import { getCategoryLabel } from "@/lib/categories";
import { formatCurrency, formatPattern, parseDateString } from "@/lib/format";
import { type Message, msg, t, tn } from "@/lib/i18n";
import type {
  Budget,
  BudgetCheck,
  BudgetItem,
  BudgetPeriod,
  BudgetStatus,
  BudgetSuggestion,
  BudgetSummary,
  BudgetTone,
  Transaction,
} from "@/shared/types";

// ------------------------------------------------------------------ labels

/** "412 € of 500 €". */
export const spentLabel = (budget: Budget, status: BudgetStatus, decimals = false) =>
  t("{amount} of {total}", {
    amount: formatCurrency(status.spent, { decimals }),
    total: formatCurrency(budget.amount, { decimals }),
  });

/** "88 € left" or "64 € over". */
export const leftLabel = (status: BudgetStatus, decimals = false) =>
  status.left < 0
    ? t("{amount} over", { amount: formatCurrency(-status.left, { decimals }) })
    : t("{amount} left", { amount: formatCurrency(status.left, { decimals }) });

/** The reminder line: "88 € of 500 € left, 14 days to go". */
export function reminderLine(budget: Pick<Budget, "amount">, status: BudgetStatus): string {
  if (status.left < 0) {
    return t("{amount} over the {total} budget", {
      amount: formatCurrency(-status.left),
      total: formatCurrency(budget.amount),
    });
  }
  const days = status.daysLeft;
  return tn(
    "{amount} of {total} left, {count} day to go",
    "{amount} of {total} left, {count} days to go",
    days,
    { amount: formatCurrency(status.left), total: formatCurrency(budget.amount) },
  );
}

export const budgetIcon = (budget: Pick<Budget, "emoji">) => budget.emoji || "💰";

/** "Category Gifts, plus bookings you add". */
export function ruleLabel(budget: Budget): string {
  if (budget.categories.length === 0) return t("Only bookings you add");
  const names = budget.categories.map(getCategoryLabel).join(", ");
  return tn(
    "Category {names}, plus bookings you add",
    "Categories {names}, plus bookings you add",
    budget.categories.length,
    { names },
  );
}

/** A suggestion carries the status only; this is the budget amount behind it. */
export const amountOf = (s: BudgetSuggestion) => ({ amount: s.status.spent + s.status.left });

export const suggestionKey = (s: BudgetSuggestion) => `${s.budgetId}:${s.transaction.id}`;

// ------------------------------------------------------------------ list

export type BudgetFilter = "all" | "active" | "past";

/** Running budgets first, then the ones still to come, then the ended ones. */
export function groupBudgets(budgets: BudgetSummary[]) {
  const rank = (s: BudgetSummary) => (s.status.isActive ? 0 : s.status.daysLeft > 0 ? 1 : 2);
  const all = [...budgets].sort((a, b) => rank(a) - rank(b));
  return {
    all,
    active: all.filter((s) => rank(s) < 2),
    past: all.filter((s) => rank(s) === 2),
  };
}

export const isPastBudget = (status: BudgetStatus) => !status.isActive && status.daysLeft === 0;

// ------------------------------------------------------------------ item list

export const isBought = (item: BudgetItem) => item.done || item.transactionIds.length > 0;

type Amounts = Budget["amounts"];

/** What a booking counts for the budget, money back negative. */
const signedCents = (tx: Transaction, amounts: Amounts = {}) =>
  Math.round(countedAmount({ amounts }, tx) * 100) * (tx.type === "income" ? -1 : 1);

/** What an item cost so far: its linked bookings, money back subtracted. */
export function itemSpent(
  item: BudgetItem,
  byId: Map<string, Transaction>,
  amounts: Amounts = {},
): number {
  const cents = item.transactionIds.reduce((total, id) => {
    const tx = byId.get(id);
    return tx ? total + signedCents(tx, amounts) : total;
  }, 0);
  return cents / 100;
}

/** A counted booking's amount for the list: "100 €", plus "of 185 €" when only part counts. */
export function countedPart(budget: Pick<Budget, "amounts">, tx: Transaction) {
  const amount = countedAmount(budget, tx);
  return {
    amount,
    ofTotal: amount < tx.amount ? t("of {amount}", { amount: formatCurrency(tx.amount) }) : null,
  };
}

/** Counts only `amount` of a booking for the budget; null counts all of it again. */
export async function setCountedAmount(
  client: ApiClient,
  budgetId: string,
  transactionId: string,
  amount: number | null,
): Promise<void> {
  await client.put(`/api/budgets/${budgetId}/transactions/${transactionId}`, { amount });
}

/** The line under an item: its note or state, and when a surprise is revealed. */
export function itemLine(item: BudgetItem): string {
  const status = item.note ?? (isBought(item) ? t("Bought") : t("Not bought yet"));
  if (!item.surpriseUntil) return status;
  const until = formatPattern(parseDateString(item.surpriseUntil), "d MMM");
  return item.isHidden
    ? t("Revealed on {until}", { until })
    : t("{status} · surprise until {until}", { status, until });
}

/** The totals of a budget's page: what is planned, what is free, what came back, per day. */
export function budgetTotals(
  status: BudgetStatus,
  items: BudgetItem[],
  transactions: Transaction[],
  amounts: Amounts = {},
) {
  const open = items.filter((i) => !isBought(i));
  const stillPlanned = open.reduce((total, i) => total + i.plannedAmount, 0);
  const onList = new Set(items.flatMap((i) => i.transactionIds));
  const offList =
    transactions
      .filter((tx) => !onList.has(tx.id))
      .reduce((c, tx) => c + signedCents(tx, amounts), 0) / 100;
  const moneyBack =
    -transactions
      .filter((tx) => tx.type === "income")
      .reduce((c, tx) => c + signedCents(tx, amounts), 0) / 100;
  return {
    planned: items.reduce((total, i) => total + i.plannedAmount, 0),
    bought: items.length - open.length,
    openCount: open.length,
    stillPlanned,
    freeAfterPlan: status.left - stillPlanned,
    /** What is spent on bookings that pay for no item. */
    offList,
    /** Incomes counted in the budget, like friends paying their share. */
    moneyBack,
    perDay: status.isActive && status.daysLeft > 0 ? status.left / status.daysLeft : null,
  };
}

/** Which bookings an item may be paid by: expenses no other item uses yet. */
export function itemChoices(items: BudgetItem[], transactions: Transaction[], item?: BudgetItem) {
  const taken = new Set(items.filter((i) => i.id !== item?.id).flatMap((i) => i.transactionIds));
  return transactions.filter((tx) => tx.type === "expense" && !taken.has(tx.id));
}

// ------------------------------------------------------------------ reminders

export interface BudgetNote {
  id: string;
  title: string;
  description: string;
  tone: BudgetTone;
  /** Set when the booking might belong to the budget: a "Count it" button adds it. */
  include?: { budgetId: string; transactionId: string };
}

/** The notes after saving a booking: what is left, or whether it belongs to a budget. */
export function budgetNotes(check: BudgetCheck): BudgetNote[] {
  const counted = check.counted.map((s) => ({
    id: `counted-${s.budgetId}-${s.transaction.id}`,
    title: `${budgetIcon({ emoji: s.budgetEmoji })} ${s.budgetTitle}`,
    description: reminderLine(amountOf(s), s.status),
    tone: s.status.tone,
  }));
  const suggested = check.suggested.map((s) => ({
    id: `suggested-${s.budgetId}-${s.transaction.id}`,
    title: t("Part of {title}?", { title: s.budgetTitle }),
    description: t("If it counts: {result}", {
      result: reminderLine(amountOf(s), s.status),
    }),
    tone: "ok" as const,
    include: { budgetId: s.budgetId, transactionId: s.transaction.id },
  }));
  return [...counted, ...suggested];
}

// ------------------------------------------------------------------ forms

export interface BudgetDraft {
  emoji: string;
  title: string;
  amount: string;
  period: BudgetPeriod;
  startDate: string;
  endDate: string;
  categories: string[];
  askOnMatch: boolean;
  notifyEach: boolean;
  warnAt: string;
  itemsEnabled: boolean;
}

export const periodOptions: { value: BudgetPeriod; label: Message }[] = [
  { value: "range", label: msg("Date range") },
  { value: "monthly", label: msg("Every month") },
  { value: "yearly", label: msg("Every year") },
];

export const warnOptions = ["50", "80", "100"];

export const budgetDraftOf = (budget?: Budget): BudgetDraft => ({
  emoji: budget?.emoji ?? "",
  title: budget?.title ?? "",
  amount: budget ? toAmountInput(budget.amount) : "",
  period: budget?.period ?? "range",
  startDate: budget?.startDate ?? "",
  endDate: budget?.endDate ?? "",
  categories: budget?.categories ?? [],
  askOnMatch: budget?.askOnMatch ?? true,
  notifyEach: budget?.notifyEach ?? true,
  warnAt: String(budget?.warnAt || 80),
  itemsEnabled: budget?.itemsEnabled ?? false,
});

export const toggled = (list: string[], name: string) =>
  list.includes(name) ? list.filter((c) => c !== name) : [...list, name];

type Checked<T> = { body: T; error?: undefined } | { body?: undefined; error: string };

/** The request body for POST or PATCH /api/budgets, or what the user still has to fix. */
export function budgetBody(
  draft: BudgetDraft,
): Checked<Omit<Budget, "id" | "transactionIds" | "excludedIds" | "amounts">> {
  const amount = parseAmountInput(draft.amount);
  const isRange = draft.period === "range";
  if (!draft.title.trim()) return { error: t("Give the budget a name.") };
  if (!(amount > 0)) return { error: t("Enter the budget as an amount, e.g. 500.") };
  if (isRange && !(draft.startDate && draft.endDate)) {
    return { error: t("Pick the first and the last day of the budget.") };
  }
  if (isRange && draft.endDate < draft.startDate) {
    return { error: t("The budget cannot end before it starts.") };
  }
  return {
    body: {
      title: draft.title.trim(),
      emoji: draft.emoji.trim() || null,
      amount,
      period: draft.period,
      startDate: isRange ? draft.startDate : null,
      endDate: isRange ? draft.endDate : null,
      categories: draft.categories,
      askOnMatch: draft.askOnMatch,
      notifyEach: draft.notifyEach,
      warnAt: Number(draft.warnAt),
      itemsEnabled: draft.itemsEnabled,
    },
  };
}

export interface ItemDraft {
  title: string;
  note: string;
  planned: string;
  /** The reveal day, or empty when it is no surprise. */
  surpriseUntil: string;
  transactionIds: string[];
}

export const itemDraftOf = (item?: BudgetItem): ItemDraft => ({
  title: item?.title ?? "",
  note: item?.note ?? "",
  planned: item ? toAmountInput(item.plannedAmount) : "",
  surpriseUntil: item?.surpriseUntil ?? "",
  transactionIds: item?.transactionIds ?? [],
});

/** The fields of a gift list entry, or what the user still has to fix. */
export function itemBody(draft: ItemDraft) {
  const plannedAmount = draft.planned.trim() ? parseAmountInput(draft.planned) : 0;
  if (!draft.title.trim()) return { error: t("Say who or what it is for.") };
  if (!(plannedAmount >= 0)) return { error: t("Enter the planned amount, e.g. 80.") };
  return {
    body: {
      title: draft.title.trim(),
      note: draft.note.trim() || null,
      plannedAmount,
      surpriseUntil: draft.surpriseUntil || null,
    },
  };
}

/** Adds or edits a gift list entry with the bookings that paid for it. */
export async function saveItem(
  client: ApiClient,
  budgetId: string,
  item: BudgetItem | undefined,
  body: NonNullable<ReturnType<typeof itemBody>["body"]>,
  transactionIds: string[],
): Promise<void> {
  const base = `/api/budgets/${budgetId}/items`;
  if (item) {
    await client.patch(`${base}/${item.id}`, { ...body, transactionIds });
    return;
  }
  const created = await client.post<BudgetItem>(base, body);
  if (transactionIds.length) await client.patch(`${base}/${created.id}`, { transactionIds });
}
