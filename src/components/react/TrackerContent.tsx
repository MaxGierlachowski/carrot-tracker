"use client";

import SummaryCards from "./SummaryCards";
import TransactionList from "./TransactionList";
import AccountSwitcher from "./AccountSwitcher";
import { DateRangePicker } from "./DateRangePicker";
import type { DateRange } from "react-day-picker";
import { useState, useEffect, useCallback } from "react";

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
  initialAccountId?: number | null;
}

export default function TrackerContent({
  initialStartDate,
  initialEndDate,
  initialAccountId,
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
  
  const [currentAccountId, setCurrentAccountId] = useState<number | null>(initialAccountId ?? null);

  // Only pass dates if a range is selected, otherwise undefined = all data
  const startDate = dateRange?.from ? toDateString(dateRange.from) : undefined;
  const endDate = dateRange?.to ? toDateString(dateRange.to) : undefined;

  // Update URL when filters change (without full navigation)
  const updateUrlParams = useCallback((
    newDateRange: DateRange | undefined,
    newAccountId: number | null
  ) => {
    const url = new URL(window.location.href);
    
    if (newDateRange?.from && newDateRange?.to) {
      url.searchParams.set("start_date", toDateString(newDateRange.from));
      url.searchParams.set("end_date", toDateString(newDateRange.to));
    } else {
      url.searchParams.delete("start_date");
      url.searchParams.delete("end_date");
    }
    
    if (newAccountId !== null) {
      url.searchParams.set("account_id", String(newAccountId));
    } else {
      url.searchParams.delete("account_id");
    }
    
    // Use replaceState to avoid adding to history stack
    window.history.replaceState({}, "", url);
  }, []);

  const handleDateRangeChange = (range: DateRange | undefined) => {
    setDateRange(range);
    updateUrlParams(range, currentAccountId);
  };

  const handleAccountChange = (accountId: number | null) => {
    setCurrentAccountId(accountId);
    updateUrlParams(dateRange, accountId);
  };

  return (
    <>
      {/* Persistent filters */}
      <div className="mb-4">
        <AccountSwitcher
          currentAccountId={currentAccountId}
          onAccountChange={handleAccountChange}
        />
      </div>

      <div className="mb-6">
        <DateRangePicker
          dateRange={dateRange}
          onDateRangeChange={handleDateRangeChange}
        />
      </div>

      {/* Tracker Content */}
      <div className="space-y-6">
        <SummaryCards startDate={startDate} endDate={endDate} accountId={currentAccountId} />

        <section aria-label="Transaction history">
          <TransactionList startDate={startDate} endDate={endDate} accountId={currentAccountId} />
        </section>
      </div>
    </>
  );
}
