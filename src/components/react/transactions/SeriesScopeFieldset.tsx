import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { EditMode } from "@/lib/edit-types";
import { formatCurrency } from "@/lib/format";
import { t, tn } from "@/lib/i18n";
import { formatShortDay } from "@/lib/transactionDisplay";
import { cn } from "@/lib/utils";

interface SeriesScopeFieldsetProps {
  value: EditMode;
  onChange: (mode: EditMode) => void;
  /** The booking being edited. */
  date: string;
  amount: number;
  /** Bookings of the series before this one, and in total; unknown while loading. */
  pastCount: number | null;
  totalCount: number | null;
}

function bookings(count: number | null): string {
  if (count === null) return t("bookings");
  return tn("{count} booking", "{count} bookings", count);
}

/** "Apply changes to": only this booking, this and future ones, or the whole series. */
export function SeriesScopeFieldset({
  value,
  onChange,
  date,
  amount,
  pastCount,
  totalCount,
}: SeriesScopeFieldsetProps) {
  const day = formatShortDay(date);
  const options: { mode: EditMode; title: string; body: string }[] = [
    {
      mode: "single",
      title: t("Only this booking"),
      body: t("{day} stays an exception, the series is unchanged.", { day }),
    },
    {
      mode: "future",
      title: t("This and all future bookings"),
      body:
        pastCount === 0
          ? t("From {day} on. No past bookings change.", { day })
          : t("From {day} on. {bookings} before it keep {amount}.", {
              day,
              bookings: bookings(pastCount),
              amount: formatCurrency(amount),
            }),
    },
    {
      mode: "all",
      title: t("All bookings in the series"),
      body: t("Changes all {bookings}, including past ones.", { bookings: bookings(totalCount) }),
    },
  ];

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{t("Apply changes to")}</legend>
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(next as EditMode)}
        className="grid gap-2"
      >
        {options.map((option) => {
          const id = `scope-${option.mode}`;
          const isSelected = value === option.mode;
          return (
            <label
              key={option.mode}
              htmlFor={id}
              className={cn(
                "flex cursor-pointer gap-3 rounded-lg border border-input bg-card px-4 py-3.5",
                isSelected && "border-2 border-primary bg-muted px-[15px] py-[13px]",
              )}
            >
              <RadioGroupItem id={id} value={option.mode} className="mt-0.5 size-5" />
              <span className="grid gap-0.5 text-sm">
                <span className="font-semibold">{option.title}</span>
                <span className="text-muted-foreground">{option.body}</span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
    </fieldset>
  );
}
