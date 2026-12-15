import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Buttons on the right (desktop) or below the title (mobile). */
  actions?: ReactNode;
  /** A FilterBar or other controls, in a row under the title. */
  filters?: ReactNode;
  className?: string;
}

/**
 * The page title block. Astro pages use `PageHeader.astro`, which renders the
 * same markup with slots.
 */
export function PageHeader({ title, description, actions, filters, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl leading-[1.15] font-semibold tracking-[-0.02em]">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 max-lg:w-full">{actions}</div>}
      </div>
      {filters}
    </header>
  );
}
