import { isValidCategory } from "@/lib/categories";

import type { CategorizationOutput } from "../ai/categorize";

export interface InheritInput {
  id: string;
  transactionType: "expense" | "income";
  categorySource?: string;
  merchantId?: string | null;
}

export function isValidCategoryForType(
  category: string,
  transactionType: "expense" | "income",
): boolean {
  return isValidCategory(category, transactionType);
}

export function shouldInheritFromMerchant(
  transaction: InheritInput,
  merchantCategory: string | null | undefined,
): boolean {
  if (!merchantCategory) return false;
  if (transaction.categorySource === "manual") return false;
  if (!transaction.merchantId) return false;
  if (!isValidCategoryForType(merchantCategory, transaction.transactionType)) return false;
  return true;
}

export function inheritCategoryFromMerchant(
  result: CategorizationOutput,
  merchantCategory: string | null | undefined,
): CategorizationOutput | null {
  if (result.categorySource === "manual") return null;
  if (!merchantCategory) return null;

  const normalized = merchantCategory.toLowerCase();
  if (!isValidCategoryForType(normalized, result.transactionType)) return null;

  return {
    ...result,
    category: normalized,
    confidence: 0.9,
    reason: "Inherited from merchant category",
    merchantSuggestion: null,
    source: "fallback",
    categorySource: "merchant",
  };
}
