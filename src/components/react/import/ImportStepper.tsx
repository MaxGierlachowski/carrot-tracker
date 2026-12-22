import { Check } from "lucide-react";

import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface StepInfo {
  title: string;
  detail: string;
}

interface ImportStepperProps {
  steps: StepInfo[];
  /** Index of the current step; `steps.length` marks every step done. */
  current: number;
}

/** The import progress: done steps carry a check, the current one is outlined. */
export function ImportStepper({ steps, current }: ImportStepperProps) {
  return (
    <ol aria-label={t("Import steps")} className="grid gap-2 sm:grid-cols-3">
      {steps.map((step, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        return (
          <li
            key={step.title}
            aria-current={isCurrent ? "step" : undefined}
            className={cn(
              "flex min-w-0 items-center gap-3 rounded-lg border bg-card px-3.5 py-3 text-sm",
              isCurrent && "border-2 border-primary px-[13px] py-[11px]",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-[26px] shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                isDone && "bg-income-soft text-income",
                isCurrent && "bg-primary text-primary-foreground",
                !isDone && !isCurrent && "bg-muted text-muted-foreground",
              )}
            >
              {isDone ? <Check className="size-3.5" strokeWidth={2.5} /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">
                {step.title}
                {isDone && <span className="sr-only"> {t("(done)")}</span>}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{step.detail}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
