import { Plus } from "lucide-react";

import { IconTile } from "@/components/react/shared/IconTile";
import { t } from "@/lib/i18n";

interface NewTripCardProps {
  onClick: () => void;
}

/** The dashed last card of the grid. */
export function NewTripCard({ onClick }: NewTripCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[250px] flex-col items-center justify-center gap-3 rounded-xl border-[1.5px] border-dashed border-input p-6 text-center transition-colors outline-none hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <IconTile icon={Plus} kind="brand" size="lg" />
      <span className="font-semibold">{t("Plan a new trip")}</span>
      <span className="text-sm text-muted-foreground">
        {t("Bookings in its dates can be assigned in one go")}
      </span>
    </button>
  );
}
