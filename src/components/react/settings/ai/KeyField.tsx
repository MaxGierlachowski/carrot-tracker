import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface KeyFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The stored key's masked hint, e.g. ••••1a2b; null when none is stored. */
  storedHint: string | null;
  /** What runs without a key of the tracker's own. */
  fallback: string;
  error?: string;
  isBusy?: boolean;
  onRemove: () => void;
}

/** A write-only API key: the stored key is never shown, only its last four characters. */
export function KeyField({
  id,
  label,
  value,
  onChange,
  storedHint,
  fallback,
  error,
  isBusy = false,
  onRemove,
}: KeyFieldProps) {
  const [isShown, setIsShown] = useState(false);
  const hint = storedHint
    ? t("Your key {storedHint} is stored encrypted. Leave empty to keep it.", { storedHint })
    : t("Not set: {fallback}.", { fallback });

  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Input
            id={id}
            type={isShown ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            placeholder={storedHint ? t("{storedHint} (stored)", { storedHint }) : t("Paste a key")}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={`${id}-hint`}
            aria-invalid={error ? true : undefined}
            className={cn("pr-12", value && "font-mono")}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-0 right-0 max-sm:size-11"
            onClick={() => setIsShown((v) => !v)}
            aria-label={isShown ? t("Hide {label}", { label }) : t("Show {label}", { label })}
          >
            {isShown ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        {storedHint && (
          <Button type="button" variant="outline" onClick={onRemove} disabled={isBusy}>
            {t("Remove key")}
          </Button>
        )}
      </div>
    </Field>
  );
}
