import type { LucideIcon } from "lucide-react";

import MerchantIcon from "@/components/react/MerchantIcon";

import { IconTile, type IconTileKind } from "./IconTile";

interface MerchantAvatarProps {
  /** The merchant (or description) the initials come from. */
  name?: string | null;
  logoUrl?: string | null;
  /** sm 24px, md 32px (rows), lg 48px. */
  size?: "sm" | "md" | "lg";
  /** Shown instead of initials when there is no merchant, e.g. a transfer arrow. */
  fallbackIcon?: LucideIcon;
  fallbackKind?: IconTileKind;
  className?: string;
}

/**
 * The lead of a transaction row: the merchant's logo, else its initials, else
 * an IconTile when there is no merchant at all.
 */
export function MerchantAvatar({
  name,
  logoUrl,
  size = "md",
  fallbackIcon,
  fallbackKind = "neutral",
  className,
}: MerchantAvatarProps) {
  if (fallbackIcon && !logoUrl) {
    return <IconTile icon={fallbackIcon} kind={fallbackKind} className={className} />;
  }
  return <MerchantIcon name={name ?? "?"} logoUrl={logoUrl} size={size} className={className} />;
}
