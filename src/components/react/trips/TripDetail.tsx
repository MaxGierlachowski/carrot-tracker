import { useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { StatCard } from "@/components/react/shared/StatCard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useConfirm } from "@/hooks/useConfirm";
import { useTrip } from "@/hooks/useTrips";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import { tripLength } from "@/lib/trips";
import type { Transaction } from "@/shared/types";

import { LinkBookingsDialog } from "./LinkBookingsDialog";
import { LinkedBookings } from "./LinkedBookings";
import { SpendingByDay } from "./SpendingByDay";
import { TripFormDialog } from "./TripFormDialog";
import { TripHero } from "./TripHero";

interface TripDetailProps {
  tripId: string;
}

const sum = (rows: Transaction[]) => rows.reduce((total, t) => total + t.amount, 0);

/** One trip: cover, what it cost, spending per day and its bookings. */
export function TripDetail({ tripId }: TripDetailProps) {
  const { trip, transactions, isLoading, error, refetch } = useTrip(tripId);
  const [isEditing, setIsEditing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const { confirm, dialogProps } = useConfirm();

  if (isLoading) return <LoadingSkeleton variant="cards" count={3} label="Loading trip" />;
  if (error || !trip) {
    return (
      <div className="flex flex-col gap-4">
        <a href="/dashboard/trips" className="text-sm font-medium underline underline-offset-4">
          All trips
        </a>
        <ErrorState message={error ?? "Trip not found"} onRetry={() => void refetch()} />
      </div>
    );
  }

  const expenses = transactions.filter((t) => t.type === "expense");
  const incomes = transactions.filter((t) => t.type === "income");
  const spent = sum(expenses);
  const income = sum(incomes);
  const net = spent - income;
  const days = tripLength(trip);

  const remove = async (t: Transaction) => {
    const ok = await confirm({
      title: `Remove ${t.description} from the trip?`,
      description: "The booking itself is kept, only its link to this trip goes.",
      confirmLabel: "Remove",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/trips/${trip.id}/transactions`, { transactionIds: [t.id] });
      emit("transactions-changed");
      toast.success("Removed from the trip");
    } catch (err) {
      toast.error(errorMessage(err, "Could not remove that from the trip"));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <TripHero trip={trip} onEdit={() => setIsEditing(true)} />
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          className="col-span-2 sm:col-span-1"
          label="Spent on this trip"
          value={spent}
          kind="expense"
          caption={`${expenses.length} ${expenses.length === 1 ? "booking" : "bookings"}${
            days && spent ? `, ${formatCurrency(spent / days)} per day` : ""
          }`}
        />
        <StatCard
          label="Income"
          value={income}
          kind="income"
          caption={incomes.length ? incomes.map((t) => t.description).join(", ") : "None linked"}
        />
        <StatCard
          label="Net cost"
          value={Math.abs(net)}
          kind={net > 0 ? "expense" : "income"}
          caption="Spent minus income"
        />
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.3fr]">
        <SpendingByDay trip={trip} expenses={expenses} />
        <LinkedBookings
          transactions={transactions}
          onAdd={() => setIsLinking(true)}
          onRemove={remove}
        />
      </div>
      <TripFormDialog
        open={isEditing}
        onOpenChange={setIsEditing}
        trip={trip}
        onSaved={() => void refetch()}
        onDeleted={() => {
          window.location.href = "/dashboard/trips";
        }}
      />
      <LinkBookingsDialog open={isLinking} onOpenChange={setIsLinking} trip={trip} />
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
