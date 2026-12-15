import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

export interface Choice<T extends string> {
  value: T;
  title: string;
  hint?: string;
}

interface ChoiceCardsProps<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  value: T;
  onChange: (value: T) => void;
  choices: ReadonlyArray<Choice<T>>;
  /** Prefix for the radio ids, unique on the page. */
  idPrefix: string;
}

/** Radio buttons as bordered cards with a title and a hint each. */
export function ChoiceCards<T extends string>({
  label,
  value,
  onChange,
  choices,
  idPrefix,
}: ChoiceCardsProps<T>) {
  return (
    <RadioGroup value={value} onValueChange={(v) => onChange(v as T)} aria-label={label}>
      {choices.map((c) => (
        <Label
          key={c.value}
          htmlFor={`${idPrefix}-${c.value}`}
          className={cn(
            "flex cursor-pointer items-start gap-3 rounded-lg border p-4 font-normal transition-colors hover:bg-muted/60",
            value === c.value && "border-primary bg-muted/60",
          )}
        >
          <RadioGroupItem id={`${idPrefix}-${c.value}`} value={c.value} className="mt-0.5" />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{c.title}</span>
            {c.hint && <span className="text-sm text-muted-foreground">{c.hint}</span>}
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
}
