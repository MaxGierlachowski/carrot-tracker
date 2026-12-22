import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { type Message, msg, t } from "@/lib/i18n";
import type { TransactionDraft } from "@/lib/transactionDraft";
import type { Frequency } from "@/shared/types";

interface RecurrenceFieldsProps {
  draft: TransactionDraft;
  set: <K extends keyof TransactionDraft>(field: K) => (value: TransactionDraft[K]) => void;
  /** The sheet shows only the switch row in a compact form. */
  isCompact?: boolean;
}

const frequencies: { value: Frequency; label: Message; unit: Message; hint: Message }[] = [
  {
    value: "daily",
    label: msg("Daily"),
    unit: msg("days"),
    hint: msg("1 means every day; 2 every other one."),
  },
  {
    value: "weekly",
    label: msg("Weekly"),
    unit: msg("weeks"),
    hint: msg("1 means every week; 2 every other one."),
  },
  {
    value: "monthly",
    label: msg("Monthly"),
    unit: msg("months"),
    hint: msg("1 means every month; 2 every other one."),
  },
  {
    value: "yearly",
    label: msg("Yearly"),
    unit: msg("years"),
    hint: msg("1 means every year; 2 every other one."),
  },
];

/** "Repeats" and, when on, how often (with an interval), from when and until when. */
export function RecurrenceFields({ draft, set, isCompact = false }: RecurrenceFieldsProps) {
  const frequency = frequencies.find((f) => f.value === draft.frequency) ?? frequencies[2]!;
  return (
    <div className="grid gap-4">
      <label htmlFor="tx-repeats" className="flex min-h-11 cursor-pointer items-center gap-3">
        <Switch
          id="tx-repeats"
          checked={draft.isRecurring}
          onCheckedChange={set("isRecurring")}
          aria-describedby={isCompact ? undefined : "tx-repeats-hint"}
          className="h-6 w-11 px-0.5 data-[state=unchecked]:bg-input max-sm:order-last max-sm:ml-auto [&>span]:size-5 [&>span[data-state=checked]]:translate-x-5"
        />
        <span className="grid">
          <span className={isCompact ? "text-base" : "text-sm font-medium"}>{t("Repeats")}</span>
          {!isCompact && (
            <span id="tx-repeats-hint" className="text-xs text-muted-foreground">
              {t("Creates a recurring series and books future dates automatically.")}
            </span>
          )}
        </span>
      </label>
      {draft.isRecurring && (
        <>
          <div className="grid gap-1.5">
            <span id="tx-frequency-label" className="text-sm font-medium">
              {t("Frequency")}
            </span>
            <ToggleGroup
              type="single"
              aria-labelledby="tx-frequency-label"
              value={draft.frequency}
              onValueChange={(value) => value && set("frequency")(value as Frequency)}
              className="w-full"
            >
              {frequencies.map((f) => (
                <ToggleGroupItem key={f.value} value={f.value}>
                  {t(f.label)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <Field id="tx-interval" label={t("Repeat every")} hint={t(frequency.hint)}>
            <div className="flex items-center gap-2">
              <Input
                id="tx-interval"
                type="number"
                min={1}
                max={52}
                value={draft.interval}
                onChange={(e) => set("interval")(e.target.value)}
                aria-describedby="tx-interval-hint"
                className="w-24"
              />
              <span className="text-sm text-muted-foreground">{t(frequency.unit)}</span>
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tx-start" label={t("Starts")}>
              <Input
                id="tx-start"
                type="date"
                value={draft.date}
                onChange={(e) => set("date")(e.target.value)}
                required
              />
            </Field>
            <Field
              id="tx-end"
              label={t("Ends (optional)")}
              hint={t("Leave empty for no end date.")}
            >
              <Input
                id="tx-end"
                type="date"
                value={draft.endDate}
                min={draft.date}
                onChange={(e) => set("endDate")(e.target.value)}
                aria-describedby="tx-end-hint"
              />
            </Field>
          </div>
        </>
      )}
    </div>
  );
}
