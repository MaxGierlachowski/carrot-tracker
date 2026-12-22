import { Check, TriangleAlert } from "lucide-react";

import CategorySwitcher from "@/components/react/CategorySwitcher";
import { CategoryChip } from "@/components/react/shared/CategoryChip";
import { ConfidenceChip } from "@/components/react/shared/ConfidenceChip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ListLookups } from "@/hooks/useListLookups";
import type { TransactionRow } from "@/hooks/useTransactions";
import { t } from "@/lib/i18n";

interface CategoryCellProps {
  row: TransactionRow;
  lookups: ListLookups;
  onChanged: (previous: string, next: string) => void;
  onAccept: () => void;
}

/**
 * The category as a chip that opens the picker, where it came from in words,
 * and for a row the AI was unsure about, a button to confirm it as it is.
 */
export function CategoryCell({ row, lookups, onChanged, onAccept }: CategoryCellProps) {
  if (row.type === "transfer") return <Badge variant="transfer">{t("Transfer")}</Badge>;

  const category = row.category ? lookups.categoryOf(row.category) : null;
  const confidence = row.ai?.confidence ?? null;
  const needsReview = row.categoryStatus === "review";

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <CategorySwitcher
        currentCategory={row.category}
        transactionType={row.type}
        transactionId={row.id}
        onCategoryChanged={(next) => onChanged(row.category, next)}
      >
        <CategoryChip
          category={category && { name: category.label, emoji: category.emoji }}
          source={needsReview ? null : row.categorySource}
          confidence={confidence}
          onClick={(e) => e.stopPropagation()}
        />
      </CategorySwitcher>
      {needsReview && (
        <>
          {confidence != null ? (
            <ConfidenceChip confidence={confidence} />
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
              <TriangleAlert aria-hidden="true" className="size-3" strokeWidth={2.25} />
              {t("Needs review")}
            </span>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground"
            aria-label={t("Confirm {category} for {description}", {
              category: category?.label ?? t("Category"),
              description: row.description,
            })}
            title={t("Confirm category")}
            onClick={(e) => {
              e.stopPropagation();
              onAccept();
            }}
          >
            <Check />
          </Button>
        </>
      )}
    </div>
  );
}
