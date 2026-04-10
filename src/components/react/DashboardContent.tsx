"use client";

import { useState, useEffect } from "react";
import type { DateRange } from "react-day-picker";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { DateRangePicker } from "./DateRangePicker";
import SummaryCards from "./SummaryCards";
import TransactionList from "./TransactionList";
import AccountSwitcher from "./AccountSwitcher";
import StatisticsContent from "./StatisticsContent";

function toDateString(date: Date): string {
  // Use local timezone to avoid off-by-one-day issues
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function DashboardContent() {
  // Default to undefined (all-time data)
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [currentAccountId, setCurrentAccountId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState("tracker");

  // Only pass dates if a range is selected, otherwise undefined = all data
  const startDate = dateRange?.from ? toDateString(dateRange.from) : undefined;
  const endDate = dateRange?.to ? toDateString(dateRange.to) : undefined;

  // Listen for bottom navigation tab changes
  useEffect(() => {
    const handleBottomNavChange = (event: CustomEvent<{ tab: string }>) => {
      const { tab } = event.detail;
      if (tab === "tracker" || tab === "statistics") {
        setActiveTab(tab);
      }
    };

    window.addEventListener("bottom-nav-change", handleBottomNavChange as EventListener);
    return () => {
      window.removeEventListener("bottom-nav-change", handleBottomNavChange as EventListener);
    };
  }, []);

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      {/* Persistent filters */}
      <div className="mb-4">
        <AccountSwitcher
          currentAccountId={currentAccountId}
          onAccountChange={setCurrentAccountId}
        />
      </div>

      <div className="mb-6">
        <DateRangePicker
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
        />
      </div>

      <TabsContent value="tracker" className="mt-0">
        {/* Tracker Content */}
        <div className="space-y-6">
          <SummaryCards startDate={startDate} endDate={endDate} accountId={currentAccountId} />

          <section aria-label="Transaction history">
            <TransactionList startDate={startDate} endDate={endDate} accountId={currentAccountId} />
          </section>
        </div>
      </TabsContent>

      <TabsContent value="statistics" className="mt-0">
        <StatisticsContent
          startDate={startDate}
          endDate={endDate}
          accountId={currentAccountId}
        />
      </TabsContent>
    </Tabs>
  );
}
