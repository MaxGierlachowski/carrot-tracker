import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface SectionCardProps {
  title?: ReactNode;
  description?: ReactNode;
  /** A button, link or Segmented control on the right of the header. */
  action?: ReactNode;
  /**
   * Give the title at least 14rem, so a wide action drops below it on narrow
   * screens instead of squeezing it. The header wraps either way.
   */
  wrapHeader?: boolean;
  /** No content padding and a rule under the header: for lists and tables. */
  flush?: boolean;
  /** Heading level of the title. */
  as?: "h2" | "h3";
  className?: string;
  contentClassName?: string;
  children?: ReactNode;
}

/** Card v2: bordered, no shadow, a header with title, description and action. */
export function SectionCard({
  title,
  description,
  action,
  wrapHeader = false,
  flush = false,
  as: Heading = "h2",
  className,
  contentClassName,
  children,
}: SectionCardProps) {
  const hasHeader = Boolean(title || description || action);
  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card text-card-foreground",
        className,
      )}
    >
      {hasHeader && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 px-5 py-4",
            flush && "border-b",
          )}
        >
          <div className={cn("min-w-0", wrapHeader && "flex-1 basis-56")}>
            {title && <Heading className="text-base font-semibold">{title}</Heading>}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={cn(!flush && "px-5 pb-5", !flush && !hasHeader && "pt-5", contentClassName)}>
        {children}
      </div>
    </section>
  );
}
