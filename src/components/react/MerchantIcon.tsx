import { useCallback, useState } from "react";

import { cn } from "@/lib/utils";

export type MerchantIconSize = "sm" | "md" | "lg";

interface MerchantIconProps {
  name: string;
  logoUrl?: string | null;
  size?: MerchantIconSize;
  className?: string;
  ariaLabel?: string;
}

const sizeClasses: Record<MerchantIconSize, string> = {
  sm: "h-6 w-6 text-xs",
  md: "h-8 w-8 text-sm",
  lg: "h-12 w-12 text-base",
};

const iconSizeClasses: Record<MerchantIconSize, string> = {
  sm: "h-3 w-3",
  md: "h-4 w-4",
  lg: "h-6 w-6",
};

/**
 * Get initials from a merchant name
 * - Takes first letter of first word and first letter of last word
 * - Maximum 2 characters
 * - Uppercase
 */
function getInitials(name: string): string {
  if (!name || name.trim().length === 0) return "?";

  const words = name.trim().split(/\s+/);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }

  const firstInitial = words[0][0] || "";
  const lastInitial = words[words.length - 1][0] || "";
  return (firstInitial + lastInitial).toUpperCase();
}

/**
 * A deterministic background colour for the initials, from the merchant name.
 *
 * OKLCH at a fixed lightness of 0.5 keeps every hue at least 5:1 against the
 * white initials. HSL at 45-55% lightness did not: yellows and greens came out
 * around 3:1, which failed WCAG AA.
 */
function getBackgroundColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash % 360);
  return `oklch(0.5 0.12 ${hue})`;
}

export function MerchantIcon({
  name,
  logoUrl,
  size = "md",
  className,
  ariaLabel,
}: MerchantIconProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoading, setIsLoading] = useState(!!logoUrl);

  const handleImageLoad = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleImageError = useCallback(() => {
    setImageError(true);
    setIsLoading(false);
  }, []);

  const initials = getInitials(name);
  const bgColor = getBackgroundColor(name);
  const hasValidLogo = logoUrl && !imageError;

  // Generate aria-label if not provided
  const label = ariaLabel || `${name} merchant icon`;

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg",
        "border border-border/50",
        sizeClasses[size],
        className,
      )}
      style={!hasValidLogo ? { backgroundColor: bgColor } : undefined}
      aria-label={label}
      role="img"
    >
      {hasValidLogo ? (
        <>
          {/* Loading state */}
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-muted/50">
              <div
                className={cn(
                  "animate-pulse rounded-full bg-muted-foreground/20",
                  iconSizeClasses[size],
                )}
              />
            </div>
          )}
          {/* Actual image */}
          <img
            src={logoUrl}
            alt={`${name} logo`}
            className={cn(
              "h-full w-full object-contain p-1",
              "bg-white dark:bg-white", // White background for logo contrast
              isLoading && "opacity-0",
            )}
            onLoad={handleImageLoad}
            onError={handleImageError}
          />
        </>
      ) : (
        /* Fallback to initials */
        <span
          className={cn(
            "font-semibold text-white select-none",
            size === "sm" && "text-[10px]",
            size === "md" && "text-xs",
            size === "lg" && "text-sm",
          )}
          aria-hidden="true"
        >
          {initials}
        </span>
      )}
    </div>
  );
}

export default MerchantIcon;
