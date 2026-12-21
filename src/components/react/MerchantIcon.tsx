import { useCallback, useState } from "react";

import { t } from "@/lib/i18n";
import { merchantColor, merchantInitials } from "@/lib/merchantAvatar";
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

  const initials = merchantInitials(name);
  const bgColor = merchantColor(name);
  const hasValidLogo = logoUrl && !imageError;

  // Generate aria-label if not provided
  const label = ariaLabel || t("{name} merchant icon", { name });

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
            alt={t("{name} logo", { name })}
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
