import { endOfMonth, endOfYear, format, startOfMonth, startOfYear, subMonths } from "date-fns";
import { de } from "date-fns/locale";
import { CalendarIcon, X } from "lucide-react";
import * as React from "react";
import type { DateRange } from "react-day-picker";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { emit } from "@/lib/events";
import { cn } from "@/lib/utils";

interface DateRangePickerProps {
  /** The range to start from. Also the live value when `onDateRangeChange` is given. */
  dateRange: DateRange | undefined;
  onDateRangeChange?: (range: DateRange | undefined) => void;
  className?: string;
}

const presets = [
  {
    label: "This month",
    getValue: () => ({
      from: startOfMonth(new Date()),
      to: endOfMonth(new Date()),
    }),
  },
  {
    label: "Last month",
    getValue: () => {
      const lastMonth = subMonths(new Date(), 1);
      return {
        from: startOfMonth(lastMonth),
        to: endOfMonth(lastMonth),
      };
    },
  },
  {
    label: "This year",
    getValue: () => ({
      from: startOfYear(new Date()),
      to: endOfYear(new Date()),
    }),
  },
  {
    label: "All time",
    getValue: () => undefined,
  },
];

export function DateRangePicker({ dateRange, onDateRangeChange, className }: DateRangePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(false);

  // The dashboard header renders this picker straight from the URL and has no
  // state to hand back down, so a purely controlled component could never show
  // what the user had just picked -- and the clear button, which is gated on a
  // selected range, was therefore never reachable. Own the selection here and
  // seed it from the prop; the URL and `filters-changed` stay the source of
  // truth for the other islands. A parent that does own the state announces
  // itself by passing `onDateRangeChange`, and then keeps control.
  const [uncontrolledRange, setUncontrolledRange] = React.useState<DateRange | undefined>(
    dateRange,
  );
  const selectedRange = onDateRangeChange ? dateRange : uncontrolledRange;

  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const applyRange = (range: DateRange | undefined) => {
    setUncontrolledRange(range);
    onDateRangeChange?.(range);

    const url = new URL(window.location.href);
    if (range?.from && range?.to) {
      const formatDate = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };
      url.searchParams.set("start_date", formatDate(range.from));
      url.searchParams.set("end_date", formatDate(range.to));
    } else {
      url.searchParams.delete("start_date");
      url.searchParams.delete("end_date");
    }
    window.history.replaceState({}, "", url);
    emit("filters-changed", { dateRange: range });
  };

  const handlePresetClick = (preset: (typeof presets)[0]) => {
    applyRange(preset.getValue());
    setTimeout(() => setIsOpen(false), 200);
  };

  const displayText = React.useMemo(() => {
    if (!selectedRange?.from) {
      return "Select date range";
    }
    // Dates stay in German formatting on purpose -- see `LOCALE` in
    // `@/lib/format`. Only the surrounding copy is English.
    if (selectedRange.to) {
      return `${format(selectedRange.from, "dd.MM.yyyy", { locale: de })} – ${format(selectedRange.to, "dd.MM.yyyy", { locale: de })}`;
    }
    return format(selectedRange.from, "dd.MM.yyyy", { locale: de });
  }, [selectedRange]);

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "h-11 w-full justify-start px-4 text-left font-normal sm:w-[320px]",
              !selectedRange?.from && "text-muted-foreground",
              "border-input bg-background hover:bg-accent hover:text-accent-foreground",
            )}
          >
            <CalendarIcon className="text-muted-foreground mr-3 h-4 w-4 shrink-0" />
            <span className="flex-1 truncate">{displayText}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <div className="flex flex-col sm:flex-row">
            {/* Presets Sidebar */}
            <div className="bg-muted/30 space-y-1 border-b p-3 sm:border-r sm:border-b-0">
              <p className="text-muted-foreground mb-2 px-2 text-xs font-semibold">Presets</p>
              <div className="flex flex-wrap gap-1 sm:flex-col">
                {presets.map((preset) => (
                  <Button
                    key={preset.label}
                    variant="ghost"
                    size="sm"
                    className="h-8 justify-start px-2 text-left text-xs"
                    onClick={() => handlePresetClick(preset)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Calendar */}
            <div className="p-3">
              <Calendar
                mode="range"
                min={1}
                selected={selectedRange}
                onSelect={(range) => {
                  applyRange(range);
                  if (range?.from && range?.to) {
                    setTimeout(() => setIsOpen(false), 200);
                  }
                }}
                numberOfMonths={isMobile ? 1 : 2}
                locale={de}
                initialFocus
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {/* Sibling of the trigger, not a child: a button inside a button is
          invalid markup and React would not hydrate it. */}
      {selectedRange?.from && (
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0"
          aria-label="Clear date range"
          onClick={() => applyRange(undefined)}
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
