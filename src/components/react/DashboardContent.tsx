import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { DateRangePicker } from "./DateRangePicker";
import SummaryCards from "./SummaryCards";
import TransactionList from "./TransactionList";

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

  // Only pass dates if a range is selected, otherwise undefined = all data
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

			<section aria-label="Transaction history">
				<TransactionList startDate={startDate} endDate={endDate} />
			</section>
    </>
  );
}
