import { AlertCircle, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  message: string;
  title?: string;
  /** Shows a "Try again" button. */
  onRetry?: () => void;
  className?: string;
}

/** An inline error alert for a section that failed to load or save. */
export function ErrorState({
  message,
  title = t("Something went wrong"),
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-xl bg-expense-soft py-3 pr-2 pl-4 text-sm text-expense",
        className,
      )}
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1 py-0.5">
        <p className="font-semibold">{title}</p>
        <p className="text-foreground">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw />
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}
