import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { type AmountKind, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

import { Amount } from "./Amount";
import { IconTile, type IconTileKind } from "./IconTile";

interface StatCardProps {
  label: string;
  value: number;
  kind: AmountKind;
  /** A tile in the top right corner. */
  icon?: LucideIcon;
  iconKind?: IconTileKind;
  /** A trend Badge under the value. */
  trend?: ReactNode;
  caption?: ReactNode;
  /** `hero` is the ink Balance card. */
  variant?: "default" | "hero";
  isLoading?: boolean;
  /** false shows a plain amount without sign or colour, e.g. a budget limit. */
  signed?: boolean;
  className?: string;
}

/** KpiCard: label, a signed amount and a caption. */
export function StatCard({
  label,
  value,
  kind,
  icon,
  iconKind,
  trend,
  caption,
  variant = "default",
  isLoading = false,
  signed = true,
  className,
}: StatCardProps) {
  const isHero = variant === "hero";
  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        isHero
          ? "rounded-2xl bg-primary p-6 text-primary-foreground"
          : "rounded-xl border border-border bg-card p-5",
        className,
      )}
    >
      <div className="flex min-h-5 items-start justify-between gap-3">
        <p
          className={cn(
            "text-sm font-medium",
            isHero ? "text-primary-foreground/80" : "text-muted-foreground",
          )}
        >
          {label}
        </p>
        {icon && (
          <IconTile icon={icon} kind={iconKind ?? (kind === "neutral" ? "neutral" : kind)} />
        )}
      </div>
      {isLoading ? (
        <Skeleton className={cn("h-8 w-2/3", isHero && "bg-primary-foreground/20")} />
      ) : !signed ? (
        <span className="text-xl leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums sm:text-2xl">
          {formatCurrency(value)}
        </span>
      ) : (
        <Amount
          value={value}
          kind={kind}
          size={isHero ? "hero" : "kpi"}
          className={isHero ? "text-inherit" : undefined}
        />
      )}
      {(trend || caption) && (
        <div className="flex flex-col items-start gap-1.5">
          {trend}
          {caption && (
            <p
              className={cn(
                "text-xs",
                isHero ? "text-primary-foreground/80" : "text-muted-foreground",
              )}
            >
              {caption}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
