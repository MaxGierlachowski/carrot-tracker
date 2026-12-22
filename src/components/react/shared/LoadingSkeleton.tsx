import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface LoadingSkeletonProps {
  /** `list`: rows with a lead and an amount. `cards`: a KPI row. `text`: lines. */
  variant?: "list" | "cards" | "text";
  /** Rows, cards or lines. */
  count?: number;
  /** Announced to screen readers. */
  label?: string;
  className?: string;
}

/** A placeholder in the shape of what is loading, so the layout does not jump. */
export function LoadingSkeleton({
  variant = "list",
  count = 4,
  label = t("Loading"),
  className,
}: LoadingSkeletonProps) {
  const items = Array.from({ length: count }, (_, i) => i);
  return (
    <div role="status" aria-label={label} className={className}>
      {variant === "list" && (
        <div className="flex flex-col">
          {items.map((i) => (
            <div key={i} className="flex min-h-16 items-center gap-3 border-b px-4 last:border-b-0">
              <Skeleton className="size-9 rounded-lg" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-2/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      )}
      {variant === "cards" && (
        <div className={cn("grid gap-4 sm:grid-cols-2", count >= 4 && "lg:grid-cols-4")}>
          {items.map((i) => (
            <div key={i} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      )}
      {variant === "text" && (
        <div className="flex flex-col gap-2">
          {items.map((i) => (
            <Skeleton key={i} className={cn("h-3.5", i === count - 1 ? "w-2/3" : "w-full")} />
          ))}
        </div>
      )}
      <span className="sr-only">{label}</span>
    </div>
  );
}
