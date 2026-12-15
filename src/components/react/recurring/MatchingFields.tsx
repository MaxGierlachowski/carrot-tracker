import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SeriesDraft } from "@/lib/recurring/draft";
import type { WeekendRoll } from "@/shared/types";

import type { SetDraft } from "./SeriesFormDialog";

interface MatchingFieldsProps {
  draft: SeriesDraft;
  set: SetDraft;
}

const weekendOptions: { value: WeekendRoll; label: string }[] = [
  { value: "none", label: "Keep the date" },
  { value: "preceding", label: "Move to the Friday before" },
  { value: "following", label: "Move to the Monday after" },
];

/**
 * How a bank booking is recognised as this series' payment. Collapsed: the
 * defaults suit almost every series.
 */
export function MatchingFields({ draft, set }: MatchingFieldsProps) {
  // Opens when the series already deviates from the defaults; read once, so
  // clearing a field while typing does not snap it shut.
  const [isOpen] = useState(
    draft.weekendRoll !== "none" || draft.toleranceDays !== "" || draft.amountTolerance !== "",
  );

  return (
    <details open={isOpen} className="group rounded-lg border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <span>
          Matching bank bookings
          <span className="block text-xs font-normal text-muted-foreground">
            Weekends, late payments and price changes
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-4 border-t px-4 pt-3 pb-4">
        <Field id="series-weekend" label="When the date falls on a weekend">
          <Select
            value={draft.weekendRoll}
            onValueChange={(value) => set({ weekendRoll: value as WeekendRoll })}
          >
            <SelectTrigger id="series-weekend" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {weekendOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field id="series-tolerance-days" label="Days early or late" hint="Empty: up to 5 days.">
            <Input
              id="series-tolerance-days"
              inputMode="numeric"
              value={draft.toleranceDays}
              onChange={(e) => set({ toleranceDays: e.target.value })}
              placeholder="Automatic"
              aria-describedby="series-tolerance-days-hint"
            />
          </Field>
          <Field
            id="series-tolerance-amount"
            label="Amount may differ by (€)"
            hint="Empty: learned from past bookings."
          >
            <Input
              id="series-tolerance-amount"
              inputMode="decimal"
              value={draft.amountTolerance}
              onChange={(e) => set({ amountTolerance: e.target.value })}
              placeholder="Automatic"
              aria-describedby="series-tolerance-amount-hint"
            />
          </Field>
        </div>
      </div>
    </details>
  );
}
