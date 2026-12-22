import { Sparkles, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface AiBannerProps {
  title: ReactNode;
  description?: ReactNode;
  /** A button or link, e.g. "Categorize 4". */
  action?: ReactNode;
  onDismiss?: () => void;
  /** Mobile: wraps, the action on its own line. */
  stacked?: boolean;
  className?: string;
}

/** AiBanner v2: a purple note about what the AI did or could do. */
export function AiBanner({
  title,
  description,
  action,
  onDismiss,
  stacked = false,
  className,
}: AiBannerProps) {
  // `border-input` on `bg-ai-soft` falls under the 3:1 a control's outline
  // needs (about 2.7:1 in dark mode); the AI accent clears it in both themes.
  const actionClass = "shrink-0 [&_[data-slot=button]]:border-ai";
  return (
    <div
      role="status"
      className={cn(
        "flex gap-3 rounded-xl bg-ai-soft py-3 pr-2 pl-4 text-sm",
        stacked ? "flex-wrap items-start" : "items-center",
        className,
      )}
    >
      <Sparkles aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ai" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {action && !stacked && <div className={actionClass}>{action}</div>}
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("Dismiss")}
          className="shrink-0 text-muted-foreground hover:bg-card/60"
          onClick={onDismiss}
        >
          <X />
        </Button>
      )}
      {action && stacked && <div className={cn(actionClass, "basis-full pl-8")}>{action}</div>}
    </div>
  );
}
