import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type IconTileKind = "neutral" | "expense" | "income" | "transfer" | "ai" | "brand";

interface IconTileProps {
  icon: LucideIcon;
  kind?: IconTileKind;
  size?: "md" | "lg";
  className?: string;
}

const kindClasses: Record<IconTileKind, string> = {
  neutral: "bg-muted text-foreground",
  expense: "bg-expense-soft text-expense",
  income: "bg-income-soft text-income",
  transfer: "bg-transfer-soft text-transfer",
  ai: "bg-ai-soft text-ai",
  brand: "bg-brand-soft text-brand-ink",
};

/** A tinted square holding an icon: row leads without a logo, KPI cards, empty states. */
export function IconTile({ icon: Icon, kind = "neutral", size = "md", className }: IconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        size === "md" ? "size-9 rounded-lg" : "size-12 rounded-xl",
        kindClasses[kind],
        className,
      )}
    >
      <Icon className={size === "md" ? "size-[18px]" : "size-[22px]"} strokeWidth={2} />
    </span>
  );
}
