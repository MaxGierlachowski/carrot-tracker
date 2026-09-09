export const MERCHANT_CATEGORIES = [
  "food",
  "transport",
  "shopping",
  "bills",
  "entertainment",
  "health",
  "salary",
  "freelance",
  "investment",
  "rental",
  "business",
  "gift",
  "refund",
  "other",
] as const;

export function isValidMerchantCategory(category: string): boolean {
  return (MERCHANT_CATEGORIES as readonly string[]).includes(category.toLowerCase());
}
