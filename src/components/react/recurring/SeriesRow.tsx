import { ArrowUpRight, ChevronUp, Merge, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { isSeriesActive, nextDue, scheduleLabel } from "@/lib/recurring/summary";
import { cn } from "@/lib/utils";
import type { RecurringTemplate } from "@/shared/types";

import type { SeriesContext } from "./SeriesGroup";
import { SeriesOccurrences } from "./SeriesOccurrences";

interface SeriesRowProps {
  series: RecurringTemplate;
  context: SeriesContext;
}

const shortDate = (date: string) => formatPattern(parseDateString(date), "d MMM");
const longDate = (date: string) => formatPattern(parseDateString(date), "d MMM yyyy");

function StatusBadge({ series, today }: { series: RecurringTemplate; today: string }) {
  if (series.endDate && !isSeriesActive(series, today)) {
    return <Badge variant="outline">{t("Ended {date}", { date: longDate(series.endDate) })}</Badge>;
  }
  if (series.endDate)
    return <Badge variant="warning">{t("Ends {date}", { date: longDate(series.endDate) })}</Badge>;
  return (
    <Badge variant="outline">
      {t("Since {date}, no end", {
        date: formatPattern(parseDateString(series.startDate), "MMM yyyy"),
      })}
    </Badge>
  );
}

/** One series: who, schedule, next date, status and amount; expands to its bookings. */
export function SeriesRow({ series, context }: SeriesRowProps) {
  const [isOpen, setIsOpen] = useState(false);
  const next = nextDue(series, context.today);
  const schedule = scheduleLabel(series);
  const account = context.accountName(series.accountId);
  const emoji = context.categoryEmoji(series.category) ?? getCategoryEmoji(series.category);
  const detailsId = `series-${series.id}-bookings`;
  const sub = [`${emoji} ${getCategoryLabel(series.category)}`, account]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="border-b last:border-b-0">
      {/* The whole row toggles for the mouse; the name is the keyboard's button. */}
      <div
        role="presentation"
        onClick={() => setIsOpen((open) => !open)}
        className={cn(
          "grid min-h-16 cursor-pointer grid-cols-[minmax(0,1fr)_auto_40px] items-center gap-x-3 py-2 pr-2 pl-4 text-sm transition-colors sm:pl-5 lg:grid-cols-[minmax(0,2fr)_140px_110px_minmax(0,1.3fr)_110px_40px] lg:gap-x-4 lg:pr-4",
          isOpen ? "bg-brand-soft" : "hover:bg-muted/60",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          {series.type === "income" ? (
            <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
          ) : (
            <MerchantAvatar
              name={series.description}
              logoUrl={context.merchantOf(series.id)?.logoUrl}
            />
          )}
          <div className="min-w-0">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={detailsId}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen((open) => !open);
              }}
              className="block max-w-full truncate rounded-sm text-left font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {series.description}
            </button>
            <p className="hidden truncate text-xs text-muted-foreground lg:block">{sub}</p>
            <p className="truncate text-xs text-muted-foreground lg:hidden">
              {schedule}
              {next && ` · ${t("Next {date}", { date: shortDate(next) })}`}
              {` · ${sub}`}
            </p>
          </div>
        </div>
        <p className="hidden truncate lg:block">{schedule}</p>
        <p className="hidden text-muted-foreground lg:block">
          {next ? t("Next {date}", { date: shortDate(next) }) : t("No more")}
        </p>
        <div className="hidden min-w-0 lg:block">
          <StatusBadge series={series} today={context.today} />
        </div>
        <Amount value={series.amount} kind={series.type} className="justify-self-end" />
        {isOpen ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("Collapse {description}", { description: series.description })}
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
          >
            <ChevronUp />
          </Button>
        ) : (
          <SeriesMenu series={series} context={context} />
        )}
      </div>
      {isOpen && (
        <SeriesOccurrences
          id={detailsId}
          series={series}
          onEdit={() => context.onEdit(series)}
          onEnd={() => context.onEnd(series)}
        />
      )}
    </li>
  );
}

function SeriesMenu({ series, context }: SeriesRowProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("Actions for {description}", { description: series.description })}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal strokeWidth={2.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => context.onEdit(series)}>
          <Pencil />
          {t("Edit series")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => context.onMerge(series)}>
          <Merge />
          {t("Merge into another series")}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => context.onEnd(series)}>
          <Trash2 />
          {isSeriesActive(series, context.today) ? t("End or delete series") : t("Delete series")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
