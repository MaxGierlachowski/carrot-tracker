import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { IconTile, type IconTileKind } from "./IconTile";

interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  iconKind?: IconTileKind;
  /** A button or link that gets the user going. */
  action?: ReactNode;
  className?: string;
}

/** What a list or card shows when there is nothing in it yet. */
export function EmptyState({
  title,
  description,
  icon,
  iconKind = "brand",
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-10 text-center text-sm text-muted-foreground",
        className,
      )}
    >
      {icon && <IconTile icon={icon} kind={iconKind} size="lg" />}
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-base font-semibold text-foreground">{title}</p>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
