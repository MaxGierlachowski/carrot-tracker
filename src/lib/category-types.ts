export interface Category {
  id: number;
  tracker_id: number;
  name: string;
  type: "expense" | "income";
  emoji: string;
  created_at: string;
  updated_at: string;
}

export const defaultCategoryEmojis: Record<string, string> = {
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

export function getCategoryEmoji(categoryName: string): string {
  return defaultCategoryEmojis[categoryName] || "📌";
}

export function addCategoryTypeIfNeeded(
  categories: Category[],
  filterType: string | null,
  trackerId: number,
): Category[] {
  const result = [...categories];
  if (filterType === "expense" || filterType === "income") {
    const hasOther = result.some(
      (c) => c.type === filterType && c.name.toLowerCase() === "other"
    );
    if (!hasOther) {
      result.push({
        id: 0,
        tracker_id: trackerId,
        name: "other",
        type: filterType,
        emoji: "📦",
        created_at: "",
        updated_at: "",
      });
    }
  }
  return result;
}
