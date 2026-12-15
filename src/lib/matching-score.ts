/**
 * Keyword category suggestion.
 *
 * Free of any backend dependency so the rules stay unit-testable and can be
 * reused wherever a description needs classifying. Statement match scoring
 * moved to `@/lib/recurring/match`, which matches by merchant key and per-series
 * tolerance instead of raw Levenshtein distance.
 */
// Category suggestion based on keywords
const EXPENSE_CATEGORY_KEYWORDS: Record<string, string[]> = {
  food: [
    "restaurant",
    "food",
    "grocery",
    "cafe",
    "coffee",
    "starbucks",
    "mcdonalds",
    "doordash",
    "ubereats",
    "grubhub",
  ],
  transport: [
    "uber",
    "lyft",
    "taxi",
    "gas",
    "fuel",
    "transit",
    "parking",
    "toll",
    "mta",
    "train",
    "bus",
  ],
  shopping: [
    "amazon",
    "walmart",
    "target",
    "costco",
    "best buy",
    "apple",
    "nike",
    "adidas",
    "purchase",
  ],
  bills: [
    "electric",
    "gas bill",
    "water",
    "internet",
    "phone",
    "insurance",
    "rent",
    "mortgage",
    "utility",
  ],
  entertainment: ["netflix", "spotify", "hulu", "disney", "movie", "theater", "concert", "game"],
  health: ["pharmacy", "doctor", "hospital", "medical", "gym", "fitness", "health"],
};

const INCOME_CATEGORY_KEYWORDS: Record<string, string[]> = {
  salary: ["salary", "payroll", "wage", "direct deposit"],
  freelance: ["freelance", "consulting", "contract", "payment received"],
  investment: ["dividend", "interest", "investment"],
  refund: ["refund", "rebate", "cashback"],
  gift: ["gift", "transfer received"],
};

export function suggestCategory(description: string, isIncome: boolean): string | undefined {
  const normalized = description.toLowerCase();
  const keywords = isIncome ? INCOME_CATEGORY_KEYWORDS : EXPENSE_CATEGORY_KEYWORDS;

  for (const [category, words] of Object.entries(keywords)) {
    for (const word of words) {
      if (normalized.includes(word)) {
        return category;
      }
    }
  }

  return undefined;
}
