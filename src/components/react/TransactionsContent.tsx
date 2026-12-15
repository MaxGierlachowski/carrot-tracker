import TransactionList from "@/components/react/TransactionList";
import { useFilters } from "@/hooks/useFilters";

interface TransactionsContentProps {
  initialStartDate?: string;
  initialEndDate?: string;
  initialAccountId?: string | null;
  trackerId?: string;
}

/** The Transactions page list, following the FilterBar without a reload. */
export default function TransactionsContent({
  initialStartDate,
  initialEndDate,
  initialAccountId,
  trackerId,
}: TransactionsContentProps) {
  const { startDate, endDate, accountId } = useFilters({
    startDate: initialStartDate,
    endDate: initialEndDate,
    accountId: initialAccountId ?? null,
  });
  return (
    <TransactionList
      startDate={startDate}
      endDate={endDate}
      accountId={accountId}
      trackerId={trackerId}
    />
  );
}
