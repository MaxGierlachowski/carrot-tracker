"use client"

import * as React from "react"
import { format, startOfMonth, endOfMonth, subMonths, startOfYear, endOfYear } from "date-fns"
import { de } from "date-fns/locale"
import { CalendarIcon, X } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface DateRangePickerProps {
  dateRange: DateRange | undefined
  onDateRangeChange?: (range: DateRange | undefined) => void
  className?: string
}

const presets = [
  {
    label: "Dieser Monat",
    getValue: () => ({
      from: startOfMonth(new Date()),
      to: endOfMonth(new Date()),
    }),
  },
  {
    label: "Letzter Monat",
    getValue: () => {
      const lastMonth = subMonths(new Date(), 1)
      return {
        from: startOfMonth(lastMonth),
        to: endOfMonth(lastMonth),
      }
    },
  },
  {
    label: "Dieses Jahr",
    getValue: () => ({
      from: startOfYear(new Date()),
      to: endOfYear(new Date()),
    }),
  },
  {
    label: "Alle Zeit",
    getValue: () => undefined,
  },
]

export function DateRangePicker({
  dateRange,
  onDateRangeChange,
  className,
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false)
  const [isMobile, setIsMobile] = React.useState(false)

  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)")
    setIsMobile(mq.matches)
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [])

  const updateUrlParams = (range: DateRange | undefined) => {
    const url = new URL(window.location.href)
    if (range?.from && range?.to) {
      const formatDate = (date: Date) => {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, "0")
        const day = String(date.getDate()).padStart(2, "0")
        return `${year}-${month}-${day}`
      }
      url.searchParams.set("start_date", formatDate(range.from))
      url.searchParams.set("end_date", formatDate(range.to))
    } else {
      url.searchParams.delete("start_date")
      url.searchParams.delete("end_date")
    }
    window.history.replaceState({}, "", url)
    // Dispatch event to notify content components
    window.dispatchEvent(new CustomEvent("filters-changed", {
      detail: { dateRange: range },
    }))
  }

  const handlePresetClick = (preset: (typeof presets)[0]) => {
    const value = preset.getValue()
    onDateRangeChange?.(value)
    updateUrlParams(value)
    if (value?.from && value?.to) {
      setTimeout(() => setIsOpen(false), 200)
    }
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onDateRangeChange?.(undefined)
    updateUrlParams(undefined)
  }

  const displayText = React.useMemo(() => {
    if (!dateRange?.from) {
      return "Zeitraum wählen"
    }
    if (dateRange.to) {
      return `${format(dateRange.from, "dd.MM.yyyy", { locale: de })} – ${format(dateRange.to, "dd.MM.yyyy", { locale: de })}`
    }
    return format(dateRange.from, "dd.MM.yyyy", { locale: de })
  }, [dateRange])

  return (
    <div className={cn("grid gap-2", className)}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "w-full justify-start text-left font-normal sm:w-[320px] h-11 px-4",
              !dateRange && "text-muted-foreground",
              "border-input bg-background hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <CalendarIcon className="mr-3 h-4 w-4 text-muted-foreground" />
            <span className="flex-1 truncate">{displayText}</span>
            {dateRange?.from && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 p-0 ml-2 hover:bg-transparent"
                onClick={handleClear}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <div className="flex flex-col sm:flex-row">
            {/* Presets Sidebar */}
            <div className="border-b sm:border-b-0 sm:border-r p-3 space-y-1 bg-muted/30">
              <p className="text-xs font-semibold text-muted-foreground mb-2 px-2">
                Voreinstellungen
              </p>
              <div className="flex sm:flex-col gap-1 flex-wrap">
                {presets.map((preset) => (
                  <Button
                    key={preset.label}
                    variant="ghost"
                    size="sm"
                    className="justify-start text-left h-8 px-2 text-xs"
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
                selected={dateRange}
                onSelect={(range) => {
                  onDateRangeChange?.(range)
                  updateUrlParams(range)
                  if (range?.from && range?.to) {
                    setTimeout(() => setIsOpen(false), 200)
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
    </div>
  )
}
