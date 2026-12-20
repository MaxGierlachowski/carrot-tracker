import type { LucideIcon } from "lucide-react";

import { type Tone, tones } from "@/lib/design/variants";
import { cn } from "@/lib/utils";

export type IconTileKind = Tone;

interface IconTileProps {
  icon: LucideIcon;
  kind?: IconTileKind;
  size?: "md" | "lg";
  className?: string;
}

/** A tinted square holding an icon: row leads without a logo, KPI cards, empty states. */
export function IconTile({ icon: Icon, kind = "neutral", size = "md", className }: IconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        size === "md" ? "size-9 rounded-lg" : "size-12 rounded-xl",
        tones[kind].surface,
        tones[kind].ink,
        className,
      )}
    >
      <Icon className={size === "md" ? "size-[18px]" : "size-[22px]"} strokeWidth={2} />
    </span>
  );
}
