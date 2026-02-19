import { useState } from "react";
import { startOfMonth } from "date-fns";
import type { DateRange } from "react-day-picker";
import { DateRangePicker } from "./DateRangePicker";
import SummaryCards from "./SummaryCards";
import ExpenseTable from "./ExpenseTable";
import IncomeTable from "./IncomeTable";

function getDefaultDateRange(): DateRange {
  const now = new Date();
  return {
    from: startOfMonth(now),
    to: now,
  };
}

function toDateString(date: Date): string {
  return date.toISOString().split("T")[0];
}

export default function DashboardContent() {
  const [dateRange, setDateRange] = useState<DateRange | undefined>(
    getDefaultDateRange,
  );

  const startDate = dateRange?.from ? toDateString(dateRange.from) : undefined;
  const endDate = dateRange?.to ? toDateString(dateRange.to) : undefined;

  return (
    <>
      <div className="mb-6">
        <DateRangePicker
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
        />
      </div>

      <SummaryCards startDate={startDate} endDate={endDate} />

      <section aria-label="Recent expenses">
        <ExpenseTable startDate={startDate} endDate={endDate} />
      </section>

      <div className="h-8" />

      <section aria-label="Recent incomes">
        <IncomeTable startDate={startDate} endDate={endDate} />
      </section>
    </>
  );
}
