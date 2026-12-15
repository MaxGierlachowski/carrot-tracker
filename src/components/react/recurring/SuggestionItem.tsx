import { format } from "date-fns";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/hooks/useCategories";
import { api, errorMessage } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import { emit } from "@/lib/events";
import { formatCurrency, parseDateString } from "@/lib/format";
import { repeatLabel } from "@/lib/recurring/summary";
import type { RecurringSuggestion } from "@/shared/types";

interface SuggestionItemProps {
  suggestion: RecurringSuggestion;
}

const short = (date: string) => format(parseDateString(date), "d MMM yyyy");

/** One found pattern: accept it (optionally renamed) or say it is not recurring. */
export function SuggestionItem({ suggestion: s }: SuggestionItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(s.description);
  const [category, setCategory] = useState(s.category);
  const [amount, setAmount] = useState(String(s.amount));
  const [busy, setBusy] = useState<"accept" | "dismiss" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { categories } = useCategories(s.type);
  const fieldId = `suggestion-${s.id}`;

  const run = async (action: "accept" | "dismiss") => {
    setBusy(action);
    setError(null);
    try {
      if (action === "accept") {
        const value = Number(amount.replace(",", "."));
        await api.post("/api/recurring/suggestions/accept", {
          id: s.id,
          ...(isEditing && {
            description: name.trim() || undefined,
            category,
            amount: Number.isFinite(value) && value > 0 ? value : undefined,
          }),
        });
        toast.success(`${name.trim() || s.description} is now a series`);
        emit("recurring-changed");
        emit("transactions-changed");
      } else {
        await api.post("/api/recurring/suggestions/dismiss", {
          merchantKey: s.merchantKey,
          type: s.type,
          amount: s.amount,
        });
        toast.success(`We won't suggest ${s.description} again`);
        emit("recurring-changed");
      }
    } catch (err) {
      setError(errorMessage(err, "That did not work. Try again."));
      setBusy(null);
    }
  };

  const range =
    s.minAmount !== s.maxAmount
      ? `${formatCurrency(s.minAmount)} to ${formatCurrency(s.maxAmount)}`
      : null;

  return (
    <li className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-start gap-3">
        {s.type === "income" ? (
          <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
        ) : (
          <MerchantAvatar name={s.description} />
        )}
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium">{s.description}</p>
          <p className="text-xs text-muted-foreground">
            {repeatLabel(s.frequency, s.interval)} · {s.occurrences} bookings since{" "}
            {short(s.firstDate)}
            {s.nextExpectedDate && ` · next ${short(s.nextExpectedDate)}`}
            {range && ` · ${range}`}
          </p>
        </div>
        <Amount value={s.amount} kind={s.type} />
      </div>
      {isEditing && (
        <div className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_120px]">
          <Field id={`${fieldId}-name`} label="Name">
            <Input id={`${fieldId}-name`} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field id={`${fieldId}-category`} label="Category">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id={`${fieldId}-category`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.name}>
                    {c.emoji} {getCategoryLabel(c.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id={`${fieldId}-amount`} label="Amount (€)">
            <Input
              id={`${fieldId}-amount`}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        </div>
      )}
      {error && <p className="text-sm font-medium text-expense">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => run("accept")} disabled={busy !== null}>
          {busy === "accept" && <Loader2 className="animate-spin" />}
          Add as series
        </Button>
        {!isEditing && (
          <Button size="sm" variant="outline" onClick={() => setIsEditing(true)}>
            Edit first
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => run("dismiss")}
          disabled={busy !== null}
        >
          {busy === "dismiss" && <Loader2 className="animate-spin" />}
          Not recurring
        </Button>
      </div>
    </li>
  );
}
