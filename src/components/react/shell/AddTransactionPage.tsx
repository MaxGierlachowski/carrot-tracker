import { ChevronLeft } from "lucide-react";
import { useState } from "react";

import TransactionForm from "@/components/forms/TransactionForm";
import { Kbd } from "@/components/react/shared/Kbd";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCurrentTracker } from "@/hooks/useTrackers";
import { t } from "@/lib/i18n";
import { tRich } from "@/lib/i18n/rich";
import type { TransactionType } from "@/shared/types";

interface AddTransactionPageProps {
  initialType: TransactionType;
}

/**
 * The desktop "Add transaction" page behind /dashboard/add-expense and
 * /dashboard/add-income. The Expense/Income switch swaps the URL in place, so
 * a reload or the back button keeps the choice.
 */
export default function AddTransactionPage({ initialType }: AddTransactionPageProps) {
  const [type, setType] = useState<TransactionType>(initialType);
  const { tracker } = useCurrentTracker();

  const changeType = (next: TransactionType) => {
    setType(next);
    window.history.replaceState(window.history.state, "", `/dashboard/add-${next}`);
  };

  return (
    <>
      <a
        href="/dashboard/transactions"
        className="inline-flex h-10 w-fit items-center gap-1 rounded-md text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <ChevronLeft className="size-4" />
        {t("Back to transactions")}
      </a>
      <PageHeader
        title={t("Add transaction")}
        description={
          tracker
            ? t("Saved to {name}. Everyone in it sees it right away.", { name: tracker.name })
            : t("Record a one-time or recurring booking.")
        }
      />
      <div className="flex flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6">
        <ToggleGroup
          type="single"
          aria-label={t("Transaction type")}
          value={type}
          onValueChange={(value) => value && changeType(value as TransactionType)}
          className="w-full"
        >
          <ToggleGroupItem value="expense">{t("Expense")}</ToggleGroupItem>
          <ToggleGroupItem value="income">{t("Income")}</ToggleGroupItem>
        </ToggleGroup>
        <TransactionForm key={type} type={type} />
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {tRich("Tip: press {key} anywhere to add a transaction.", { key: <Kbd>N</Kbd> })}
      </p>
    </>
  );
}
