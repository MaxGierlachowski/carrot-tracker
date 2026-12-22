import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { t } from "@/lib/i18n";
import { nextChristmas } from "@/lib/surprise";

export interface SurpriseFieldProps {
  id: string;
  /** The reveal day, or empty when it is no surprise. */
  value: string;
  onChange: (value: string) => void;
}

/** "Keep it a surprise": hides what was bought from the other members until a day. */
export function SurpriseField({ id, value, onChange }: SurpriseFieldProps) {
  const isOn = value !== "";
  return (
    <div className="grid gap-3">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3">
        <Switch
          id={id}
          checked={isOn}
          onCheckedChange={(checked) => onChange(checked ? nextChristmas() : "")}
          aria-describedby={`${id}-hint`}
          className="max-sm:order-last max-sm:ml-auto"
        />
        <span className="grid">
          <span className="text-sm font-medium">{t("Keep it a surprise")}</span>
          <span id={`${id}-hint`} className="text-xs text-muted-foreground">
            {t("Others in this tracker see the amount, but not what it was, until the reveal day.")}
          </span>
        </span>
      </label>
      {isOn && (
        <Field id={`${id}-until`} label={t("Reveal on")}>
          <Input
            id={`${id}-until`}
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            required
          />
        </Field>
      )}
    </div>
  );
}
