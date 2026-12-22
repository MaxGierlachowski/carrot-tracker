import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import type { ListLookups } from "@/hooks/useListLookups";
import { countLabel } from "@/lib/bulk";
import { getCategoryLabel } from "@/lib/categories";
import { type Message, msg, t } from "@/lib/i18n";
import { tRich } from "@/lib/i18n/rich";
import type { BulkAction, TransactionType } from "@/shared/types";

export type ValueAction = Exclude<BulkAction, "delete">;

interface BulkValueDialogProps {
  action: ValueAction | null;
  count: number;
  /** The directions among the selected rows, so only fitting categories are offered. */
  types: TransactionType[];
  lookups: ListLookups;
  onOpenChange: (open: boolean) => void;
  onApply: (action: ValueAction, value: string | null) => Promise<void>;
}

const copy: Record<
  ValueAction,
  { title: Message; label: Message; button: Message; placeholder: Message }
> = {
  setCategory: {
    title: msg("Set category"),
    label: msg("Category"),
    button: msg("Set category"),
    placeholder: msg("Choose a category"),
  },
  setAccount: {
    title: msg("Move to account"),
    label: msg("Account"),
    button: msg("Move"),
    placeholder: msg("Choose an account"),
  },
  assignTrip: {
    title: msg("Assign to trip"),
    label: msg("Trip"),
    button: msg("Assign"),
    placeholder: msg("Choose a trip"),
  },
};

/** Asks for the one value a bulk action needs: a category, an account or a trip. */
export function BulkValueDialog({
  action,
  count,
  types,
  lookups,
  onOpenChange,
  onApply,
}: BulkValueDialogProps) {
  const [value, setValue] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const { categories } = useCategories();
  const { accounts } = useAccounts();

  useEffect(() => setValue(""), [action]);

  if (!action) return null;
  const text = copy[action];
  const target = countLabel(count);

  const apply = async () => {
    setIsApplying(true);
    try {
      await onApply(action, value || null);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <ResponsiveDialog
      open
      onOpenChange={onOpenChange}
      title={t(text.title)}
      description={t("Applies to {transactions}.", { transactions: target })}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("Cancel")}
          </Button>
          <Button onClick={apply} disabled={!value || isApplying}>
            {isApplying && <Loader2 className="animate-spin" />}
            {t(text.button)}
          </Button>
        </>
      }
    >
      <Field id="bulk-value" label={t(text.label)}>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger id="bulk-value" className="w-full">
            <SelectValue placeholder={t(text.placeholder)} />
          </SelectTrigger>
          <SelectContent>
            {action === "setCategory" &&
              types.map((type) => (
                <SelectGroup key={type}>
                  {types.length > 1 && (
                    <SelectLabel>{type === "expense" ? t("Expenses") : t("Income")}</SelectLabel>
                  )}
                  {categories
                    .filter((c) => c.type === type)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.name}>
                        <span aria-hidden="true">{c.emoji}</span> {getCategoryLabel(c.name)}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
            {action === "setAccount" &&
              accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            {action === "assignTrip" &&
              lookups.trips.map((tx) => (
                <SelectItem key={tx.id} value={tx.id}>
                  {tx.title}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </Field>
      {action === "assignTrip" && lookups.trips.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          {tRich("No trips yet. Create one under {trips} first.", {
            trips: <a href="/dashboard/trips">{t("Trips")}</a>,
          })}
        </p>
      )}
    </ResponsiveDialog>
  );
}
