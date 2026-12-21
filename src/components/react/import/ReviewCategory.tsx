import { AlertTriangle, Check } from "lucide-react";
import { useState } from "react";

import { CategoryChip } from "@/components/react/shared/CategoryChip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Category } from "@/lib/category-types";
import { getCategoryEmoji } from "@/lib/category-types";
import { t } from "@/lib/i18n";
import type { ReviewRow } from "@/lib/statementImport";
import { cn } from "@/lib/utils";

interface ReviewCategoryProps {
  row: ReviewRow;
  /** The tracker's categories of this row's type. */
  categories: Category[];
  onChange: (category: string) => void;
}

/**
 * The category a row will get. New rows can change it before import; merged
 * rows keep the category their booking already has, so theirs is read-only.
 */
export function ReviewCategory({ row, categories, onChange }: ReviewCategoryProps) {
  const [isOpen, setIsOpen] = useState(false);
  if (row.result === "duplicate") return <span className="text-muted-foreground">–</span>;

  const known = categories.find((c) => c.name === row.category);
  const category = { name: row.category, emoji: known?.emoji ?? getCategoryEmoji(row.category) };
  const needsReview = row.categoryStatus === "review" && row.categorySource !== "ai";

  if (row.matched) {
    return (
      <span className="inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-md bg-muted px-2 text-xs font-medium">
        <span aria-hidden="true">{category.emoji}</span>
        <span className="truncate">{category.name}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <CategoryChip
            category={row.category === "other" && needsReview ? null : category}
            source={row.categorySource}
            confidence={row.aiConfidence}
          />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-1">
          <ul aria-label={t("Categories")} className="max-h-64 overflow-y-auto">
            {categories.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={cn(
                    "flex h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                    c.name === row.category && "font-semibold",
                  )}
                  onClick={() => {
                    onChange(c.name);
                    setIsOpen(false);
                  }}
                >
                  <span aria-hidden="true">{c.emoji}</span>
                  <span className="flex-1 truncate">{c.name}</span>
                  {c.name === row.category && (
                    <Check aria-label={t("Selected")} className="size-4" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      {needsReview && row.category !== "other" && (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
          <AlertTriangle aria-hidden="true" className="size-3" />
          {t("Check")}
        </span>
      )}
    </span>
  );
}
