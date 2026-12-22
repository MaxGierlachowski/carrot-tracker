import { useState } from "react";
import { toast } from "sonner";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/useApi";
import { budgetEvents } from "@/hooks/useBudgets";
import { api, errorMessage } from "@/lib/api-client";
import {
  amountOf,
  budgetIcon,
  leftLabel,
  reminderLine,
  suggestionKey as keyOf,
} from "@/lib/budgetView";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import type { BudgetCheck, BudgetSuggestion } from "@/shared/types";

import { BudgetMeter } from "./BudgetMeter";

const seenKey = "carrot:budget-seen";

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKey) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/**
 * On the overview: bookings that came in (bank sync included) and might
 * belong to a budget, and what was counted lately. Each can be confirmed or
 * dismissed; dismissed ones stay hidden on this device. Renders nothing when
 * there is nothing to check.
 */
export function BudgetCheckCard() {
  const { data } = useApi<BudgetCheck>("/api/budgets/pending", { refreshOn: budgetEvents });
  const [seen, setSeen] = useState(readSeen);
  const [busy, setBusy] = useState<string | null>(null);

  const dismiss = (s: BudgetSuggestion) => {
    const next = new Set(seen).add(keyOf(s));
    // Only the newest entries matter; keep the list from growing forever.
    localStorage.setItem(seenKey, JSON.stringify([...next].slice(-300)));
    setSeen(next);
  };

  const decide = async (s: BudgetSuggestion, isIn: boolean) => {
    setBusy(keyOf(s));
    try {
      const path = `/api/budgets/${s.budgetId}/transactions`;
      const body = { transactionIds: [s.transaction.id] };
      await (isIn ? api.post(path, body) : api.delete(path, body));
      dismiss(s);
      emit("transactions-changed");
      if (isIn) toast.success(`${s.budgetTitle}: ${reminderLine(amountOf(s), s.status)}`);
    } catch (err) {
      toast.error(errorMessage(err, t("Could not update the budget")));
    } finally {
      setBusy(null);
    }
  };

  const suggested = (data?.suggested ?? []).filter((s) => !seen.has(keyOf(s)));
  const counted = (data?.counted ?? []).filter((s) => !seen.has(keyOf(s)));
  if (!suggested.length && !counted.length) return null;

  return (
    <SectionCard
      title={t("Budget check")}
      description={t("New bookings and what they mean for your budgets")}
      flush
    >
      <ul>
        {suggested.map((s) => (
          <li key={keyOf(s)} className="flex flex-col gap-3 border-b px-5 py-4 last:border-b-0">
            <BookingLine s={s} label={t("Part of {title}?", { title: s.budgetTitle })} />
            <BudgetMeter
              status={s.status}
              spentLabel={t("If it counts")}
              leftLabel={leftLabel(s.status)}
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy === keyOf(s)}
                onClick={() => void decide(s, false)}
              >
                {t("Not this time")}
              </Button>
              <Button size="sm" disabled={busy === keyOf(s)} onClick={() => void decide(s, true)}>
                {t("Count it")}
              </Button>
            </div>
          </li>
        ))}
        {counted.map((s) => (
          <li key={keyOf(s)} className="flex flex-col gap-3 border-b px-5 py-4 last:border-b-0">
            <BookingLine
              s={s}
              label={t("Counted in {budget}", {
                budget: `${budgetIcon({ emoji: s.budgetEmoji })} ${s.budgetTitle}`,
              })}
            />
            <div className="flex items-end gap-3">
              <BudgetMeter
                className="flex-1"
                status={s.status}
                spentLabel={reminderLine(amountOf(s), s.status)}
                leftLabel=""
              />
              <Button variant="ghost" size="sm" onClick={() => dismiss(s)}>
                {t("Got it")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function BookingLine({ s, label }: { s: BudgetSuggestion; label: string }) {
  const tx = s.transaction;
  return (
    <div className="flex items-center gap-3">
      <MerchantAvatar name={tx.merchant?.name ?? tx.description} logoUrl={tx.merchant?.logoUrl} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{tx.description}</p>
        <p className="truncate text-xs text-muted-foreground">{label}</p>
      </div>
      <Amount value={tx.amount} kind={tx.type} />
    </div>
  );
}
