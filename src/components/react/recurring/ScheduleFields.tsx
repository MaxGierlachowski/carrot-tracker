import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t } from "@/lib/i18n";
import type { SeriesDraft } from "@/lib/recurring/draft";
import { parseRepeatKey, repeatKey, repeatLabel, repeatPresets } from "@/lib/recurring/summary";

import type { SetDraft } from "./SeriesFormDialog";

interface ScheduleFieldsProps {
  draft: SeriesDraft;
  set: SetDraft;
}

/** How often, on which day, from when and until when. */
export function ScheduleFields({ draft, set }: ScheduleFieldsProps) {
  const current = repeatKey(draft.frequency, draft.interval);
  // A schedule made elsewhere (say every 2 months) stays selectable.
  const options = repeatPresets.some((p) => repeatKey(p.frequency, p.interval) === current)
    ? repeatPresets
    : [...repeatPresets, { frequency: draft.frequency, interval: draft.interval }];
  const usesDay = draft.frequency === "monthly" || draft.frequency === "yearly";

  return (
    <>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field id="series-repeats" label={t("Repeats")}>
          <Select value={current} onValueChange={(key) => set(parseRepeatKey(key))}>
            <SelectTrigger id="series-repeats" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((p) => (
                <SelectItem
                  key={repeatKey(p.frequency, p.interval)}
                  value={repeatKey(p.frequency, p.interval)}
                >
                  {repeatLabel(p.frequency, p.interval)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {usesDay && (
          <Field
            id="series-day"
            label={t("On day (optional)")}
            hint={t("Empty: the start date's day. 31 means the month's last day.")}
          >
            <Input
              id="series-day"
              inputMode="numeric"
              value={draft.anchorDay}
              onChange={(e) => set({ anchorDay: e.target.value })}
              placeholder={t("e.g. {example}", { example: 1 })}
              aria-describedby="series-day-hint"
            />
          </Field>
        )}
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field id="series-start" label={t("Starts")}>
          <Input
            id="series-start"
            type="date"
            value={draft.startDate}
            onChange={(e) => set({ startDate: e.target.value })}
          />
        </Field>
        <Field id="series-end" label={t("Ends (optional)")}>
          <Input
            id="series-end"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            onChange={(e) => set({ endDate: e.target.value })}
          />
        </Field>
      </div>
    </>
  );
}
