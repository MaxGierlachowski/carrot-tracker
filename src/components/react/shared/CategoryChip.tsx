import { ChevronDown } from "lucide-react";
import { forwardRef } from "react";

import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CategorySource } from "@/shared/types";

import { ConfidenceChip } from "./ConfidenceChip";

interface CategoryChipProps extends Omit<React.ComponentProps<"button">, "children"> {
  /** null renders the dashed "Add category" chip. */
  category: { name: string; emoji?: string | null } | null;
  source?: CategorySource | null;
  /** 0 to 1, for an AI category. */
  confidence?: number | null;
}

/**
 * The category of a transaction as a button that opens the category picker,
 * with where it came from in words beside it. Works as a Popover/Dropdown
 * trigger (`asChild`) since it forwards its ref and props to the button.
 */
export const CategoryChip = forwardRef<HTMLButtonElement, CategoryChipProps>(function CategoryChip(
  { category, source, confidence, className, ...props },
  ref,
) {
  const label = category
    ? t("Category: {name}. Change category", { name: category.name })
    : t("Add category");
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <button
        ref={ref}
        type="button"
        aria-label={label}
        className={cn(
          "inline-flex h-[26px] max-w-full min-w-0 items-center gap-1.5 rounded-md pr-1.5 pl-2 text-xs font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          category
            ? "bg-muted text-foreground hover:bg-border"
            : "border border-dashed border-input text-muted-foreground hover:text-foreground",
          className,
        )}
        {...props}
      >
        {category?.emoji && <span aria-hidden="true">{category.emoji}</span>}
        <span className="truncate">{category ? category.name : t("Add category")}</span>
        <ChevronDown aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
      </button>
      {category && source === "ai" && confidence != null && (
        <ConfidenceChip confidence={confidence} />
      )}
      {category && source === "merchant" && (
        <span className="text-xs font-medium text-muted-foreground">{t("Merchant")}</span>
      )}
    </span>
  );
});
