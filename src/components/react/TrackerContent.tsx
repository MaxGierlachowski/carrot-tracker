import { useEffect, useState } from "react";
import type { DateRange } from "react-day-picker";

import { onAppEvent } from "@/lib/events";

import SummaryCards from "./SummaryCards";
import TransactionList from "./TransactionList";

function toDateString(date: Date): string {
  // Use local timezone to avoid off-by-one-day issues
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface TrackerContentProps {
  initialStartDate?: string;
  initialEndDate?: string;
  initialAccountId?: string | null;
  initialTrackerId?: string;
}

export default function TrackerContent({
  initialStartDate,
  initialEndDate,
  initialAccountId,
  initialTrackerId,
}: TrackerContentProps) {
  // Initialize state from URL params
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    if (initialStartDate && initialEndDate) {
      return {
        from: new Date(initialStartDate),
        to: new Date(initialEndDate),
      };
    }
    return undefined;
  });

  const [currentAccountId, setCurrentAccountId] = useState<string | null>(initialAccountId ?? null);

  // The date range and account pickers live in the layout header, in a separate
  // island, so they announce their changes rather than passing props down.
  useEffect(
    () =>
      onAppEvent(["filters-changed"], (detail) => {
        const filters = detail as { accountId?: string | null; dateRange?: DateRange };
        if (filters.accountId !== undefined) setCurrentAccountId(filters.accountId);
        if ("dateRange" in filters) setDateRange(filters.dateRange);
      }),
    [],
  );

  // Only pass dates if a range is selected, otherwise undefined = all data
  const startDate = dateRange?.from ? toDateString(dateRange.from) : undefined;
  const endDate = dateRange?.to ? toDateString(dateRange.to) : undefined;

  return (
    <>
      {/* Tracker Content */}
      <div className="space-y-6">
        <SummaryCards startDate={startDate} endDate={endDate} accountId={currentAccountId} />

        <section aria-label="Transaction history">
          <TransactionList
            startDate={startDate}
            endDate={endDate}
            accountId={currentAccountId}
            trackerId={initialTrackerId}
          />
        </section>
      </div>
    </>
  );
}
