import { BudgetCheckCard } from "@/components/react/budgets/BudgetCheckCard";
import { filterQuery } from "@/components/react/shell/nav";
import { useFilterQuery } from "@/components/react/shell/useNavState";
import { useFilters } from "@/hooks/useFilters";

import { ComingUpCard } from "./ComingUpCard";
import { KpiRow } from "./KpiRow";
import { RecentTransactions } from "./RecentTransactions";
import { SpendingCard } from "./SpendingCard";

interface OverviewPageProps {
  initialStartDate?: string;
  initialEndDate?: string;
  initialAccountId?: string | null;
  /** The server-rendered query string, for links that keep the filters. */
  initialSearch: string;
}

/** /dashboard/tracker below the page header: KPIs, two insight cards, recent bookings. */
export default function OverviewPage({
  initialStartDate,
  initialEndDate,
  initialAccountId,
  initialSearch,
}: OverviewPageProps) {
  const filters = useFilters({
    startDate: initialStartDate,
    endDate: initialEndDate,
    accountId: initialAccountId ?? null,
  });
  const query = useFilterQuery(filterQuery(initialSearch));

  return (
    <div className="flex flex-col gap-3 lg:gap-6">
      <KpiRow filters={filters} />
      <BudgetCheckCard />
      {/* On a phone the bookings come first; the two insight cards follow them. */}
      <div className="grid gap-4 max-lg:order-last max-lg:pt-3 lg:grid-cols-[1.6fr_1fr]">
        <SpendingCard filters={filters} query={query} />
        <ComingUpCard />
      </div>
      <RecentTransactions filters={filters} query={query} />
    </div>
  );
}
