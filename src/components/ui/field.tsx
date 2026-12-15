import * as React from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldProps {
  /** Ties the label to the control: pass the same id to the control. */
  id: string;
  label: React.ReactNode;
  /** Muted help text, or the error when `error` is set. */
  hint?: React.ReactNode;
  error?: React.ReactNode;
  /** Keep the label for screen readers only (filter bars). */
  hideLabel?: boolean;
  className?: string;
  /**
   * The control. Give it `id`, and `aria-describedby={`${id}-hint`}` and
   * `aria-invalid` when it has a hint or an error.
   */
  children: React.ReactNode;
}

/** Input v2's field: a visible label, the control, a hint or error below. */
function Field({ id, label, hint, error, hideLabel, className, children }: FieldProps) {
  const message = error ?? hint;
  return (
    <div data-slot="field" className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id} className={cn("text-sm font-medium", hideLabel && "sr-only")}>
        {label}
      </Label>
      {children}
      {message && (
        <p
          id={`${id}-hint`}
          className={cn(
            "text-xs",
            error ? "font-medium text-destructive" : "text-muted-foreground",
          )}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export { Field };
