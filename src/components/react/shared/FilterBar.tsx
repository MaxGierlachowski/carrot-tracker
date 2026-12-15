import { endOfMonth, endOfYear, startOfMonth, startOfYear, subMonths } from "date-fns";
import { CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";

import AccountSwitcher from "@/components/react/AccountSwitcher";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFilters } from "@/hooks/useFilters";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import {
  type DateRangeValue,
  formatRangeLabel,
  setDateRangeFilter,
  shiftDateRange,
  toDateRange,
} from "@/lib/filters";
import { cn } from "@/lib/utils";

interface FilterBarProps {
  /** Server-rendered query values, so the first render matches the HTML. */
  initialStartDate?: string;
  initialEndDate?: string;
  initialAccountId?: string | null;
  /** Hide the account button, e.g. where the page has no account scope. */
  showAccount?: boolean;
  /** Extra filters after the period and account. */
  children?: ReactNode;
  className?: string;
}

const presets: { label: string; range: () => DateRangeValue | undefined }[] = [
  {
    label: "This month",
    range: () => ({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) }),
  },
  {
    label: "Last month",
    range: () => {
      const last = subMonths(new Date(), 1);
      return { from: startOfMonth(last), to: endOfMonth(last) };
    },
  },
  {
    label: "Last 3 months",
    range: () => ({ from: startOfMonth(subMonths(new Date(), 2)), to: endOfMonth(new Date()) }),
  },
  {
    label: "Last 6 months",
    range: () => ({ from: startOfMonth(subMonths(new Date(), 5)), to: endOfMonth(new Date()) }),
  },
  {
    label: "This year",
    range: () => ({ from: startOfYear(new Date()), to: endOfYear(new Date()) }),
  },
  { label: "All time", range: () => undefined },
];

/**
 * The period and account filters. Writes `start_date`, `end_date`,
 * and `account_id` into the URL and emits `filters-changed`;
 * screens read them with `useFilters()`.
 */
export function FilterBar({
  initialStartDate,
  initialEndDate,
  initialAccountId,
  showAccount = true,
  children,
  className,
}: FilterBarProps) {
  const filters = useFilters({
    startDate: initialStartDate,
    endDate: initialEndDate,
    accountId: initialAccountId ?? null,
  });
  const range = toDateRange(filters);
  const isDesktop = useIsDesktop();
  const [isOpen, setIsOpen] = useState(false);
  // A range being picked: the first click sets `from` only.
  const [draft, setDraft] = useState<{ from: Date } | undefined>(undefined);

  const apply = (next: DateRangeValue | undefined) => {
    setDraft(undefined);
    setDateRangeFilter(next);
  };

  const step = (direction: 1 | -1) => {
    if (range) apply(shiftDateRange(range, direction));
  };

  const stepButton =
    "h-full w-11 shrink-0 rounded-none text-muted-foreground hover:text-foreground lg:w-10";

  return (
    <div className={cn("flex flex-wrap items-end gap-2", className)}>
      <div
        role="group"
        aria-label="Period"
        className="flex h-11 min-w-0 flex-1 items-stretch overflow-hidden rounded-md border border-input bg-card lg:h-10 lg:flex-none"
      >
        <Button
          variant="ghost"
          className={stepButton}
          aria-label="Previous period"
          disabled={!range}
          onClick={() => step(-1)}
        >
          <ChevronLeft />
        </Button>
        <Popover
          open={isOpen}
          onOpenChange={(open) => {
            setIsOpen(open);
            if (!open) setDraft(undefined);
          }}
        >
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              className="h-full min-w-0 flex-1 gap-1.5 rounded-none border-x border-border px-2 font-medium sm:gap-2 sm:px-3"
            >
              <CalendarIcon className="text-muted-foreground" />
              {/* Two short lines on a phone, as in the design ("Dec / 2026"), rather than "A…". */}
              <span className="min-w-0 text-center text-[13px] leading-[1.1] whitespace-normal sm:truncate sm:text-left sm:text-sm sm:leading-normal">
                <span className="sr-only">Period: </span>
                <span className="sm:hidden">{formatRangeLabel(range, { short: true })}</span>
                <span className="hidden sm:inline">{formatRangeLabel(range)}</span>
              </span>
              <ChevronDown className="text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <div className="flex flex-col sm:flex-row">
              <div className="flex flex-wrap gap-1 border-b p-2 sm:w-36 sm:flex-col sm:border-r sm:border-b-0">
                {presets.map((preset) => (
                  <Button
                    key={preset.label}
                    variant="ghost"
                    size="sm"
                    className="justify-start"
                    onClick={() => {
                      apply(preset.range());
                      setIsOpen(false);
                    }}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              <div className="p-3">
                <Calendar
                  mode="range"
                  selected={draft ?? range}
                  defaultMonth={range?.from}
                  onSelect={(_next, day) => {
                    // Pick start, then end, whatever was selected before.
                    if (!draft?.from) {
                      setDraft({ from: day });
                      return;
                    }
                    const [from, to] = [draft.from, day].sort((a, b) => a.getTime() - b.getTime());
                    apply({ from, to });
                    setIsOpen(false);
                  }}
                  numberOfMonths={isDesktop ? 2 : 1}
                  weekStartsOn={1}
                  autoFocus
                />
              </div>
            </div>
          </PopoverContent>
        </Popover>
        <Button
          variant="ghost"
          className={stepButton}
          aria-label="Next period"
          disabled={!range}
          onClick={() => step(1)}
        >
          <ChevronRight />
        </Button>
      </div>
      {showAccount && <AccountSwitcher currentAccountId={filters.accountId} />}
      {children}
    </div>
  );
}
