/**
 * The category taxonomy: the canonical names, their emoji, and their display
 * labels.
 *
 * One definition, imported by the AI prompts, the tracker bootstrap that seeds
 * a new tracker, and every component that renders a category. The lists were
 * previously duplicated verbatim in three places and the labels in three more,
 * so adding a category meant finding all six.
 *
 * A tracker can add its own categories on top of these; they are the starting
 * set and the vocabulary the AI is allowed to answer with.
 */

export const EXPENSE_CATEGORIES = [
  "food",
  "transport",
  "shopping",
  "bills",
  "entertainment",
  "health",
  "other",
] as const;

export const INCOME_CATEGORIES = [
  "salary",
  "freelance",
  "investment",
  "rental",
  "business",
  "gift",
  "refund",
  "other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];

const EMOJI: Record<string, string> = {
  food: "🍕",
  transport: "🚗",
  shopping: "🛍️",
  bills: "📄",
  entertainment: "🎮",
  health: "🏥",
  other: "📦",
  salary: "💼",
  freelance: "💻",
  investment: "📈",
  rental: "🏠",
  business: "🏢",
  gift: "🎁",
  refund: "↩️",
};

/** Shown next to a custom category the tracker added itself. */
const FALLBACK_EMOJI = "📌";

const LABELS: Record<string, string> = {
  food: "Food & Dining",
  transport: "Transportation",
  shopping: "Shopping",
  bills: "Bills & Utilities",
  entertainment: "Entertainment",
  health: "Health & Fitness",
  salary: "Salary",
  freelance: "Freelance",
  investment: "Investment",
  rental: "Rental Income",
  business: "Business",
  gift: "Gift",
  refund: "Refund",
  other: "Other",
};

export function getCategoryEmoji(name: string): string {
  return EMOJI[name] ?? FALLBACK_EMOJI;
}

/** Title-cases an unknown category so a custom one still reads well. */
export function getCategoryLabel(name: string): string {
  if (LABELS[name]) return LABELS[name];
  if (!name) return "";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function isValidCategory(name: string, type: "expense" | "income"): boolean {
  const list: readonly string[] = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  return list.includes(name.toLowerCase());
}

/** The starting categories for a new tracker, in display order. */
export function defaultCategories(
  type: "expense" | "income",
): Array<{ name: string; emoji: string }> {
  const list = type === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  return list.map((name) => ({ name, emoji: getCategoryEmoji(name) }));
}
