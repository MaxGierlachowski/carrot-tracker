import { Plus } from "lucide-react";

import { IconTile } from "@/components/react/shared/IconTile";
import { t } from "@/lib/i18n";

interface NewBudgetCardProps {
  onClick: () => void;
}

/** The dashed last card of the grid. */
export function NewBudgetCard({ onClick }: NewBudgetCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[170px] flex-col items-center justify-center gap-3 rounded-xl border-[1.5px] border-dashed border-input p-6 text-center transition-colors outline-none hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <IconTile icon={Plus} kind="brand" size="lg" />
      <span className="font-semibold">{t("Plan a new budget")}</span>
      <span className="text-sm text-muted-foreground">
        {t("For example Christmas, a renovation or a monthly limit")}
      </span>
    </button>
  );
}
