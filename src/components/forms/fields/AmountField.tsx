import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface AmountFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  isInvalid?: boolean;
  className?: string;
}

/** Input v2 `amount`: 64px tall, 30px figures, a euro sign after the number. */
export function AmountField({ id, value, onChange, isInvalid, className }: AmountFieldProps) {
  return (
    <Field id={id} label={t("Amount")} className={className}>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={isInvalid || undefined}
          className={cn(
            "h-16 pr-10 pl-4 text-3xl font-semibold sm:h-16 sm:text-3xl",
            "placeholder:font-normal",
          )}
          required
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-3xl font-semibold text-muted-foreground"
        >
          €
        </span>
      </div>
    </Field>
  );
}
