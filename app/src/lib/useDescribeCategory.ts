import { useMemo } from "react";

import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import type { DescribeCategory } from "@/lib/rowDisplay";

import { useCategories } from "./queries";

/** Category label and emoji, with the tracker's own emoji for custom ones (web useListLookups). */
export function useDescribeCategory(): DescribeCategory {
  const { data: categories } = useCategories();
  return useMemo(() => {
    const emojiByName = new Map((categories ?? []).map((c) => [c.name, c.emoji]));
    return (name: string) => ({
      label: getCategoryLabel(name),
      emoji: emojiByName.get(name) || getCategoryEmoji(name),
    });
  }, [categories]);
}
